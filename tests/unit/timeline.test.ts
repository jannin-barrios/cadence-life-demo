import { expect, it } from 'vitest'
import { planActivity } from '../../src/domain/activity'
import { hoursShown, landing, placeInDay } from '../../src/domain/timeline'

const at = (plannedStart: string | null, plannedMinutes: number | null, title = 'Run') =>
  planActivity({ title, category: 'movement', note: '', plannedDate: '2027-01-05', plannedStart, plannedMinutes, goalId: null })
const lanes = (...activities: ReturnType<typeof at>[]) => placeInDay(activities).map((s) => [s.lane, s.lanes])

it('gives an activity the full width when nothing else is on', () => {
  expect(lanes(at('07:00', 60), at('08:00', 60))).toEqual([[0, 1], [0, 1]])
})
it('shares the width between activities at the same time, and only between them', () => {
  expect(lanes(at('09:00', 90), at('09:30', 30), at('10:00', 60), at('15:00', 30))).toEqual([[0, 2], [1, 2], [1, 2], [0, 1]])
})
it('leaves out activities for any time, and gives a short one a height you can tap', () => {
  const [slot, ...others] = placeInDay([at(null, 30), at('07:00', null)])
  expect(slot).toMatchObject({ from: 420, to: 450 })
  expect(others).toEqual([])
})
it('shows more hours only when they are needed, and never goes past midnight', () => {
  expect(hoursShown([])).toEqual({ first: 7, last: 22 })
  expect(hoursShown(placeInDay([at('05:30', 30), at('23:45', 120)]))).toEqual({ first: 4, last: 24 })
})
it('lands on a quarter of an hour, whole and inside the hours you see', () => {
  const shown = { first: 7, last: 22 }
  expect(landing(900, 77, 60, shown)).toBe(975) // 15:00 and 77 minutes: 16:15
  expect(landing(1240, 3, 90, shown)).toBe(1230) // 20:40 goes to a quarter, and never ends after what you see
  expect(landing(480, -600, 30, shown)).toBe(420)
  expect(landing(480, 0, 0, shown)).toBe(480)
  expect(landing(1200, 600, 0, shown)).toBe(1305)
})
