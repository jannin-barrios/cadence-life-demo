import { addDays, dateInParis, weekOf, type IsoDate, type IsoTime } from './dates'
import type { Movement } from './exercise'
import type { Stamped } from './stamp'
import { fresh, type Workout } from './workout/workout'
import { cleanLog, type ActivityLog, type Tracking } from './tracking'

export const CATEGORIES = ['movement', 'learning', 'work', 'food', 'money', 'personal'] as const
export type Category = (typeof CATEGORIES)[number]

/** `open` means nothing has been recorded yet. It is a neutral state, not a failure. */
export type Status = 'open' | 'completed' | 'not_completed' | 'skipped' | 'rescheduled'

/** How firm it is. Cadence never moves or hides something firm without asking. 'class' gives a school day its hours. */
export const COMMITMENTS = ['flexible', 'confirmed', 'paid', 'class'] as const
export type Commitment = (typeof COMMITMENTS)[number]

export type Activity = Stamped & {
  id: string
  title: string
  category: Category
  exercise: Movement | null // only for movement. null = not said
  note: string

  // The plan
  origin: 'planned' | 'extra' // extra = it happened without being planned
  plannedDate: IsoDate
  plannedStart: IsoTime | null // null = any time that day, or that week
  byWeek: boolean // a task of a week: any day of it is fine. Without a time, plannedDate is the Monday of its week. You may still give it a day and a time
  plannedLatest: IsoTime | null // set when any moment between plannedStart and this one is fine
  plannedMinutes: number | null
  commitment: Commitment
  optional: boolean // from a routine on a day off: nice to do, and never missed. Worked out from the kind of day, never stored

  // What actually happened
  status: Status
  actualMinutes: number | null // null = not logged. We never guess it from the plan.
  completedAt: string | null // the moment you wrote it down
  completedOn: IsoDate | null // the day it happened, which may be earlier. null = not recorded by older versions
  partial: boolean // done, but only part of it. You decide: it is not worked out from the minutes.
  tracking: Tracking // what else is worth writing down
  log: ActivityLog
  workout: Workout | null // what this session asks for, once you changed, ticked or finished it. null = worked out from its routine
  excused: boolean // skipped because of the kind of day it was, and not by a choice about this activity

  // Rescheduling keeps the original and creates a copy on the new day
  movedToDate: IsoDate | null
  movedFromId: string | null

  // Set when it comes from a routine. routineDate is the day the routine meant,
  // and it stays the same even if you change plannedDate.
  routineId: string | null
  routineDate: IsoDate | null

  // Set when its time counts towards a weekly goal.
  goalId: string | null

  /** Goals of the year it keeps counting for, after its routine stopped helping them or was deleted. While they are linked, the routine says it. */
  annualGoalIds: string[]
}

export type ActivityInput = Pick<
  Activity,
  'title' | 'category' | 'note' | 'plannedDate' | 'plannedStart' | 'plannedMinutes' | 'goalId'
> & { commitment?: Commitment; exercise?: Movement | null; byWeek?: boolean }

const nothingRecorded = { status: 'open', actualMinutes: null, completedAt: null, completedOn: null, partial: false, movedToDate: null, log: {}, excused: false } as const
const HAS_DISTANCE: (Movement | null)[] = ['running', 'swimming', 'cycling', 'skiing']
export const hasDistance = (kind: Movement | null) => HAS_DISTANCE.includes(kind)
/** What to ask about it afterwards. Without a routine to say it: work is asked what you finished and a run how far it was, because that is what a goal can count. */
export function trackingOf(a: Pick<Activity, 'tracking' | 'category' | 'routineId' | 'exercise'>): Tracking {
  if (a.tracking !== 'simple' || a.routineId !== null) return a.tracking
  return a.category === 'work' ? 'work' : a.category === 'movement' && hasDistance(a.exercise) ? 'run' : 'simple'
}
/** You wrote down more than that it was done, so opening it again would erase something. */
export const hasFacts = (a: Pick<Activity, 'partial' | 'actualMinutes' | 'log'>) => a.partial || a.actualMinutes !== null || Object.keys(a.log).length > 0

