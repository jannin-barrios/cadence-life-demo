import { describe, expect, it } from 'vitest'
import { complete, logMinutes, planActivity, skip, type Activity } from '../../src/domain/activity'
import { createAnnualGoal, type AnnualGoal } from '../../src/domain/annualGoal'
import type { Exercise, Movement } from '../../src/domain/exercise'
import { aimFor, createMilestone, editMilestone, evidenceOf, marksItself, nextMilestone, reach, reopen, settle, standingOf, tripMilestones, weeksOf, type Milestone, type Proof, type Rule } from '../../src/domain/milestone'
import { createTransaction } from '../../src/domain/money'
import { createRoutine } from '../../src/domain/routine'
import { createMove, createPocket, stateOfPocket, type Savings } from '../../src/domain/savings'
import { routineInput } from './samples'

// Everything here is invented.
const NOW = '2027-06-30T10:00:00Z'
const TODAY = '2027-06-30'
const goalWith = (...milestones: Milestone[]): AnnualGoal => createAnnualGoal({ title: 'A goal', category: 'movement', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null, milestones: milestones.length > 0 ? milestones : [createMilestone({ title: 'Something else' })] })
const step = (rule: Rule | null, byItself = true) => createMilestone({ title: 'A step', rule, byItself })
const plan = (date: string, exercise: Movement | null = null, more: Partial<Activity> = {}): Activity => ({ ...planActivity({ title: 'Session', category: 'movement', note: '', plannedDate: date, plannedStart: null, plannedMinutes: 60, goalId: null }), exercise, ...more })
const did = (date: string, exercise: Movement | null = null, more: Partial<Activity> = {}): Activity => ({ ...complete(plan(date, exercise), `${date}T18:00:00Z`), completedOn: date, ...more })
const ran = (date: string, distance?: number) => did(date, 'running', { log: distance === undefined ? {} : { distance } })
const proofOf = (activities: Activity[], more: Partial<Proof> = {}): Proof => ({ activities, routines: [], savings: null, library: null, goals: [], ...more })
const read = (rule: Rule, proof: Proof) => evidenceOf(goalWith(step(rule)), rule, proof)

describe('a distance', () => {
  const half: Rule = { kind: 'distance', exercise: 'running', km: 21.1 }
  it('needs one completed session that long, of that sport, in the year of the goal', () => {
    expect(read(half, proofOf([ran('2027-03-01', 15), ran('2027-03-08', 21)]))).toMatchObject({ metOn: null, done: 21, text: 'Longest 21 of 21.1 km' })
    expect(read(half, proofOf([ran('2027-05-02', 21.1), ran('2027-06-02', 25)])).metOn).toBe('2027-05-02')
    expect(read(half, proofOf([ran('2026-12-30', 30), did('2027-03-01', 'cycling', { log: { distance: 40 } })])).metOn).toBeNull()
  })
  it('never adds sessions up, and never counts what is only planned or was skipped', () => {
    expect(read(half, proofOf([ran('2027-03-01', 12), ran('2027-03-02', 12)])).metOn).toBeNull()
    const planned = plan('2027-03-01', 'running', { log: { distance: 22 } })
    expect(read(half, proofOf([planned, skip(planned)])).metOn).toBeNull()
  })
  it('says what it could not judge', () => {
    expect(read(half, proofOf([ran('2027-03-01')])).notes).toEqual(['1 session has no distance, so not counted.'])
  })
})

