import { useRef } from 'react'
import type { Repository } from '../data/Repository'
import type { Activity } from '../domain/activity'
import { addDays, type IsoDate } from '../domain/dates'
import { doubtAbout } from '../domain/workout/doubt'
import { DAYS_OF_HISTORY } from './movement/useTraining'

/** Asks once about something that looks like a slip. Saving the same thing again is the answer. */
export function useDoubt(repository: Repository, today: IsoDate) {
  const asked = useRef<string | null>(null)
  return async (run: Activity, before: Activity | null): Promise<string | null> => {
    if (run.category !== 'movement' || run.log.distance === undefined) return null
    const [activities, routines] = await Promise.all([repository.listActivities(addDays(today, -DAYS_OF_HISTORY), today), repository.listRoutines()])
    const doubt = doubtAbout(run, before, activities, routines)
    if (doubt === asked.current) return null
    asked.current = doubt
    return doubt
  }
}