const justATime = { plannedLatest: null, optional: false, tracking: 'simple', workout: null } as const
const noLinks = { movedFromId: null, routineId: null, routineDate: null } as const
const noGoals = { annualGoalIds: [] as string[] }

/** A task of a week that has no day of its own yet. It is on the list of its week, and never among the hours. */
export const isForWeek = (a: Pick<Activity, 'byWeek' | 'plannedStart'>) => a.byWeek && a.plannedStart === null
/** The last day on which it is on time. */
export const lastDayOf = (a: Pick<Activity, 'byWeek' | 'plannedStart' | 'plannedDate'>): IsoDate => (isForWeek(a) ? addDays(a.plannedDate, 6) : a.plannedDate)
const mondayOf = (date: IsoDate) => weekOf(date)[0]!

function clean(input: ActivityInput): ActivityInput & { commitment: Commitment; exercise: Movement | null; byWeek: boolean } {
  const title = input.title.trim()
  if (title === '') throw new Error('Give the activity a name.')
  if (input.plannedMinutes !== null) assertMinutes(input.plannedMinutes)
  const commitment = input.commitment ?? 'flexible'
  if (commitment === 'class' && (input.plannedStart === null || input.plannedMinutes === null)) throw new Error('A class needs its start and how long it lasts.')
  const byWeek = input.byWeek ?? false
  if (byWeek && commitment === 'class') throw new Error('A class has its own day.')
  return { ...input, byWeek, plannedDate: byWeek && input.plannedStart === null ? mondayOf(input.plannedDate) : input.plannedDate, title, note: input.note.trim(), commitment, exercise: input.category === 'movement' ? input.exercise ?? null : null }
}

export function assertMinutes(minutes: number) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
    throw new Error('Duration must be between 1 and 1440 minutes.')
  }
}

/** Something you intend to do. */
export function planActivity(input: ActivityInput): Activity {
  return { ...clean(input), id: crypto.randomUUID(), origin: 'planned', ...justATime, ...noLinks, ...noGoals, ...nothingRecorded }
}

/** Something that already happened without being planned. Its duration is a fact, not a plan. */
export function logExtra(input: ActivityInput, now: string): Activity {
  const { plannedMinutes: minutes, ...rest } = clean({ ...input, byWeek: false })
  return {
    ...rest,
    id: crypto.randomUUID(),
    origin: 'extra',
    ...justATime,
    ...noLinks,
    ...noGoals,
    ...nothingRecorded,
    completedOn: input.plannedDate,
    plannedMinutes: null,
    status: 'completed',
    actualMinutes: minutes,
    completedAt: now,
  }
}

export function editActivity(activity: Activity, input: ActivityInput): Activity {
  // Something unplanned has one day only: the one on which it happened.
  if (activity.origin === 'extra' && activity.status === 'completed' && input.plannedDate !== activity.plannedDate) activity = { ...activity, completedOn: input.plannedDate }
  // A new time replaces a flexible one.
  return { ...activity, ...clean({ ...input, commitment: input.commitment ?? activity.commitment, byWeek: input.byWeek ?? activity.byWeek, exercise: input.exercise === undefined ? activity.exercise : input.exercise }), plannedLatest: input.plannedStart === activity.plannedStart ? activity.plannedLatest : null }
}

/**
 * A time that Cadence found inside the window of a flexible routine. It is only an idea: it may move until you accept it.
 * What tells it apart is that the end of the window is still there. An accepted time has none.
 */
export const isSuggested = (a: Activity) => a.status === 'open' && a.plannedStart !== null && a.plannedLatest !== null
/** From now on it is a time like any other, and nothing moves it without asking. */
export const acceptTime = (a: Activity): Activity => ({ ...a, plannedLatest: null })
/** Still planned for that day, at any time, and Cadence suggests no other one. */
export const dismissTime = (a: Activity): Activity => ({ ...a, plannedStart: null, plannedLatest: null })

/** One tap. A past day that you tick later happened on its own day, not on the day you remembered to write it down. */
export function complete(activity: Activity, now: string): Activity {
  const today = dateInParis(now)
  return { ...activity, ...nothingRecorded, status: 'completed', completedAt: now, completedOn: lastDayOf(activity) < today ? lastDayOf(activity) : today }
}

