import { describe, expect, it } from 'vitest'
import {
  complete, logExtra, logMinutes, markNotCompleted, partOfDay, planActivity, reopen, reschedule, skip, sortForTimeline, summariseDay, upNext,
  type ActivityInput,
} from '../../src/domain/activity'

const NOW = '2027-01-05T06:42:10Z'
const run: ActivityInput = {
  title: 'Easy run', category: 'movement', note: '', plannedDate: '2027-01-05', plannedStart: '07:00', plannedMinutes: 30, goalId: null,
}

describe('recording what happened', () => {
  it('completing never invents a duration', () => {
    const done = complete(planActivity(run), NOW)
    expect(done).toMatchObject({ status: 'completed', completedAt: NOW, actualMinutes: null, plannedMinutes: 30 })
  })
  it('keeps planned and actual minutes apart', () => {
    expect(logMinutes(complete(planActivity(run), NOW), 42)).toMatchObject({ plannedMinutes: 30, actualMinutes: 42 })
  })
  it('refuses a duration on something that is not done', () => {
    expect(() => logMinutes(planActivity(run), 30)).toThrow()
  })
  it('undo clears the facts and keeps the plan', () => {
    const plan = planActivity(run)
    expect(reopen(logMinutes(complete(plan, NOW), 42))).toEqual(plan)
    expect(reopen(skip(plan))).toEqual(plan)
  })
  it('logs an unplanned activity as a fact without a plan', () => {
    expect(logExtra(run, NOW)).toMatchObject({ origin: 'extra', status: 'completed', plannedMinutes: null, actualMinutes: 30 })
  })
})

describe('rescheduling', () => {
  it('keeps the original on its day and opens a linked copy', () => {
    const plan = markNotCompleted(planActivity(run))
    const [original, copy] = reschedule(plan, '2027-01-06', '18:00')
    expect(original).toMatchObject({ id: plan.id, status: 'rescheduled', plannedDate: '2027-01-05', movedToDate: '2027-01-06' })
    expect(copy).toMatchObject({ status: 'open', plannedDate: '2027-01-06', plannedStart: '18:00', movedFromId: plan.id })
    expect(copy.id).not.toBe(plan.id)
  })
  it('never increases the planned load of the copy', () => {
    const [, copy] = reschedule(planActivity(run), '2027-01-06', null)
    expect(copy.plannedMinutes).toBe(30)
  })
  it('refuses the same day, completed activities, and moving twice', () => {
    const plan = planActivity(run)
    expect(() => reschedule(plan, plan.plannedDate, '20:00')).toThrow()
    expect(() => reschedule(complete(plan, NOW), '2027-01-06', null)).toThrow()
    expect(() => reschedule(reschedule(plan, '2027-01-06', null)[0], '2027-01-07', null)).toThrow()
  })
})

describe('the day', () => {
  it('rejects an empty name and an impossible duration', () => {
    expect(() => planActivity({ ...run, title: '   ' })).toThrow()
    expect(() => planActivity({ ...run, plannedMinutes: 0 })).toThrow()
    expect(() => planActivity({ ...run, plannedMinutes: 1.5 })).toThrow()
  })
  it('puts timed activities in order and the others last', () => {
    const at = (plannedStart: string | null, title: string) => planActivity({ ...run, plannedStart, title })
    expect(sortForTimeline([at(null, 'c'), at('18:00', 'b'), at('07:00', 'a')]).map((a) => a.title)).toEqual(['a', 'b', 'c'])
  })
  it('summarises the plan, the facts and what is unknown', () => {
    const done = logMinutes(complete(planActivity(run), NOW), 42)
    const doneNoDuration = complete(planActivity(run), NOW)
    const [moved] = reschedule(planActivity(run), '2027-01-06', null)
    expect(summariseDay([done, doneNoDuration, moved, planActivity(run), logExtra(run, NOW)])).toEqual({
      planned: 3, plannedDone: 2, extras: 1, plannedMinutes: 90, loggedMinutes: 72, doneWithoutDuration: 1,
    })
  })
})

describe('what to look at first today', () => {
  const at = (plannedStart: string | null, plannedMinutes: number | null = 30) => planActivity({ ...run, plannedStart, plannedMinutes })
  it('is the activity happening now, until its planned time is over', () => {
    const [first, second] = [at('09:00', 60), at('11:00')]
    expect(upNext([second, first], '09:59')).toBe(first)
    expect(upNext([second, first], '10:00')).toBe(second)
  })
  it('ignores what is recorded, has no time, or is over', () => {
    expect(upNext([skip(at('12:00')), at(null), at('08:00', null)], '09:00')).toBeNull()
  })
  it('groups the day by when it starts', () => {
    expect([at('11:59'), at('12:00'), at('18:00'), at(null)].map(partOfDay)).toEqual(['Morning', 'Afternoon', 'Evening', 'Any time'])
  })
})
