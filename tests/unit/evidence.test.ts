import { describe, expect, it } from 'vitest'
import { complete, planActivity, recordFacts, skip, type Activity } from '../../src/domain/activity'
import { createAnnualGoal, type AnnualGoal } from '../../src/domain/annualGoal'
import { deadlinesOf, moveDeadline, reachDeadline } from '../../src/domain/deadline'
import { EXERCISES, type Exercise, type Movement } from '../../src/domain/exercise'
import { createGoal } from '../../src/domain/goal'
import { aimFor, createMilestone, describeRule, evidenceOf, reach, reopen, settle, standingOf, type Milestone, type Proof, type Rule } from '../../src/domain/milestone'
import type { ReadingSession } from '../../src/domain/reading'
import { changeFrom, createRoutine, type Routine } from '../../src/domain/routine'
import { createMove, createPocket, type Pocket } from '../../src/domain/savings'
import { routineInput } from './samples'

// Everything here is invented.
const [NOW, TODAY] = ['2027-06-30T10:00:00Z', '2027-06-30']
const NOTHING: Proof = { activities: [], routines: [], goals: [], savings: { pockets: [], moves: [], spent: [] }, library: { books: [], sessions: [] } }
const goalWith = (...milestones: Milestone[]): AnnualGoal => createAnnualGoal({ title: 'A goal', category: 'movement', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null, milestones: milestones.length > 0 ? milestones : [createMilestone({ title: 'A step' })] })
const auto = (title: string, rule: Rule) => createMilestone({ title, rule, byItself: true })
const reached = (goal: AnnualGoal, proof: Partial<Proof>) => settle(goal, { ...NOTHING, ...proof }, NOW).milestones.filter((m) => m.doneOn !== null).map((m) => m.title)
const plan = (date: string, title: string, more: Partial<Activity> = {}): Activity => ({ ...planActivity({ title, category: 'learning', note: '', plannedDate: date, plannedStart: null, plannedMinutes: 30, goalId: null }), ...more })
const did = (date: string, title: string, more: Partial<Activity> = {}): Activity => ({ ...complete(plan(date, title), `${date}T18:00:00Z`), completedOn: date, ...more })
const moved = (date: string, exercise: Movement, more: Partial<Activity> = {}) => did(date, exercise, { category: 'movement', exercise, ...more })
const ALL = Object.keys(EXERCISES) as Exercise[]
const YEAR = { from: '2027-01-01', to: '2027-12-31' }

it('a study session moves only the goal it helps', () => {
  const [language, other] = [goalWith(auto('Two sessions', { kind: 'sessions', exercises: [], count: 2 }), auto('One hour', { kind: 'time', minutes: 60 }), createMilestone({ title: 'The level' })), goalWith(auto('Two sessions', { kind: 'sessions', exercises: [], count: 2 }))]
  const routine = createRoutine({ ...routineInput, title: 'Italian', category: 'learning', annualGoalIds: [language.id] })
  const activities = [did('2027-01-04', 'Italian', { routineId: routine.id, actualMinutes: 30 }), did('2027-01-05', 'Italian', { routineId: routine.id, actualMinutes: 30 }), plan('2027-01-06', 'Italian', { routineId: routine.id }), skip(plan('2027-01-07', 'Italian', { routineId: routine.id }))]
  expect(reached(language, { activities, routines: [routine] })).toEqual(['Two sessions', 'One hour'])
  expect(reached(other, { activities, routines: [routine] })).toEqual([])
})
it('10 km prove 10 km and nothing longer', () => {
  const goal = goalWith(...[5, 10, 15, 18].map((km) => auto(`${km}`, { kind: 'distance', exercise: 'running', km })))
  const run = recordFacts(plan('2027-04-03', 'Run', { category: 'movement', exercise: 'running' }), { minutes: 62, partial: false, completedOn: '2027-04-03', log: { distance: 10 } }, NOW)
  expect(reached(goal, { activities: [run, run] })).toEqual(['5', '10'])
})
it('one class counts for two goals and only once in each, and a planned one for none', () => {
  const [dance, active] = [goalWith(auto('Two', { kind: 'sessions', exercises: ['dance'], count: 2 })), goalWith(auto('Week', { kind: 'weeks', exercises: ALL, perWeek: 2, weeks: 1, ...YEAR }))]
  const [one, two] = [moved('2027-01-05', 'dance'), moved('2027-01-07', 'dance')]
  const undecided = did('2027-01-06', 'Choose a class', { category: 'personal' }) // it has no kind of exercise, so it is not a class, whatever happens to it
  const planned = plan('2027-01-07', 'Class', { category: 'movement', exercise: 'dance' })
  for (const goal of [dance, active]) {
    expect(reached(goal, { activities: [one, one, undecided, planned, moved('2027-01-08', 'recovery')] })).toEqual([])
    expect(reached(goal, { activities: [one, two] })).toHaveLength(1)
  }
})
it('counts months, whatever weeks they have', () => {
  const rule: Rule = { kind: 'months', exercises: ['dance'], perMonth: 2, months: 2, ...YEAR }
  const days = ['2027-01-31', '2027-02-01', '2027-02-28', '2027-04-02'].map((d) => moved(d, 'dance'))
  expect(evidenceOf(goalWith(), rule, { ...NOTHING, activities: days })).toMatchObject({ done: 1, metOn: null, text: '1 of 2 months with 2 or more' })
  expect(evidenceOf(goalWith(), rule, { ...NOTHING, activities: [...days, moved('2027-04-30', 'dance')] })).toMatchObject({ metOn: '2027-04-30' })
})

