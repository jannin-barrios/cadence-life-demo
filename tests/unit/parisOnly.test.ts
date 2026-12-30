import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { dateInParis, instantOf, timeInParis } from '../../src/domain/dates'

/** Cadence plans and records in Europe/Paris only, wherever the device is. */
const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => [f, readFileSync(join('src', f), 'utf8')] as const)
const linesWith = (pattern: RegExp) => files.filter(([f]) => f !== join('domain', 'dates.ts')).flatMap(([f, text]) => text.split('\n').filter((line) => pattern.test(line)).map((line) => `${f}: ${line.trim()}`))

it('never asks the device for a date, an hour or its time zone', () => {
  expect(linesWith(/new Date\(|\.get(UTC)?(Hours|Minutes|Date|Day|Month|FullYear)\(|getTimezoneOffset|toLocale(Date|Time)String|resolvedOptions|geolocation|DateTimeFormat\(/)).toEqual([])
})
it('never cuts the day out of a moment, which is the day in UTC', () => {
  expect(linesWith(/(At|\bat)\??\.slice\(/)).toEqual([])
})
it('changes the day at midnight in Paris, in winter and in summer', () => {
  expect(['2027-01-13T22:59:59Z', '2027-01-13T23:00:00Z', '2027-07-13T21:59:59Z', '2027-07-13T22:00:00Z'].map((m) => dateInParis(m))).toEqual(['2027-01-13', '2027-01-14', '2027-07-13', '2027-07-14'])
})
it('has a day of 23 hours in March and one of 25 in October', () => {
  const hours = (from: string, to: string) => (Date.parse(instantOf(to, '00:00')) - Date.parse(instantOf(from, '00:00'))) / 3_600_000
  expect([hours('2027-03-28', '2027-03-29'), hours('2027-10-31', '2027-11-01'), hours('2027-06-01', '2027-06-02')]).toEqual([23, 25, 24])
  expect(['2027-10-31T00:30:00Z', '2027-10-31T01:30:00Z'].map((m) => timeInParis(m))).toEqual(['02:30', '02:30']) // the hour that comes twice
})
