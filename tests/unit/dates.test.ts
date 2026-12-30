import { expect, it } from 'vitest'
import { addDays, dateInParis, formatDate, formatMinutes, timeInParis, weekOf } from '../../src/domain/dates'

it('uses the date in Paris, not the date in UTC', () => {
  expect(dateInParis('2027-01-04T23:30:00Z')).toBe('2027-01-05') // winter, UTC+1
  expect(dateInParis('2027-07-04T22:30:00Z')).toBe('2027-07-05') // summer, UTC+2
  expect(dateInParis('2027-01-04T22:30:00Z')).toBe('2027-01-04')
})
it('follows the clock change on 28 March 2027', () => {
  expect(timeInParis('2027-03-28T00:59:00Z')).toBe('01:59')
  expect(timeInParis('2027-03-28T01:00:00Z')).toBe('03:00')
})
it('adds calendar days across clock changes, months and years', () => {
  expect(addDays('2027-03-27', 1)).toBe('2027-03-28')
  expect(addDays('2027-03-28', 1)).toBe('2027-03-29')
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
})
it('starts the week on Monday', () => {
  expect(weekOf('2027-01-03')).toEqual([
    '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
  ])
})
it('formats the European way', () => {
  expect(formatDate('2027-01-05', { day: '2-digit', month: '2-digit', year: 'numeric' })).toBe('05/01/2027')
  expect([formatMinutes(45), formatMinutes(60), formatMinutes(65)]).toEqual(['45 min', '1 h', '1 h 05'])
})