describe('a weekly goal that helps', () => {
  const course = createGoal({ title: 'Course', category: 'learning', weeklyMinutes: 90, sessionMinutes: 45, startsOn: '2027-01-01', endsOn: null, modes: ['work'] })
  const work = createGoal({ title: 'Client work', category: 'work', weeklyMinutes: 300, sessionMinutes: null, startsOn: '2027-01-01', endsOn: null, modes: ['work'] })
  it('studying never passes the exam, and work counts when you say what you finished', () => {
    const goal = goalWith(auto('Study twice', { kind: 'sessions', exercises: [], count: 2, only: [course.id] }), createMilestone({ title: 'Pass the exam' }), createMilestone({ title: 'Two results', rule: { kind: 'sessions', exercises: [], count: 2, only: [work.id], withResult: true } }))
    const goals = [course, work].map((g) => ({ ...g, annualGoalIds: [goal.id] }))
    const activities = [did('2027-01-04', 'Course', { goalId: course.id }), did('2027-01-05', 'Course', { goalId: course.id }), did('2027-01-06', 'Site', { goalId: work.id, log: { result: 'The home page' } }), did('2027-01-07', 'Site', { goalId: work.id })]
    expect(reached(goal, { activities, goals })).toEqual(['Study twice'])
    expect(reached(goal, { activities })).toEqual([]) // nothing is linked
    expect(evidenceOf(goal, goal.milestones[2]!.rule!, { ...NOTHING, activities, goals })).toMatchObject({ done: 1, text: '1 of 2 finished pieces of work', notes: ['1 session does not say what you finished, so not counted.'] })
    const both = { ...NOTHING, goals, activities: [...activities, did('2027-01-08', 'Site', { goalId: work.id, log: { result: 'The shop' } })] }
    const [result] = settle(goal, both, NOW).milestones.slice(2)
    expect(result!.doneOn).toBeNull()
    expect(standingOf(result!, evidenceOf(goal, result!.rule!, both))).toBe('ready')
  })
  it('one routine keeps counting after it changes from a day on', () => {
    const goal = goalWith()
    const [before, after] = changeFrom(createRoutine({ ...routineInput, title: 'Plan meals', category: 'food', annualGoalIds: [goal.id] }), { ...routineInput, title: 'Plan meals', category: 'food', annualGoalIds: [goal.id], start: '09:00' }, '2027-02-01') as [Routine, Routine]
    const rule: Rule = { kind: 'weeks', exercises: [], perWeek: 1, weeks: 2, ...YEAR, only: [before.id] }
    const activities = [did('2027-01-08', 'Plan', { routineId: before.id }), did('2027-02-12', 'Plan', { routineId: after.id }), did('2027-02-19', 'Else', { annualGoalIds: [goal.id] })]
    expect(evidenceOf(goal, rule, { ...NOTHING, activities, routines: [before, after] })).toMatchObject({ metOn: '2027-02-12', done: 2 })
  })
})

