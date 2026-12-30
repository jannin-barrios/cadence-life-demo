import type { Activity } from './activity'
import { addDays, datesBetween, type IsoDate, type IsoTime } from './dates'
import { isFreeIn, isMealIn, lengthOf, shapeFor, shapeOf, toTime, type Days, type Shape } from './days'
import type { Routine } from './routine'
import { minuteOf } from './timeline'

const DAY = { from: 7 * 60, to: 21 * 60 + 30 }
const BETWEEN = 15 // minutes to get from one thing to the next
const EVENING = 18 * 60 // where to look first for something that has no time of its own
const DAYS_AHEAD = 7
const SHOWN = 4

export type Slot = { date: IsoDate; start: IsoTime }
type Plan = { activities: Activity[]; routines: Routine[]; days: Days }

/** Planned things at the same time on that day. Cadence only tells you: it never moves them. */
export function clashes(activity: Activity, date: IsoDate, start: IsoTime | null, activities: Activity[], minutes = activity.plannedMinutes, between = 0): Activity[] {
  if (start === null) return []
  const from = minuteOf(start), to = from + lengthOf({ plannedMinutes: minutes })
  return activities.filter((a) => a.id !== activity.id && a.status === 'open' && a.plannedDate === date && a.plannedStart !== null &&
    minuteOf(a.plannedStart) < to + between && minuteOf(a.plannedStart) + lengthOf(a) + between > from)
}

/**
 * Free moments for one missed session in the next days, at most four on different days. They are ideas: nothing moves until you choose.
 * They respect what is planned, work, classes with their breaks, travel and meals, the kinds of day of the routine, and rest: never two trainings
 * on one day, nor the same training on the day before or after. A session that would only pile up on the next one is not offered.
 * A school day without classes in the calendar is not offered either: its hours are unknown.
 */
export function freeSlots(activity: Activity, { activities, routines, days }: Plan, today: IsoDate, now: IsoTime, minutes = activity.plannedMinutes, first = today): Slot[] {
  const routine = routines.find((r) => r.id === activity.routineId)
  const isTraining = activity.category === 'movement'
  const others = othersThan(activity, activities)
  const trainsOn = (date: IsoDate, sameOnly: boolean) =>
    others.some((a) => a.category === 'movement' && a.plannedDate === date && (!sameOnly || (activity.routineId !== null && a.routineId === activity.routineId)))
  const length = lengthOf({ plannedMinutes: minutes })
  const usual = activity.plannedStart === null ? null : minuteOf(activity.plannedStart)

  const slots = datesBetween(first, addDays(first, DAYS_AHEAD - 1)).flatMap((date): (Slot & { load: number })[] => {
    const shape = shapeFor(activity, shapeOf(date, days, others))
    if (shape.mode === 'sick') return [] // nothing moves to a day of rest
    if (!shape.isKnown || (shape.mode !== undefined && routine && !routine.modes.includes(shape.mode))) return []
    if (others.some((a) => a.routineId !== null && a.routineId === activity.routineId && a.plannedDate === date)) return []
    if (isTraining && (trainsOn(date, false) || trainsOn(addDays(date, -1), true) || trainsOn(addDays(date, 1), true))) return []
    const isFree = freeOn(activity, date, shape, days, others, length, today, now)
    // Its usual time first, then the closest one to it.
    const times = HALF_HOURS.filter(isFree)
    if (usual !== null && isFree(usual)) times.unshift(usual)
    const near = usual ?? EVENING
    const best = times.sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0]
    return best === undefined ? [] : [{ date, start: toTime(best), load: others.filter((a) => a.plannedDate === date && a.status === 'open').length }]
  })
  // Something important goes as soon as possible. The rest goes where the day is lighter.
  if (routine?.priority !== 'high') slots.sort((a, b) => a.load - b.load || a.date.localeCompare(b.date))
  return slots.slice(0, SHOWN).sort((a, b) => a.date.localeCompare(b.date)).map(({ date, start }) => ({ date, start }))
}

const HALF_HOURS = Array.from({ length: (DAY.to - DAY.from) / 30 }, (_, i) => DAY.from + i * 30)
const othersThan = (activity: Activity, all: Activity[]) => all.filter((a) => a.id !== activity.id && a.status !== 'rescheduled' && a.status !== 'skipped' && a.status !== 'not_completed')

function freeOn(activity: Activity, date: IsoDate, shape: Shape, days: Days, others: Activity[], length: number, today: IsoDate, now: IsoTime) {
  const earliest = date === today ? Math.max(DAY.from, minuteOf(now) + BETWEEN) : DAY.from
  const way = days.placeOf(activity)?.minutes ?? 0
  return (from: number) => {
    const to = from + length
    return from - way >= earliest && to <= DAY.to && isFreeIn(shape, from - way, to + way) && !isMealIn(days, from - way, to + way) && clashes(activity, date, toTime(from), others, length, Math.max(BETWEEN, way)).length === 0
  }
}

/** Other moments of its own day, at least an hour apart. Those inside the window of the routine go first. */
export function timesOn(activity: Activity, { activities, routines, days }: Plan, today: IsoDate, now: IsoTime, minutes = activity.plannedMinutes): Slot[] {
  const date = activity.plannedDate
  const others = othersThan(activity, activities)
  const shape = shapeFor(activity, shapeOf(date, days, others))
  if (date < today || !shape.isKnown) return []
  const routine = routines.find((r) => r.id === activity.routineId)
  const isPreferred = (from: number) => routine?.start != null && routine.latest !== null && from >= minuteOf(routine.start) && from <= minuteOf(routine.latest)
  const free = HALF_HOURS.filter(freeOn(activity, date, shape, days, others, lengthOf({ plannedMinutes: minutes }), today, now))
  const chosen: number[] = []
  for (const from of [...free.filter(isPreferred), ...free.filter((m) => !isPreferred(m))]) if (chosen.length < SHOWN && chosen.every((c) => Math.abs(c - from) >= 60)) chosen.push(from)
  return chosen.sort((a, b) => a - b).map((from) => ({ date, start: toTime(from) }))
}