describe('a steady rhythm', () => {
  // The Mondays of April 2027 are the 5th, 12th, 19th and 26th.
  const rule: Rule = { kind: 'weeks', exercises: ['dance'], perWeek: 2, weeks: 2, from: '2027-04-05', to: '2027-05-02' }
  it('counts the weeks that had enough classes, in a row or not, and gives the day it was reached', () => {
    const classes = [did('2027-04-05', 'dance'), did('2027-04-07', 'dance'), did('2027-04-13', 'dance'), did('2027-04-26', 'dance'), did('2027-05-02', 'dance')]
    expect(read(rule, proofOf(classes.slice(0, 4)))).toMatchObject({ metOn: null, done: 1, text: '1 of 2 weeks with 2 or more' })
    expect(read(rule, proofOf(classes))).toMatchObject({ metOn: '2027-05-02', done: 2 })
    expect(weeksOf(goalWith(), rule, proofOf(classes)).map((w) => w.count)).toEqual([2, 1, 0, 2])
  })
  it('does not let one full week stand for two', () => {
    expect(read(rule, proofOf(['05', '06', '07', '08'].map((d) => did(`2027-04-${d}`, 'dance')))).metOn).toBeNull()
  })
  it('leaves out other sports, days outside the period and sessions done in part', () => {
    const e = read(rule, proofOf([did('2027-04-05', 'dance'), did('2027-04-06', 'running'), did('2027-04-12', 'dance'), did('2027-04-13', 'dance', { partial: true }), did('2027-04-03', 'dance'), did('2027-05-03', 'dance')]))
    expect(e).toMatchObject({ metOn: null, done: 0, notes: ['1 session was done only in part, so not counted.'] })
  })
  it('gives a session of a week that two periods share to one of them only', () => {
    const [first, second]: Rule[] = [{ ...rule, perWeek: 1, weeks: 1, from: '2027-04-26', to: '2027-04-30' }, { ...rule, perWeek: 1, weeks: 1, from: '2027-05-01', to: '2027-05-09' }]
    const one = proofOf([did('2027-04-30', 'dance')])
    expect([read(first!, one).done, read(second!, one).done]).toEqual([1, 0])
  })
  it('does not count the same session twice', () => {
    const one = did('2027-04-05', 'dance')
    expect(weeksOf(goalWith(), rule, proofOf([one, one]))[0]!.count).toBe(1)
  })
  it('without a kind, counts the linked routines, but not recovery or getting around', () => {
    const goal = goalWith()
    const routine = createRoutine({ ...routineInput, annualGoalIds: [goal.id] })
    const mine = (date: string, kind: Exercise | 'recovery' | null) => did(date, kind, { routineId: routine.id })
    const proof = proofOf([mine('2027-04-05', null), mine('2027-04-06', 'recovery'), did('2027-04-07', 'dance')], { routines: [routine] })
    expect(weeksOf(goal, { ...rule, exercises: [] }, proof)[0]!.count).toBe(1)
    expect(evidenceOf(goal, rule, proof).notes).toEqual(['1 session has no kind of exercise, so not counted.'])
  })
})

describe('sessions and hours', () => {
  it('is reached on the day of the session that completes it', () => {
    expect(read({ kind: 'sessions', exercises: ['dance'], count: 2 }, proofOf([did('2027-02-01', 'dance'), did('2027-01-01', 'dance'), did('2027-03-01', 'dance')]))).toMatchObject({ metOn: '2027-02-01', done: 3 })
  })
  it('counts only minutes that were logged in the linked routines', () => {
    const goal = goalWith()
    const mine = (date: string, minutes: number | null) => ({ ...did(date), annualGoalIds: [goal.id], actualMinutes: minutes })
    const proof = proofOf([mine('2027-01-10', 40), mine('2027-01-11', null), mine('2027-01-12', 20), logMinutes(did('2027-01-05'), 500)])
    expect(evidenceOf(goal, { kind: 'time', minutes: 60 }, proof)).toMatchObject({ metOn: '2027-01-12', done: 60, notes: ['1 session has no duration, so not counted.'] })
  })
})

