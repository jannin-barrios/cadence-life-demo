import type { Repository } from '../data/Repository'
import { undoActivities } from '../data/takeBack'
import { logMinutes, reopen, trackingOf, type Activity } from '../domain/activity'
import { formatMinutes } from '../domain/dates'
import { offerUndo } from './undo'
import { withActivities, type Plan, type useStored } from './usePlan'

export type Change<Data> = ReturnType<typeof useStored<Data>>['change']
export type Check = (changed: Activity) => Promise<string | null>

const WORDS = { completed: 'Done', not_completed: 'Not done', skipped: 'Skipped' } as const

/**
 * Says how one activity went, from wherever you see it. It is the same record everywhere, so every screen shows it.
 * The screen answers at once. If it could not be saved, it goes back and says why. For a moment, one tap undoes it.
 */
export const checkWith = (repository: Repository, change: Change<Plan>): Check => (changed) => change(async () => {
  // Taking an answer back opens what is stored now: the one on screen may still be on its way there.
  if (changed.status === 'open') {
    const stored = (await repository.listActivities(changed.plannedDate, changed.plannedDate)).find((a) => a.id === changed.id)
    if (stored && stored.status !== 'open') await repository.save({ activities: [reopen(stored)] })
    return
  }
  await repository.save({ activities: [changed] })
  const { status, plannedMinutes: minutes, title } = changed
  if (status !== 'completed' && status !== 'not_completed' && status !== 'skipped') return
  const canTime = status === 'completed' && minutes !== null && changed.actualMinutes === null && trackingOf(changed) === 'simple'
  offerUndo(`${WORDS[status]}: ${title}`, undoActivities(repository, [changed]), canTime ? { label: `Took ${formatMinutes(minutes)}`, run: () => change(async () => {
    const stored = (await repository.listActivities(changed.plannedDate, changed.plannedDate)).find((a) => a.id === changed.id && a.status === 'completed')
    if (stored) await repository.save({ activities: [logMinutes(stored, minutes)] })
  }) } : undefined)
}, undefined, withActivities([changed]))
