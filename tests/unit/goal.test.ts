import { expect, it } from 'vitest'
import { complete, logExtra, logMinutes, planActivity, recordFacts, reschedule, summariseDay } from '../../src/domain/activity'
import { createGoal, editGoal, goalProgress } from '../../src/domain/goal'

const NOW = '2027-01-05T06:42:10Z'
const goal = createGoal({ title: 'Portuguese', category: 'learning', weeklyMinutes: 150, sessionMinutes: 30, startsOn: '2027-01-01', endsOn: null, modes: ['work', 'school', 'vacation'] })
const session = { title: 'Portuguese', category: 'learning', note: '', plannedDate: '2027-01-05', plannedStart: null, plannedMinutes: 30, goalId: goal.id } as const
const week = ['2027-01-04', '2027-01-10'] as const

it('adds up what was logged, and keeps planned time apart', () => {
  const activities = [
    logExtra(session, NOW),
    logMinutes(complete(planActivity(session), NOW), 45),
    planActivity(session),
    logExtra({ ...session, goalId: null }, NOW), // not linked
    logExtra({ ...session, plannedDate: '2027-01-11' }, NOW), // next week
  ]
  expect(goalProgress(goal, activities, ...week)).toEqual({ loggedMinutes: 75, sessions: 2, plannedMinutes: 30, sessionsWithoutDuration: 0 })
})
it('counts a session once, in the week it really happened', () => {
  const late = recordFacts(planActivity({ ...session, plannedDate: '2027-01-03' }), { minutes: 40, partial: false, completedOn: '2027-01-04', log: {} }, NOW)
  expect(goalProgress(goal, [late, late], ...week)).toMatchObject({ loggedMinutes: 40, sessions: 1 })
  expect(goalProgress(goal, [late], '2026-12-28', '2027-01-03').sessions).toBe(0)
})
it('never guesses the length of a session', () => {
  expect(goalProgress(goal, [complete(planActivity(session), NOW)], ...week)).toMatchObject({ loggedMinutes: 0, sessions: 1, sessionsWithoutDuration: 1 })
})
it('counts a rescheduled session once', () => {
  expect(goalProgress(goal, reschedule(planActivity(session), '2027-01-07', null), ...week).plannedMinutes).toBe(30)
})
it('does not call a goal session unplanned', () => {
  expect(summariseDay([logExtra(session, NOW)])).toMatchObject({ extras: 0, loggedMinutes: 30 })
})
it('refuses a goal without time', () => {
  expect(() => createGoal({ ...goal, weeklyMinutes: 0 })).toThrow()
})

it('says which goals of the year it helps, once each, and an edit that does not mention them keeps them', () => {
  const { id: _, stamp: __, annualGoalIds: ___, ...input } = goal
  const linked = createGoal({ ...input, annualGoalIds: ['a', 'a', 'b'] })
  expect(linked.annualGoalIds).toEqual(['a', 'b'])
  expect(editGoal(linked, input).annualGoalIds).toEqual(['a', 'b'])
  expect(editGoal(linked, { ...input, annualGoalIds: [] }).annualGoalIds).toEqual([])
  expect(createGoal(input).annualGoalIds).toEqual([])
})