describe('money put aside', () => {
  const pocket = createPocket({ name: 'Lisbon', target: 50000, note: '' }, 'EUR')
  const move = (kind: 'in' | 'out', amount: number, date: string) => createMove({ pocketId: pocket.id, kind, amount, date, note: '' }, NOW)
  const rule: Rule = { kind: 'saved', pocketId: pocket.id }
  const withMoves = (...moves: Savings['moves']) => proofOf([], { savings: { pockets: [pocket], moves, spent: [] } })
  it('a budget is not savings, and neither is income', () => {
    expect(read(rule, withMoves())).toMatchObject({ metOn: null, done: 0 })
    expect(read(rule, withMoves(move('in', 49999, '2027-02-01'))).metOn).toBeNull()
  })
  it('stays reached after the trip is paid from it', () => {
    const moves = [move('in', 30000, '2027-02-01'), move('in', 20000, '2027-03-01')]
    const spent = [{ ...createTransaction({ kind: 'expense', amount: 48000, currency: 'EUR', category: 'travel', description: 'Train', date: '2027-04-01' }, NOW), pocketId: pocket.id }]
    const savings = { pockets: [pocket], moves, spent }
    expect(stateOfPocket(pocket, savings)).toEqual({ saved: 50000, spent: 48000, held: 2000, toGo: 0 })
    expect(read(rule, proofOf([], { savings }))).toMatchObject({ metOn: '2027-03-01', why: expect.stringContaining('1 March 2027') })
  })
  it('does not count money that was put in and taken back the same day', () => {
    expect(read(rule, withMoves(move('in', 50000, '2027-02-01'), move('out', 50000, '2027-02-01'))).metOn).toBeNull()
  })
  it('asks for what is missing before it can judge', () => {
    const undecided = { ...pocket, target: null }
    expect(read(rule, proofOf([], { savings: { pockets: [undecided], moves: [move('in', 900, '2027-02-01')], spent: [] } }))).toMatchObject({ metOn: null, blocked: 'Decide the budget of Lisbon.' })
    expect(read(rule, proofOf([], { savings: { pockets: [], moves: [], spent: [] } })).blocked).toBe('Choose its savings pocket.')
  })
  it('a trip is three facts, and saving marks only the first', () => {
    const goal = goalWith(...tripMilestones('Lisbon', pocket.id))
    const after = settle(goal, withMoves(move('in', 50000, '2027-02-01')), NOW)
    expect(after.milestones.map((m) => [m.group, m.title, m.doneOn])).toEqual([['Lisbon', 'Save for it', '2027-02-01'], ['Lisbon', 'Book it', null], ['Lisbon', 'Go there', null]])
    expect(after.achievedOn).toBeNull()
  })
})