describe('savings', () => {
  const pocket = (name: string, target: number | null): Pocket => createPocket({ name, target, note: '' }, 'EUR')
  const move = (p: Pocket, kind: 'in' | 'out', amount: number, date: string) => createMove({ pocketId: p.id, kind, amount, date, note: '' }, NOW)
  const [rainy, trip] = [pocket('Rainy day', 100_000), pocket('Trip', null)]
  const part = (share: 0 | 25 | 50 | 75 | 100): Rule => ({ kind: 'saved', pocketId: rainy.id, share })
  const goal = goalWith(auto('First', part(0)), auto('Half', part(50)), auto('All', part(100)))
  const savings = (pockets: Pocket[], ...moves: ReturnType<typeof move>[]) => ({ savings: { pockets, moves, spent: [] } })
  it('a real deposit reaches the parts it covers', () => {
    expect(reached(goal, savings([rainy]))).toEqual([])
    expect(reached(goal, savings([rainy], move(rainy, 'in', 100, '2027-01-10')))).toEqual(['First'])
    expect(reached(goal, savings([rainy], move(rainy, 'in', 50_000, '2027-01-10')))).toEqual(['First', 'Half'])
  })
  it('asks for a budget instead of inventing one, but the first money needs none', () => {
    const undecided = goalWith(auto('First', { kind: 'saved', pocketId: trip.id, share: 0 }), auto('Half', { kind: 'saved', pocketId: trip.id, share: 50 }))
    const proof = savings([trip], move(trip, 'in', 5_000, '2027-01-10'))
    expect(reached(undecided, proof)).toEqual(['First'])
    expect(evidenceOf(undecided, undecided.milestones[1]!.rule!, { ...NOTHING, ...proof }).blocked).toBe('Decide the budget of Trip.')
  })
  it('money that goes from one pocket to another is not new savings', () => {
    const all: Rule = { kind: 'saved', pocketId: null, amount: 60_000 }
    const before = [move(rainy, 'in', 50_000, '2027-01-10')]
    const between = [move(rainy, 'out', 20_000, '2027-02-01'), move(trip, 'in', 20_000, '2027-02-01')]
    expect(evidenceOf(goal, all, { ...NOTHING, ...savings([rainy, trip], ...before, ...between) })).toMatchObject({ done: 50_000, metOn: null })
    expect(evidenceOf(goal, all, { ...NOTHING, ...savings([rainy, trip], ...before, ...between, move(trip, 'in', 10_000, '2027-02-02')) })).toMatchObject({ metOn: '2027-02-02' })
  })
  it('stays reached when you spend, take it back or ask for more, and says what is there now', () => {
    const [first, half] = settle(goal, { ...NOTHING, ...savings([rainy], move(rainy, 'in', 50_000, '2027-01-10')) }, NOW).milestones as [Milestone, Milestone]
    const later = { ...NOTHING, ...savings([{ ...rainy, target: 300_000 }], move(rainy, 'in', 50_000, '2027-01-10'), move(rainy, 'out', 45_000, '2027-03-01')) }
    const now = evidenceOf(goalWith(half), half.rule!, later)
    expect(standingOf(half, now)).toBe('reached')
    expect(now.text).toBe('€50.00 of €500.00 saved')
    expect(settle(goalWith(first, half), later, NOW).milestones).toEqual([first, half])
    expect(standingOf(half, evidenceOf(goalWith(half), half.rule!, { ...NOTHING, ...savings([rainy]) }))).toBe('check') // the deposit was a mistake
    expect(reopen(half, 'A mistake', NOW).rule).toEqual(part(50)) // open again, it follows the budget again
  })
})

