import type { Activity } from '../domain/activity'
import { uncountForRoutine, type ReadingSession } from '../domain/reading'
import type { Repository } from './Repository'

/** What the sessions of a routine become when the reading that was counted for them is deleted. Only the ones that change, to be saved together with it. */
export async function uncountReading(repository: Repository, sessions: ReadingSession[], gone: ReadingSession[]): Promise<Activity[]> {
  const linked = gone.filter((s) => s.activityId !== null)
  if (linked.length === 0) return []
  const days = linked.map((s) => s.date).sort()
  const [ids, lost] = [new Set(linked.map((s) => s.activityId)), new Set(gone.map((s) => s.id))]
  return (await repository.listActivities(days[0]!, days.at(-1)!)).filter((a) => ids.has(a.id)).flatMap((activity) => {
    const before = sessions.filter((s) => s.activityId === activity.id)
    const next = uncountForRoutine(activity, before.filter((s) => !lost.has(s.id)), before)
    return next === activity ? [] : [next]
  })
}