const QUICKEST = 2 // minutes for each km, quicker than any record
function assertPace({ exercise }: Pick<Activity, 'exercise'>, km: number | undefined, minutes: number | null) {
  if (exercise === 'running' && km !== undefined && minutes !== null && minutes / km < QUICKEST) throw new Error('Check the distance and the minutes: together they give a pace that is not possible.')
}

export type Facts = { minutes: number | null; partial: boolean; completedOn: IsoDate; log: ActivityLog }

/** Everything you want to say about how it went. Works for something you just did and for something you forgot to log. */
export function recordFacts(activity: Activity, { minutes, partial, completedOn, log }: Facts, now: string): Activity {
  if (activity.status === 'rescheduled') throw new Error('This activity was moved. Change the copy instead.')
  if (completedOn > dateInParis(now)) throw new Error('That day has not come yet.')
  if (minutes !== null) assertMinutes(minutes)
  assertPace(activity, log.distance, minutes)
  return { ...activity, ...nothingRecorded, ...(activity.origin === 'extra' ? { plannedDate: completedOn } : {}), status: 'completed', completedAt: activity.completedAt ?? now, completedOn, partial, actualMinutes: minutes, log: cleanLog(log) }
}

export function markNotCompleted(activity: Activity): Activity {
  return { ...activity, ...nothingRecorded, status: 'not_completed' }
}

export function skip(activity: Activity): Activity {
  return { ...activity, ...nothingRecorded, status: 'skipped' }
}

/** The kind of day left no room for it. It stays in the plan as excused, and never counts as missed. */
export const excuse = (activity: Activity): Activity => ({ ...skip(activity), excused: true })

/** Undo: back to "nothing recorded yet". A moved activity has a copy, so it stays moved. */
export function reopen(activity: Activity): Activity {
  if (activity.status === 'rescheduled') throw new Error('This activity was moved. Change the copy instead.')
  return { ...activity, ...nothingRecorded }
}

export function logMinutes(activity: Activity, minutes: number | null): Activity {
  if (activity.status !== 'completed') throw new Error('Mark the activity as done before logging its duration.')
  if (minutes !== null) assertMinutes(minutes)
  assertPace(activity, activity.log.distance, minutes)
  return { ...activity, actualMinutes: minutes }
}

/**
 * Moves an activity to another day. Returns TWO records that must be saved together:
 * the original, which remembers that it was moved, and the open copy on the new day.
 * That keeps the plan's history honest for the weekly review.
 */
export function reschedule(activity: Activity, toDate: IsoDate, toStart: IsoTime | null, minutes = activity.plannedMinutes): [Activity, Activity] {
  if (activity.status === 'completed') throw new Error('A completed activity cannot be moved.')
  if (activity.status === 'rescheduled') throw new Error('This activity was already moved.')
  if (toDate === activity.plannedDate || (activity.byWeek && mondayOf(toDate) === mondayOf(activity.plannedDate))) throw new Error('Pick another day. To change only the time, edit the activity.')

  if (activity.commitment === 'class' && (toStart === null || minutes === null)) throw new Error('A class needs its start and how long it lasts.')
  const original: Activity = { ...activity, ...nothingRecorded, status: 'rescheduled', movedToDate: toDate }
  const copy: Activity = {
    ...activity,
    ...nothingRecorded,
    id: crypto.randomUUID(),
    plannedDate: toDate,
    plannedStart: toStart,
    plannedLatest: null,
    plannedMinutes: minutes,
    movedFromId: activity.id,
    workout: activity.workout && fresh(activity.workout),
    routineDate: null, // the original keeps the routine's day
  }
  return [original, copy]
}