describe('reading', () => {
  const read = (date: string, minutes: number | null, activityId: string | null = null): ReadingSession => ({ id: crypto.randomUUID(), bookId: crypto.randomUUID(), date, fromAt: 0, toAt: 9, minutes, activityId, recordedAt: NOW })
  const goal = goalWith(auto('Three times', { kind: 'readings', count: 3 }), auto('One hour', { kind: 'readingTime', minutes: 60 }))
  it('counts what you logged, once for each sitting', () => {
    const journey = crypto.randomUUID()
    const sessions = [read('2027-01-05', 20, journey), read('2027-01-05', 10, journey), read('2026-12-31', 90), read('2027-01-06', null)]
    expect(reached(goal, { library: { books: [], sessions } })).toEqual([])
    expect(evidenceOf(goal, { kind: 'readingTime', minutes: 60 }, { ...NOTHING, library: { books: [], sessions } })).toMatchObject({ done: 30, notes: ['1 reading session has no duration, so not counted.'] })
    expect(reached(goal, { library: { books: [], sessions: [...sessions, read('2027-01-07', 30)] } })).toEqual(['Three times', 'One hour'])
  })
  it('a journey that was only done is not reading', () => {
    expect(reached(goal, { activities: ['04', '05', '06'].map((d) => did(`2027-01-${d}`, 'On the train', { actualMinutes: 60 })) })).toEqual([])
  })
})

describe('the day of a milestone in the calendar', () => {
  const race = createMilestone({ title: 'Race', targetOn: '2027-07-31' })
  const goal = { ...goalWith(race, { ...auto('Ten', { kind: 'distance', exercise: 'running', km: 10 }), targetOn: '2027-07-01' }, createMilestone({ title: 'No day' })), title: 'Run' }
  it('is there once, only for what needs you, and follows the milestone both ways', () => {
    const [deadline, ...rest] = deadlinesOf([goal], TODAY)
    expect(rest).toEqual([])
    expect(deadline).toMatchObject({ date: '2027-07-31', state: 'open', milestone: { title: 'Race', isOfficial: false } })
    const later = moveDeadline(deadline!, '2027-09-05', true)
    expect(later.milestones[0]).toMatchObject({ id: race.id, targetOn: '2027-09-05', isOfficial: true, doneOn: null, history: [] })
    expect(later.milestones.slice(1)).toEqual(goal.milestones.slice(1))
    expect(deadlinesOf([later], TODAY).map((d) => d.date)).toEqual(['2027-09-05'])
    expect(deadlinesOf([{ ...goal, milestones: [aimFor(race, '2027-08-01')] }], TODAY).map((d) => d.date)).toEqual(['2027-08-01'])
    expect(aimFor(later.milestones[0]!, null)).toMatchObject({ targetOn: null, isOfficial: false })
  })
  it('stays visible after its day, marks nothing, and keeps both days once reached', () => {
    const [passed] = deadlinesOf([goal], '2027-08-15')
    expect(passed!.state).toBe('passed')
    expect(settle(goal, NOTHING, NOW)).toBe(goal)
    const done = reachDeadline(passed!, '2027-08-15', NOW, '2027-08-15')
    expect(deadlinesOf([done], '2027-08-15')).toMatchObject([{ state: 'reached', date: '2027-07-31', milestone: { doneOn: '2027-08-15', history: [{ by: 'you', what: 'reached' }] } }])
    expect(done.achievedOn).toBeNull()
  })
})

it('says in words what each rule asks for, with the names of today', () => {
  expect(describeRule({ kind: 'sessions', exercises: [], count: 5, only: ['a'] }, () => 'Course')).toBe('5 completed sessions of Course')
  expect(describeRule({ kind: 'saved', pocketId: 'p', share: 50 }, () => 'Trip')).toBe('50% of the budget of Trip put aside')
  expect(describeRule({ kind: 'weeks', exercises: ALL, perWeek: 3, weeks: 4, ...YEAR })).toContain('of any exercise, not recovery')
  expect(() => createMilestone({ title: 'x', rule: { kind: 'saved', pocketId: null } })).toThrow('amount')
  expect(() => createMilestone({ title: 'x', rule: { kind: 'months', exercises: [], perMonth: 1, months: 13, ...YEAR } })).toThrow('up to 12')
  expect(reach(createMilestone({ title: 'x', note: ' why ' }), TODAY, '', NOW, TODAY).note).toBe('why')
})
