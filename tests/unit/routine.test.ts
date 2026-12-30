import { describe, expect, it } from 'vitest'
import { complete, editActivity, reschedule } from '../../src/domain/activity'
import { createRoutine, editRoutine, pastToKeep, suggestActivities } from '../../src/domain/routine'
import { endToday } from '../../src/domain/period'
import { routineInput } from './samples'

const NOW = '2027-01-05T06:42:10Z'
const input = routineInput
const run = createRoutine(input)
const days = (activities: { plannedDate: string }[]) => activities.map((a) => a.plannedDate)
const january = ['2027-01-01', '2027-01-31'] as const

describe('suggesting activities', () => {
  it('follows the days of the week', () => {
    expect(days(suggestActivities([run], {}, [], ...january))).toEqual(['2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26'])
  })
  it('includes the first and the last day', () => {
    const short = createRoutine({ ...input, startsOn: '2027-01-12', endsOn: '2027-01-19' })
    expect(days(suggestActivities([short], {}, [], ...january))).toEqual(['2027-01-12', '2027-01-19'])
  })
  it('keeps the wall-clock time when the clocks change', () => {
    const sunday = createRoutine({ ...input, weekdays: [7] })
    const around = suggestActivities([sunday], {}, [], '2027-03-21', '2027-04-04')
    expect(around.map((a) => [a.plannedDate, a.plannedStart])).toEqual([
      ['2027-03-21', '07:00'], ['2027-03-28', '07:00'], ['2027-04-04', '07:00'],
    ])
  })
  it('respects the mode, and shows everything on a day without one', () => {
    const modes = { '2027-01-05': 'vacation', '2027-01-12': 'school' } as const
    expect(days(suggestActivities([run], modes, [], ...january))).toEqual(['2027-01-12', '2027-01-19', '2027-01-26'])
  })
  it('gives the same day the same id on every device', () => {
    const [a] = suggestActivities([run], {}, [], ...january)
    const [b, c] = suggestActivities([run], {}, [], ...january)
    expect(a!.id).toBe(b!.id)
    expect(b!.id).not.toBe(c!.id)
    expect(a!.id).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)
  })
})

describe('once something is recorded', () => {
  const [first] = suggestActivities([run], {}, [], '2027-01-05', '2027-01-05')
  it('does not suggest it again, whether completed, rescheduled or edited to another day', () => {
    const versions = [
      [complete(first!, NOW)],
      reschedule(first!, '2027-01-07', null),
      [editActivity(first!, { ...first!, plannedDate: '2027-02-20' })],
    ]
    for (const stored of versions) expect(suggestActivities([run], {}, stored, '2027-01-05', '2027-01-05')).toEqual([])
  })
  it('rescheduling onto another day of the routine keeps both', () => {
    const stored = reschedule(first!, '2027-01-12', null)
    expect(days(suggestActivities([run], {}, stored, '2027-01-12', '2027-01-12'))).toEqual(['2027-01-12'])
  })
})

describe('changing a routine', () => {
  it('leaves the past as it was', () => {
    const today = '2027-01-20'
    const done = complete(suggestActivities([run], {}, [], '2027-01-05', '2027-01-05')[0]!, NOW)
    const kept = pastToKeep(run, {}, [done], today)
    expect(days(kept)).toEqual(['2027-01-12', '2027-01-19'])

    const changed = editRoutine(run, { ...input, title: 'Evening run', weekdays: [3], start: '19:00' })
    const all = [done, ...kept, ...suggestActivities([changed], {}, [done, ...kept], '2027-01-20', '2027-01-31')]
    expect(all.map((a) => [a.plannedDate, a.title])).toEqual([
      ['2027-01-05', 'Easy run'], ['2027-01-12', 'Easy run'], ['2027-01-19', 'Easy run'],
      ['2027-01-20', 'Evening run'], ['2027-01-27', 'Evening run'],
    ])
  })
  it('ends yesterday, or disappears if it never started', () => {
    expect(endToday(run, '2027-01-20')).toMatchObject({ endsOn: '2027-01-19' })
    expect(endToday(run, '2027-01-01')).toBeNull()
  })
  it('refuses a routine that could never happen', () => {
    expect(() => createRoutine({ ...input, weekdays: [] })).toThrow()
    expect(() => createRoutine({ ...input, modes: [] })).toThrow()
    expect(() => createRoutine({ ...input, endsOn: '2026-12-31' })).toThrow()
  })
})

it('repeats every other week, counted from the week it starts in', () => {
  const fortnight = createRoutine({ ...input, weekdays: [2, 5], everyWeeks: 2, startsOn: '2027-01-07', endsOn: null })
  const dates = suggestActivities([fortnight], {}, [], '2027-01-04', '2027-02-05').map((a) => a.plannedDate)
  expect(dates).toEqual(['2027-01-08', '2027-01-19', '2027-01-22', '2027-02-02', '2027-02-05'])
})

