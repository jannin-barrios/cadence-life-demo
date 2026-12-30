import { expect, test } from 'vitest'
import { complete, logMinutes, planActivity, reschedule, type Category } from '../../src/domain/activity'
import { areaByDay } from '../../src/domain/home'

const now = '2027-01-05T10:00:00Z'
const plan = (plannedDate: string, category: Category = 'movement', plannedStart: string | null = null, title = 'Swim') =>
  planActivity({ title, category, note: '', plannedDate, plannedStart, plannedMinutes: 40, goalId: null })

test('an area counts logged minutes and never guesses the ones you did not log', () => {
  const activities = [
    logMinutes(complete(plan('2027-01-04'), now), 35),
    complete(plan('2027-01-04'), now),
    plan('2027-01-05'),
    logMinutes(complete(plan('2027-01-05', 'work'), now), 90),
  ]
  expect(areaByDay(activities, 'movement', ['2027-01-04', '2027-01-05'])).toEqual([
    { date: '2027-01-04', minutes: 35, untimed: 1, open: 0 },
    { date: '2027-01-05', minutes: 0, untimed: 0, open: 1 },
  ])
})

test('a moved activity counts once, on its new day', () => {
  const moved = reschedule(plan('2027-01-04'), '2027-01-05', null)
  expect(areaByDay(moved, 'movement', ['2027-01-04', '2027-01-05']).map((d) => d.open)).toEqual([0, 1])
})
