import type { Activity, Category } from './activity'
import type { IsoDate } from './dates'
import { exerciseOf } from './exercise'
import type { Goal } from './goal'
import { isPersonalPlan, stateOf, type Routine, type Series } from './routine'

/**
 * What this week asks from each routine, worked out from the days it really has. Nothing is stored, so it follows every
 * vacation, pause and moved session. A routine that a weekly goal already counts is left to that goal.
 */
export type RoutineWeek = {
  id: string
  title: string
  category: Category
  series: Series | null // null = a class that happens once
  sessions: Activity[]
  counts: 'sessions' | 'time'
  done: number // sessions or minutes that really happened
  target: number
  isOptional: boolean // nice to do, never missed
  untimed: number // done, without its minutes. Only when it counts time
}
export type RoutinesWeek = { rows: RoutineWeek[]; resting: Series[] }

/** Learning and work are measured in time. For the rest, being there is what counts. */
const countsInTime = (a: Pick<Activity, 'category' | 'tracking'>) => (a.category === 'learning' || a.category === 'work') && a.tracking !== 'class'
/** It counts in the week it happened. */
const dayOf = (a: Activity) => (a.status === 'completed' ? a.completedOn ?? a.plannedDate : a.plannedDate)

export function routinesWeek(all: Series[], activities: Activity[], goals: Goal[], routines: Routine[], week: IsoDate[], today: IsoDate): RoutinesWeek {
  const isCounted = (a: Activity) => goals.some((g) => a.goalId === g.id || (g.sessions !== null && g.sessions.exercises.some((e) => e === exerciseOf(a, routines))))
  const ofWeek = [...new Map(activities.map((a) => [a.id, a])).values()].filter((a) => week.includes(dayOf(a)) && a.status !== 'rescheduled' && !a.excused)
  const row = (id: string, series: Series | null, sessions: Activity[], isOptional: boolean): RoutineWeek => {
    const { title, category } = series?.current ?? sessions[0]!
    const asked = isOptional ? sessions : sessions.filter((a) => !a.optional || a.status === 'completed')
    const done = sessions.filter((a) => a.status === 'completed')
    const sum = (list: (number | null)[]) => list.reduce<number>((n, m) => n + (m ?? 0), 0)
    const inTime = sessions.every((a) => countsInTime(a) && a.plannedMinutes !== null)
    return {
      id, title, category, series, sessions, isOptional, counts: inTime ? 'time' : 'sessions',
      done: inTime ? sum(done.map((a) => a.actualMinutes)) : done.length, target: inTime ? sum(asked.map((a) => a.plannedMinutes)) : asked.length,
      untimed: inTime ? done.filter((a) => a.actualMinutes === null).length : 0,
    }
  }
  const rows: RoutineWeek[] = []
  const resting: Series[] = []
  for (const series of all) {
    const { current } = series
    if (isPersonalPlan(current) || !['active', 'paused'].includes(stateOf(series, today)) || goals.some((g) => g.id === current.goalId)) continue
    const sessions = ofWeek.filter((a) => series.parts.some((r) => r.id === a.routineId))
    if (sessions.length === 0) resting.push(series)
    else if (!sessions.every(isCounted)) rows.push(row(series.id, series, sessions, current.priority === 'low' || sessions.every((a) => a.optional)))
  }
  // A class that you booked for one day is part of the week too. One you have not decided is not.
  for (const a of ofWeek) if (a.routineId === null && a.movedFromId === null && a.origin === 'planned' && a.tracking === 'class' && a.commitment !== 'flexible' && !isCounted(a)) rows.push(row(a.id, null, [a], false))
  const first = (r: RoutineWeek) => r.sessions.map((a) => `${dayOf(a)} ${a.plannedStart ?? '99'}`).sort()[0]!
  return { rows: rows.sort((a, b) => Number(a.isOptional) - Number(b.isOptional) || first(a).localeCompare(first(b))), resting }
}
