import { useCallback } from 'react'
import { loadDays } from '../../data/loadDays'
import type { Repository } from '../../data/Repository'
import type { Activity } from '../../domain/activity'
import { addDays, dateInParis, timeInParis, type IsoDate } from '../../domain/dates'
import { fullPlan, type Days } from '../../domain/days'
import { ENOUGH_SESSIONS, forecasts, habitOf, HABIT_DAYS, supplyOf, type Forecast, type Reading } from '../../domain/reading'
import type { Routine } from '../../domain/routine'
import { estimatesOf, readingDates, type Estimate, type ReadingDate } from '../../domain/readingPlan'
import { useStored } from '../usePlan'

/** As far as a forecast looks. Later than this it only says "later". */
export const HORIZON = 182

/** Your library, and the days around it. The days are only read: a forecast never writes in your calendar. */
export type Shelf = { reading: Reading; days: Days; activities: Activity[]; routines: Routine[]; supply: Map<IsoDate, number>; habit: number | null; forecast: Map<string, Forecast>; estimates: Map<string, Estimate> }

async function loadShelf(repository: Repository, today: IsoDate): Promise<Shelf> {
  const [from, to] = [addDays(today, -HABIT_DAYS), addDays(today, HORIZON)]
  const [reading, { stored, routines, days }] = await Promise.all([repository.reading(), loadDays(repository, from, to)])
  const { activities } = fullPlan(routines, days, stored, from, to, { today: dateInParis(), now: timeInParis() })
  const supply = supplyOf(from, to, days, activities, reading.settings)
  const habit = habitOf(reading.sessions, supply, today)
  const forecast = forecasts(reading, supply, habit ?? 1, today)
  const estimates = new Map(estimatesOf(reading, forecast, habit !== null, today).map((e) => [e.book.id, e]))
  return { reading, days, activities, routines, supply, habit, forecast, estimates }
}

export const useReading = (repository: Repository, today: IsoDate) => useStored(useCallback(() => loadShelf(repository, today), [repository, today]))

/** Halfway and the end of each planned book, for the calendar. It is read from your shelf each time, so it cannot disagree with it. */
export const useReadingDates = (repository: Repository, today: IsoDate): ReadingDate[] | null => useStored(useCallback(async () => {
  const library = await repository.reading()
  if (!library.books.some((b) => b.targetOn !== null)) return []
  // Without a few timed sessions there is no forecast, so half a year of days is not worth loading.
  const isNew = library.sessions.filter((s) => s.minutes !== null).length < ENOUGH_SESSIONS
  return readingDates(library, isNew ? estimatesOf(library, new Map(), false, today) : [...(await loadShelf(repository, today)).estimates.values()])
}, [repository, today])).data
