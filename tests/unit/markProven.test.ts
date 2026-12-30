import { expect, it } from 'vitest'
import { canProve, markProven } from '../../src/data/markProven'
import { createLocalRepository } from '../../src/data/localRepository'
import { ConflictError } from '../../src/data/Repository'
import { complete, planActivity, recordFacts, skip, type Activity } from '../../src/domain/activity'
import { createAnnualGoal } from '../../src/domain/annualGoal'
import { NO_FOOD } from '../../src/domain/food/data'
import { createMilestone, reopen, type Milestone } from '../../src/domain/milestone'
import { createRoutine } from '../../src/domain/routine'
import { routineInput } from './samples'

// Everything here is invented.
const [TODAY, NOW] = ['2027-06-30', '2027-06-30T10:00:00Z']
const repo = () => {
  const store = new Map<string, string>()
  return createLocalRepository({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) }, 'test', () => ({ activities: [], routines: [], goals: [], annualGoals: [], transactions: [], scheduledPayments: [], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null, modes: {}, daySettings: null, ...NO_FOOD }))
}
const goalWith = (...milestones: Milestone[]) => createAnnualGoal({ title: 'Go far', category: 'movement', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null, milestones })
const ten = () => createMilestone({ title: 'Ten', rule: { kind: 'distance', exercise: 'running', km: 10 }, byItself: true })
const run = (date: string, distance: number): Activity => recordFacts({ ...planActivity({ title: 'Run', category: 'movement', note: '', plannedDate: date, plannedStart: null, plannedMinutes: 60, goalId: null }), exercise: 'running' }, { minutes: 60, partial: false, completedOn: date, log: { distance } }, NOW)

it('marks what a completed session proves, once, and leaves the goal and the rest to you', async () => {
  const r = repo()
  const asks = createMilestone({ title: 'The race', rule: { kind: 'distance', exercise: 'running', km: 10 }, byItself: false })
  await r.save({ annualGoals: [goalWith(ten(), asks, createMilestone({ title: 'By hand' }))], activities: [run('2027-05-01', 10.2)] })
  expect((await markProven(r, TODAY, NOW)).map((m) => m.title)).toEqual(['Ten'])
  const [goal] = await r.listAnnualGoals()
  expect(goal!.milestones.map((m) => m.doneOn)).toEqual(['2027-05-01', null, null])
  expect(goal!.achievedOn).toBeNull()
  expect(await markProven(r, TODAY, NOW)).toEqual([])
  expect((await r.listAnnualGoals())[0]!.milestones[0]!.history).toHaveLength(1)
})
it('does not touch a reached milestone when an older session changes or disappears', async () => {
  const r = repo()
  const long = run('2027-05-01', 10.2)
  await r.save({ annualGoals: [goalWith(ten())], activities: [long] })
  await markProven(r, TODAY, NOW)
  const before = await r.listAnnualGoals()
  await r.save({ activities: [run('2027-02-01', 12)], remove: { activities: await r.listActivities('2027-05-01', '2027-05-01') } })
  expect(await markProven(r, TODAY, NOW)).toEqual([])
  expect(await r.listAnnualGoals()).toEqual(before)
})
it('does not mark again what you opened again', async () => {
  const r = repo()
  await r.save({ annualGoals: [goalWith(ten())], activities: [run('2027-05-01', 11)] })
  await markProven(r, TODAY, NOW)
  const [goal] = await r.listAnnualGoals()
  await r.save({ annualGoals: [{ ...goal!, milestones: goal!.milestones.map((m) => reopen(m, 'The watch was wrong', NOW)) }] })
  expect(await markProven(r, TODAY, NOW)).toEqual([])
})
it('counts the sessions of linked routines, without the skipped and the planned ones', async () => {
  const r = repo()
  const goal = goalWith(createMilestone({ title: 'Two of them', rule: { kind: 'sessions', exercises: [], count: 2 }, byItself: true }))
  const routine = createRoutine({ ...routineInput, category: 'personal', annualGoalIds: [goal.id] })
  const session = (date: string): Activity => ({ ...planActivity({ title: 'Care', category: 'personal', note: '', plannedDate: date, plannedStart: null, plannedMinutes: 45, goalId: null }), routineId: routine.id, routineDate: date })
  await r.save({ annualGoals: [goal], routines: [routine], activities: [complete(session('2027-06-06'), '2027-06-06T18:00:00Z'), skip(session('2027-06-13')), session('2027-06-20')] })
  expect(await markProven(r, TODAY, NOW)).toEqual([])
  await r.save({ activities: [complete(session('2027-06-27'), '2027-06-27T18:00:00Z')] })
  expect((await markProven(r, TODAY, NOW)).map((m) => m.title)).toEqual(['Two of them'])
})
it('reads a goal of a year that has not begun without inventing anything, and lets another device win', async () => {
  const r = repo()
  await r.save({ annualGoals: [goalWith(ten())], activities: [run('2026-12-28', 12)] })
  expect(await markProven(r, '2026-12-29', '2026-12-29T10:00:00Z')).toEqual([])
  await r.save({ activities: [run('2027-01-03', 12)] })
  expect(await markProven({ ...r, save: () => Promise.reject(new ConflictError()) }, TODAY, NOW)).toEqual([])
})
it('looks only after changes that can prove something', () => {
  expect(canProve({ activities: [] })).toBe(true)
  expect(canProve({ remove: { transactions: [] } })).toBe(true)
  expect(canProve({ foods: [] })).toBe(false)
})
