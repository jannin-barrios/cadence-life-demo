import { lastDayOf, sortForTimeline, type Activity } from './activity'
import { addDays, weekOf, type IsoDate } from './dates'

export type Consistency = {
  /** The sessions that were meant to happen, oldest first. Today counts once you record it. */
  sessions: Activity[]
  done: number // includes the ones done in part
  partial: number
  skipped: number // includes the excused ones
  /** Everything except what you chose to skip. A missing record is not called a failure anywhere. */
  expected: number
}

const inOrder = (activities: Activity[]) =>
  sortForTimeline(activities).sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))

/** How one routine went between two days. `ids` are the parts of its series. A moved session counts on its new day only. */
export function consistencyOf(ids: string[], activities: Activity[], from: IsoDate, today: IsoDate, to = today): Consistency {
  const sessions = inOrder(activities.filter((a) =>
    a.routineId !== null && ids.includes(a.routineId) && a.status !== 'rescheduled' && a.plannedDate >= from && a.plannedDate <= to &&
    !(a.optional && a.status === 'open') && // a day off: without a record, it was simply not needed
    (lastDayOf(a) < today || (a.plannedDate <= today && a.status !== 'open'))))
  const count = (status: Activity['status']) => sessions.filter((a) => a.status === status).length
  const skipped = count('skipped')
  return { sessions, done: count('completed'), partial: sessions.filter((a) => a.partial).length, skipped, expected: sessions.length - skipped }
}

/**
 * "On track" is about following the plan: 3 of every 4 sessions, with at least 3 to judge by.
 * It says nothing about how close a goal is, and there is no opposite label.
 */
export const isOnTrack = ({ done, expected }: Consistency) => expected >= 3 && done / expected >= 0.75

export function nextSession(ids: string[], activities: Activity[], today: IsoDate): Activity | null {
  return inOrder(activities.filter((a) => a.routineId !== null && ids.includes(a.routineId) && a.status === 'open' && lastDayOf(a) >= today))[0] ?? null
}

/** The plan next to what happened, for a week or a month. They are different numbers and they are never added together. */
export type Tally = {
  planned: number // every session of the period, except the ones that moved to another day
  done: number // in full
  partial: number
  skipped: number // your choice, so it is neutral
  excused: number // the kind of day left no room for it
  optional: number // on a day off, and left without a record
  notDone: number
  noRecord: number // its day is over
  toCome: number
  moved: number
  /** Only sessions with both times known, so the comparison is fair. */
  plannedMinutes: number
  actualMinutes: number
  untimed: number // done, without a duration
}

export function tally(activities: Activity[], from: IsoDate, to: IsoDate, today: IsoDate): Tally {
  const inPeriod = activities.filter((a) => a.routineId !== null && a.plannedDate >= from && a.plannedDate <= to)
  const count = (keeps: (a: Activity) => boolean) => inPeriod.filter(keeps).length
  const timed = inPeriod.filter((a) => a.status === 'completed' && a.actualMinutes !== null && a.plannedMinutes !== null)
  return {
    planned: count((a) => a.status !== 'rescheduled'),
    done: count((a) => a.status === 'completed' && !a.partial),
    partial: count((a) => a.status === 'completed' && a.partial),
    skipped: count((a) => a.status === 'skipped' && !a.excused),
    excused: count((a) => a.excused),
    optional: count((a) => a.optional && a.status === 'open' && lastDayOf(a) < today),
    notDone: count((a) => a.status === 'not_completed'),
    noRecord: count((a) => a.status === 'open' && !a.optional && lastDayOf(a) < today),
    toCome: count((a) => a.status === 'open' && lastDayOf(a) >= today),
    moved: count((a) => a.status === 'rescheduled'),
    plannedMinutes: timed.reduce((sum, a) => sum + a.plannedMinutes!, 0),
    actualMinutes: timed.reduce((sum, a) => sum + a.actualMinutes!, 0),
    untimed: count((a) => a.status === 'completed' && a.actualMinutes === null),
  }
}

/** The last weeks, oldest first. The current week is the last one, and it is not over. */
export function weeklyTrend(ids: string[], activities: Activity[], today: IsoDate, weeks: number) {
  const monday = weekOf(today)[0]!
  return Array.from({ length: weeks }, (_, i) => addDays(monday, -7 * (weeks - 1 - i)))
    .map((week) => ({ week, ...consistencyOf(ids, activities, week, today, addDays(week, 6)) }))
}
