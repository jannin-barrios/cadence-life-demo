import { weekOf, type IsoDate } from './dates'
import type { Stamped } from './stamp'

/**
 * The water of one day in Paris. There is at most one of these for a day, and it is all that Cadence keeps about water:
 * it is not an activity, a routine or a milestone, so it has no place in the calendar and reminds you of nothing.
 */
export type WaterDay = Stamped & { id: string; date: IsoDate; ml: number; targetMl: number }

export const FIRST_TARGET = 2000 // a round number to start from. You change it
export const MOST_WATER = 15_000
export const TARGETS = [250, 10_000] as const
/** One tap each: a glass and a bottle. */
export const QUICK_ADDS = [250, 500] as const

export const waterOn = (days: WaterDay[], date: IsoDate): WaterDay | null => days.find((d) => d.date === date) ?? null
/** The target of a day: its own, or the last one you chose before it. A day that is over keeps the one it had. */
export function targetOn(days: WaterDay[], date: IsoDate): number {
  const before = days.filter((d) => d.date <= date).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
  return before?.targetMl ?? FIRST_TARGET
}

/** How much, and of how much. */
export type Level = { date: IsoDate; ml: number; targetMl: number; isReached: boolean }
export function levelOn(days: WaterDay[], date: IsoDate): Level {
  const [ml, targetMl] = [waterOn(days, date)?.ml ?? 0, targetOn(days, date)]
  return { date, ml, targetMl, isReached: ml >= targetMl }
}
/** Whether you were writing down water by that day. The days before it ask for nothing. */
export const isFollowed = (days: WaterDay[], date: IsoDate): boolean => days.some((d) => d.date <= date)

/** Writes what a day has, in place of what it had. */
export function setWater(days: WaterDay[], date: IsoDate, ml: number, targetMl: number, today: IsoDate): WaterDay {
  if (date > today) throw new Error('That day has not come yet.')
  if (!Number.isInteger(ml) || ml < 0 || ml > MOST_WATER) throw new Error(`Write an amount from 0 to ${MOST_WATER} ml.`)
  if (!Number.isInteger(targetMl) || targetMl < TARGETS[0] || targetMl > TARGETS[1]) throw new Error(`Write a target from ${TARGETS[0]} to ${TARGETS[1]} ml.`)
  const before = waterOn(days, date)
  return { ...before, id: before?.id ?? crypto.randomUUID(), date, ml, targetMl }
}
/** One more glass, or one less when it was a slip. A day never has less than nothing. */
export const addWater = (days: WaterDay[], date: IsoDate, ml: number, today: IsoDate): WaterDay =>
  setWater(days, date, Math.min(MOST_WATER, Math.max(0, levelOn(days, date).ml + ml)), targetOn(days, date), today)

/** The days that reached their target, in the year of a goal and in this week. It counts only what you wrote down. */
export function daysReached(days: WaterDay[], year: number, today: IsoDate): { year: number; week: number } {
  const reached = days.filter((d) => d.ml >= d.targetMl && d.date <= today && d.date.startsWith(`${year}-`))
  const week = weekOf(today)
  return { year: reached.length, week: reached.filter((d) => week.includes(d.date)).length }
}

/** "1.25 L" */
export const litres = (ml: number): string => `${new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 }).format(ml / 1000)} L`