/** Moves it to another day, to another time of the same day, or makes it shorter. It never touches anything else in the plan. */
export function moveTo(activity: Activity, date: IsoDate, start: IsoTime | null, minutes = activity.plannedMinutes): Activity[] {
  if (minutes !== null) assertMinutes(minutes)
  // A task of a week stays the same task on any day of it. Only another week is a move.
  if (activity.byWeek && start === null) date = mondayOf(date)
  const isSameWeek = activity.byWeek && mondayOf(date) === mondayOf(activity.plannedDate)
  if (date !== activity.plannedDate && !isSameWeek) return reschedule(activity, date, start, minutes)
  if (activity.status === 'completed' || activity.status === 'rescheduled') throw new Error('Only something that is still to do can be moved.')
  if (activity.commitment === 'class' && (start === null || minutes === null)) throw new Error('A class needs its start and how long it lasts.')
  return [{ ...activity, ...nothingRecorded, plannedDate: date, plannedStart: start, plannedLatest: null, plannedMinutes: minutes }]
}

/** Only what is still to do and has a time. The hours of a class are a fact, so they change in its form and never by a slip of the finger. */
export const canRetime = (a: Activity) => a.status === 'open' && a.plannedStart !== null && a.commitment !== 'class'

/** The days in which something without a record can still be decided. Older ones are left in peace: they never pile up. */
const DAYS_TO_DECIDE = 7
export const waitingForYou = (activities: Activity[], today: IsoDate): Activity[] =>
  activities.filter((a) => a.routineId !== null && !a.byWeek && !a.optional && a.status === 'open' && a.plannedDate < today && a.plannedDate >= addDays(today, -DAYS_TO_DECIDE))
    .sort((a, b) => b.plannedDate.localeCompare(a.plannedDate))

/** Timed activities first, in order. Activities for any time of day come last. */
export function sortForTimeline(activities: Activity[]): Activity[] {
  return [...activities].sort(
    (a, b) =>
      (a.plannedStart ?? '99:99').localeCompare(b.plannedStart ?? '99:99') || a.title.localeCompare(b.title),
  )
}

export const PARTS_OF_DAY = ['Morning', 'Afternoon', 'Evening', 'Any time'] as const

export function partOfDay({ plannedStart }: Activity): (typeof PARTS_OF_DAY)[number] {
  if (plannedStart === null) return 'Any time'
  if (plannedStart < '12:00') return 'Morning'
  return plannedStart < '18:00' ? 'Afternoon' : 'Evening'
}

/**
 * Today's activity to look at first: the one happening now, or the next one to start.
 * Give it one day's activities. Whatever is already over stays in the list, without being chased.
 */
export function upNext(activities: Activity[], now: IsoTime): Activity | null {
  const minuteOf = (time: IsoTime) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
  return sortForTimeline(activities).find((a) =>
    a.status === 'open' && a.plannedStart !== null && !isSuggested(a) && // a suggestion is not yet something to be on time for
    (a.plannedStart >= now || minuteOf(a.plannedStart) + (a.plannedMinutes ?? 0) > minuteOf(now)),
  ) ?? null
}

export type DaySummary = {
  planned: number
  plannedDone: number
  extras: number
  plannedMinutes: number
  loggedMinutes: number
  doneWithoutDuration: number
}

/**
 * What a day really asked for. Everything that shows "done of planned" for a day uses this one rule:
 *  - something moved counts on its new day only, so moving is never punished twice;
 *  - something the kind of day left no room for was not asked for;
 *  - something optional counts once you did it, and never before.
 */
export const isExpected = (a: Activity) => a.origin === 'planned' && a.status !== 'rescheduled' && !a.excused && (!a.optional || a.status === 'completed')

export function summariseDay(activities: Activity[]): DaySummary {
  const planned = activities.filter(isExpected)
  const done = activities.filter((a) => a.status === 'completed')
  return {
    planned: planned.length,
    plannedDone: planned.filter((a) => a.status === 'completed').length,
    extras: activities.filter((a) => a.origin === 'extra' && a.goalId === null).length,
    plannedMinutes: sum(planned.map((a) => a.plannedMinutes)),
    loggedMinutes: sum(done.map((a) => a.actualMinutes)),
    doneWithoutDuration: done.filter((a) => a.actualMinutes === null).length,
  }
}

const sum = (values: (number | null)[]) => values.reduce<number>((total, v) => total + (v ?? 0), 0)
