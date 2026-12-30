import type { IsoDate } from './dates'
import { savedAfter, type Stamped } from './stamp'

/** What you can look at and settle for a day without any other record to show for it. */
export const CHECKED = ['spending', 'breakfast', 'lunch', 'dinner'] as const
export type Checked = (typeof CHECKED)[number]
export type MainMeal = Exclude<Checked, 'spending'>

/**
 * Something you said about a day that no other record can say:
 *  - spending: what you wrote down is all of it, also when that is nothing. It is not an expense, and it has no amount.
 *  - a meal: you did not eat it. It is not food, and it has no calories.
 * There is at most one of each for a day. Taking it back removes it, and touches nothing else.
 */
export type DayCheck = Stamped & { id: string; date: IsoDate; what: Checked; checkedAt: string }

/** @param before what you had said about it, when you say it again. There is one of each for a day. */
export function checkDay(date: IsoDate, what: Checked, now: string, today: IsoDate, before: DayCheck | null = null): DayCheck {
  if (date > today) throw new Error('That day has not come yet.')
  return { ...before, id: before?.id ?? crypto.randomUUID(), date, what, checkedAt: now }
}

/** You looked at what was there. An expense that was written or changed after that was not. */
export const isStillAll = (review: DayCheck, expenses: (Stamped & { id: string })[]): boolean => !expenses.some((t) => savedAfter(t, review))

export const checkOf = (checks: DayCheck[], date: IsoDate, what: Checked): DayCheck | null => checks.find((c) => c.date === date && c.what === what) ?? null
