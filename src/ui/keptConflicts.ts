import type { Activity } from '../domain/activity'
import type { IsoDate } from '../domain/dates'
import type { Block } from '../domain/days'

/**
 * "Keep it" for two things at the same time. This browser remembers the answer, so it does not ask again.
 * If either of them gets other hours the key changes, and it asks once more. It holds no names, only an id and hours.
 */
const KEY = 'cadence:kept-conflicts'
let memory: string[] = [] // when the browser does not allow storage, it lasts until you close

export const keyOfConflict = (a: Activity, { from, to }: Block) => `${a.plannedDate} ${a.id} ${a.plannedStart} ${from}-${to}`

export function keptConflicts(today: IsoDate): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (Array.isArray(saved)) memory = saved.filter((key) => typeof key === 'string')
  } catch { /* it stays in memory */ }
  return memory.filter((key) => key.slice(0, 10) >= today)
}

export function keepConflict(activity: Activity, block: Block, today: IsoDate): string[] {
  memory = [...keptConflicts(today), keyOfConflict(activity, block)]
  try { localStorage.setItem(KEY, JSON.stringify(memory)) } catch { /* it stays in memory */ }
  return memory
}