describe('marking', () => {
  const rule: Rule = { kind: 'distance', exercise: 'running', km: 10 }
  const proof = proofOf([ran('2027-02-01', 10.2)])
  const standing = (m: Milestone, p = proof) => standingOf(m, m.rule && evidenceOf(goalWith(m), m.rule, p))

  it('writes one line, with the day and the proof, however often it runs', () => {
    const once = settle(goalWith(step(rule)), proof, NOW)
    expect(once.milestones[0]).toMatchObject({ doneOn: '2027-02-01', history: [{ at: NOW, what: 'reached', on: '2027-02-01', by: 'cadence', why: 'Session on 1 February 2027: 10.2 km.' }] })
    expect(settle(once, proof, '2027-07-01T10:00:00Z')).toBe(once)
  })
  it('never marks what only you can say, nor what you asked to confirm', () => {
    const goal = goalWith(step(null), step(rule, false))
    expect(settle(goal, proof, NOW)).toBe(goal)
    expect(goal.milestones.map((m) => standing(m))).toEqual(['open', 'ready'])
  })
  it('never marks the goal itself', () => {
    expect(settle(goalWith(step(rule)), proof, NOW).achievedOn).toBeNull()
  })
  it('keeps a mark whose proof is gone, and asks you to look', () => {
    const [marked] = settle(goalWith(step(rule)), proof, NOW).milestones
    const goal = goalWith(marked!)
    expect(settle(goal, proofOf([]), NOW)).toBe(goal)
    expect(standing(marked!, proofOf([]))).toBe('check')
    expect(standing(reach(step(rule), '2027-02-01', 'My watch', NOW, TODAY), proofOf([]))).toBe('reached') // your word needs no proof
    const kept = reach(marked!, '2027-02-01', 'I was there', NOW, TODAY)
    expect(kept.history).toHaveLength(2)
  })
  it('opened because its record was corrected, a later record still proves it', () => {
    const [marked] = settle(goalWith(step(rule)), proof, NOW).milestones
    const opened = reopen(marked!, '', NOW, 'cadence')
    expect([marksItself(opened), standing(opened, proofOf([])), opened.history.length]).toEqual([true, 'open', 2])
    expect(settle(goalWith(opened), proof, NOW).milestones[0]).toMatchObject({ doneOn: marked!.doneOn, history: [{ what: 'reached' }, { what: 'reopened' }, { what: 'reached' }] })
  })
  it('a correction adds a line, and is not undone by the next look', () => {
    const [marked] = settle(goalWith(step(rule)), proof, NOW).milestones
    const opened = reopen(marked!, 'The watch was wrong', NOW)
    expect(opened).toMatchObject({ doneOn: null, history: [{ what: 'reached' }, { what: 'reopened', by: 'you', why: 'The watch was wrong' }] })
    const goal = goalWith(opened)
    expect(settle(goal, proof, NOW)).toBe(goal)
    expect([marksItself(opened), standing(opened)]).toEqual([false, 'ready'])
  })
  it('a new name or a new rule keeps the day and the history', () => {
    const [marked] = settle(goalWith(step(rule)), proof, NOW).milestones
    expect(editMilestone(marked!, { title: 'Ten', group: '', rule: { ...rule, km: 12 }, byItself: true })).toMatchObject({ id: marked!.id, title: 'Ten', doneOn: '2027-02-01', history: marked!.history })
  })
  it('refuses a day to come, and rules that cannot be', () => {
    expect(() => reach(step(null), '2027-07-01', '', NOW, TODAY)).toThrow('not come yet')
    expect(() => step({ ...rule, km: 0 })).toThrow('kilometres')
    expect(() => step({ kind: 'weeks', exercises: [], perWeek: 2, weeks: 6, from: '2027-04-05', to: '2027-05-02' })).toThrow('up to 4')
    expect(() => createMilestone({ title: ' ' })).toThrow('name')
  })
  it('points at the first one that is open, in your order', () => {
    const [a, b] = [reach(step(null), '2027-02-01', '', NOW, TODAY), step(null)]
    expect(nextMilestone(goalWith(a, b), TODAY)).toMatchObject({ id: b.id })
    expect(nextMilestone(goalWith(a), TODAY)).toBeNull()
    const spring = step({ kind: 'weeks', exercises: ['dance'], perWeek: 2, weeks: 2, from: '2027-04-05', to: '2027-05-02' })
    expect(nextMilestone(goalWith(spring, b), '2027-05-02')).toMatchObject({ id: spring.id })
    expect(nextMilestone(goalWith(spring, b), '2027-05-03')).toMatchObject({ id: b.id }) // its weeks have passed
  })
})

describe('a target date', () => {
  it('is a plan: it never marks a milestone, before or after it passes, and leaves no line in the history', () => {
    const aimed = aimFor(createMilestone({ title: 'By hand' }), '2027-03-01')
    expect(aimed).toMatchObject({ targetOn: '2027-03-01', doneOn: null, history: [] })
    const goal = goalWith(aimed)
    expect(settle(goal, proofOf([]), NOW)).toBe(goal)
    expect(standingOf(aimed, null)).toBe('open')
  })
  it('is apart from the day it was reached, and stays when the rest is edited', () => {
    const done = reach(aimFor(createMilestone({ title: 'By hand' }), '2027-03-01'), '2027-04-02', '', NOW, TODAY)
    expect(done).toMatchObject({ targetOn: '2027-03-01', doneOn: '2027-04-02' })
    expect(aimFor(done, null)).toMatchObject({ targetOn: null, doneOn: '2027-04-02', id: done.id, history: done.history })
    expect(editMilestone(done, { title: 'New name', group: '', rule: null, byItself: false }).targetOn).toBe('2027-03-01')
    expect(createMilestone({ title: 'No date' }).targetOn).toBeNull()
  })
})
