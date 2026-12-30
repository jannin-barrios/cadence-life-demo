import { expect, it } from 'vitest'
import { complete, logMinutes, reschedule, skip, type Activity } from '../../src/domain/activity'
import { annualProgress, createAnnualGoal, editAnnualGoal, readMilestones, type Measure } from '../../src/domain/annualGoal'
import { consistencyOf, nextSession } from '../../src/domain/consistency'
import { createRoutine, suggestActivities } from '../../src/domain/routine'
import { routineInput } from './samples'

const NOW = '2027-01-20T10:00:00Z'
const goal = (measure: Measure) => createAnnualGoal({ title: 'Swim', category: 'movement', note: '', year: 2027, measure, target: measure === 'none' ? null : 60, milestones: [], achievedOn: null })
const sessions = goal('sessions')
const minutes = goal('minutes')
const swim = createRoutine({
  ...routineInput, title: 'Swim', weekdays: [2], start: '07:00', minutes: 40, startsOn: '2026-12-29', endsOn: null, modes: ['work'], everyWeeks: 1, annualGoalIds: [sessions.id, minutes.id],
})
// Tuesdays: 29 Dec, 5, 12, 19 and 26 January.
const [december, first, second, third, fourth] = suggestActivities([swim], {}, [], '2026-12-29', '2027-01-31') as [Activity, Activity, Activity, Activity, Activity]
const done = (a: Activity, took: number | null = null) => logMinutes(complete(a, NOW), took)

it('counts only completed sessions, in the year of the goal', () => {
  const all = [done(december, 40), done(first, 35), done(second), skip(third), fourth]
  expect(annualProgress(sessions, [swim], all)).toEqual({ done: 2, untimed: 0 })
  expect(annualProgress(minutes, [swim], all)).toEqual({ done: 35, untimed: 1 })
})
it('does not move without a link or without a rule', () => {
  expect(annualProgress(sessions, [{ ...swim, annualGoalIds: [] }], [done(first)])).toEqual({ done: 0, untimed: 0 })
  expect(annualProgress(goal('none'), [swim], [done(first)])).toBeNull()
})
it('refuses a measured goal without a target', () => {
  expect(() => createAnnualGoal({ ...sessions, target: null })).toThrow('how much')
})
it('counts a moved session once, on its new day', () => {
  const [moved, copy] = reschedule(first, '2027-01-07', null)
  const result = consistencyOf([swim.id], [moved, done(copy, 40)], '2027-01-01', '2027-01-20')
  expect(result).toMatchObject({ done: 1, expected: 1, skipped: 0 })
  expect(annualProgress(sessions, [swim], [moved, done(copy, 40)])!.done).toBe(1)
})
it('keeps what you skipped out of the rate, and today out until you record it', () => {
  const all = [done(first), skip(second), third, fourth]
  expect(consistencyOf([swim.id], all, '2027-01-01', '2027-01-26')).toMatchObject({ done: 1, skipped: 1, expected: 2 })
  expect(nextSession([swim.id], all, '2027-01-26')).toBe(fourth)
})
it('moves a goal with milestones only when you confirm one, whatever its routines did', () => {
  const goal = createAnnualGoal({ title: 'Half marathon', category: 'movement', note: '', year: 2027, measure: 'milestones', target: 21, achievedOn: null, milestones: readMilestones('Run 10 km\n\n Run 15 km \nFinish the race', []) })
  expect(goal.target).toBeNull()
  const linked = { ...swim, annualGoalIds: [goal.id] }
  expect(annualProgress(goal, [linked], [done(first), done(second), done(third)])).toEqual({ done: 0, untimed: 0 })
  const confirmed = { ...goal, milestones: goal.milestones.map((m, i) => (i === 0 ? { ...m, doneOn: '2027-03-01' } : m)) }
  expect(annualProgress(confirmed, [linked], [])).toEqual({ done: 1, untimed: 0 })
  // Writing the list again keeps what was confirmed.
  const edited = editAnnualGoal(confirmed, { ...confirmed, milestones: readMilestones('Run 10 km\nRun 18 km', confirmed.milestones) })
  expect(edited.milestones.map((m) => m.doneOn)).toEqual(['2027-03-01', null])
})
it('counts a session in the year it happened', () => {
  expect(annualProgress(sessions, [swim], [{ ...done(december), completedOn: '2027-01-02' }])!.done).toBe(1)
})
