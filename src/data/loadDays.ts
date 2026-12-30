import type { Activity } from '../domain/activity'
import { weekOf, type IsoDate } from '../domain/dates'
import { readDays, type Days } from '../domain/days'
import type { Routine } from '../domain/routine'
import type { Repository } from './Repository'

export type StoredDays = { stored: Activity[]; routines: Routine[]; days: Days }

/** What is stored between two days, with the kind of each day. */
export async function loadDays(repository: Repository, from: IsoDate, to: IsoDate): Promise<StoredDays> {
  const [stored, routines, marks, settings] = await Promise.all([repository.listActivities(from, to), repository.listRoutines(), repository.listMarks(from, weekOf(to)[6]!), repository.daySettings()])
  return { stored, routines, days: readDays(marks, settings, routines) }
}
