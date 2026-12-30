import { useCallback } from 'react'
import type { Repository } from '../../data/Repository'
import type { Activity } from '../../domain/activity'
import { addDays, type IsoDate } from '../../domain/dates'
import type { Routine } from '../../domain/routine'
import { withWorkouts } from '../../domain/workout/progress'
import { useStored } from '../usePlan'

/** Every session of movement of the last two years. A workout is worked out from these, and nothing about it is stored anywhere else. */
export type Training = { activities: Activity[]; routines: Routine[] }
export const DAYS_OF_HISTORY = 730
const NOTHING: Training = { activities: [], routines: [] }

/** null = this activity has no workout, so there is nothing to load. */
export function useTraining(repository: Repository | null, today: IsoDate) {
  return useStored(useCallback(async (): Promise<Training> => {
    if (repository === null) return NOTHING
    const [all, routines] = await Promise.all([repository.listActivities(addDays(today, -DAYS_OF_HISTORY), addDays(today, 14)), repository.listRoutines()])
    return { activities: withWorkouts(all.filter((a) => a.category === 'movement'), routines), routines }
  }, [repository, today]))
}
