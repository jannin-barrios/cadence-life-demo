import { isSuggested, type Activity, type Commitment } from '../domain/activity'
import { formatDate, type IsoDate, type IsoTime } from '../domain/dates'
import type { Block, DayPart, Unplaced } from '../domain/days'
import type { Routine } from '../domain/routine'
import { toTime } from '../domain/days'
import { minuteOf } from '../domain/timeline'

const shortDay = (date: IsoDate) => formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' })

export function describe(activity: Activity): string {
  switch (activity.status) {
    case 'open': return isSuggested(activity) ? 'Suggested' : 'Planned'
    case 'completed': {
      const what = activity.partial ? 'Done in part' : 'Completed'
      return activity.completedOn !== null && activity.completedOn !== activity.plannedDate ? `${what} on ${shortDay(activity.completedOn)}` : what
    }
    case 'not_completed': return 'Not completed'
    case 'skipped': return activity.excused ? 'Excused' : 'Skipped'
    case 'rescheduled': return `Rescheduled to ${shortDay(activity.movedToDate!)}`
  }
}

/** "07:15" or "Any time". Whether it is only suggested is said by describe(). */
export const timeOf = ({ plannedStart }: Pick<Activity, 'plannedStart'>) => plannedStart ?? 'Any time'

const NO_TIME: Record<Unplaced, string> = {
  time: 'No time set yet. Give the routine a time or a window, and it gets its place in the calendar.',
  minutes: 'Add how long it takes, and Cadence can suggest a time.',
  school: 'No suggested time yet: the school hours of this day are unknown.',
  trip: 'No suggested time yet: the travel hours of this day are not confirmed.',
  away: 'You are away then.',
  guess: 'No free time in its window. This day has no kind yet, so your usual work hours are kept free.',
  full: 'No free time in its window.',
  over: 'Its window is over for today.',
}
export const describeUnplaced = (why: Unplaced | undefined) => (why === undefined ? undefined : NO_TIME[why])

export const COMMITMENT_NAMES: Record<Commitment, string> = { flexible: 'Flexible', confirmed: 'Confirmed', paid: 'Paid', class: 'Class' }

/** Only its first letter changes, so the names inside it keep theirs. */
export const inSentence = (text: string) => text.slice(0, 1).toLowerCase() + text.slice(1)

/** "During work, 08:00 to 16:00" */
export const describeBlock = ({ why, title, from, to }: Block) =>
  why === 'away' ? `You are away: ${title}` : `${why === 'class' || why === 'event' ? `At the same time as ${title}` : `During ${inSentence(title)}`}, ${to === 24 * 60 ? `from ${toTime(from)}` : from === 0 ? `until ${toTime(to)}` : `${toTime(from)} to ${toTime(to)}`}`

/** "Work, 08:00 to 12:00, not confirmed" */
export function describePart({ kind, from, to, isConfirmed }: DayPart): string {
  const name = { work: 'Work', travel: 'Journey', away: 'Away' }[kind]
  const hours = from && to ? `${from} to ${to}` : from ? `from ${from}` : to ? `until ${to}` : isConfirmed ? 'all day' : 'hours not known'
  return `${name}, ${hours}${isConfirmed ? '' : ', not confirmed'}`
}

/** The class for its state. Something done in part looks half filled. */
export const stateOfActivity = (a: Activity) => (a.partial ? `${a.status} partly` : isSuggested(a) ? 'open suggested' : a.status)

/** "Now", "Up next", or "In 20 min" for a routine that you asked to be reminded of. */
export function cueOf(activity: Activity, isNext: boolean, routines: Routine[], now: IsoTime): string | undefined {
  if (activity.status !== 'open' || activity.plannedStart === null || isSuggested(activity)) return undefined
  const left = minuteOf(activity.plannedStart) - minuteOf(now)
  const remind = routines.find((r) => r.id === activity.routineId)?.remindMinutes ?? null
  if (remind !== null && left > 0 && left <= remind) return `In ${left} min`
  return isNext ? (left <= 0 ? 'Now' : 'Up next') : undefined
}
