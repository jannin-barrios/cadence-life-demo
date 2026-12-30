import { isForWeek, isSuggested, type Activity } from '../../domain/activity'
import { isOnTrack, type Consistency } from '../../domain/consistency'
import { addDays, formatDate, formatMinutes, weekOf, type IsoDate } from '../../domain/dates'
import type { Mode, Routine } from '../../domain/routine'
import { timeOf } from '../words'

export const WEEKS_SHOWN = 4
/** The first day of the weeks that "recent" looks at. */
export const recentFrom = (today: IsoDate) => addDays(today, 1 - 7 * WEEKS_SHOWN)

const aWeek = weekOf('2027-01-04') // any week: only its day names are used
export const weekdayName = (weekday: number) => formatDate(aWeek[weekday - 1]!, { weekday: 'short' })
export const shortDate = (date: IsoDate) => formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' })

export const TURNS = ['First', 'Second', 'Third', 'Fourth', 'Last']

export function describeDays({ weekdays, everyWeeks, everyDays, monthWeek, byWeek }: Routine): string {
  if (byWeek) return everyWeeks === 1 ? 'Once a week, on any day' : `Once every ${everyWeeks} weeks, on any day`
  if (monthWeek !== null) return `${TURNS[monthWeek - 1]} ${weekdays.map(weekdayName).join(' and ')} of the month`
  if (everyDays !== null) return `Every ${everyDays} days`
  const days = weekdays.length === 7 ? 'Every day' : weekdays.join() === '1,2,3,4,5' ? 'Monday to Friday' : weekdays.map(weekdayName).join(', ')
  return `${days}${everyWeeks > 1 ? `, every ${everyWeeks} weeks` : ''}`
}
/** "07:15", "between 19:00 and 21:30" or "any time". */
export const describeTime = ({ start, latest }: Routine) => (latest === null ? timeOf({ plannedStart: start }) : `between ${start} and ${latest}`)
export const describeSchedule = (routine: Routine) => describeDays(routine) + (routine.start === null ? '' : routine.latest === null ? ` at ${routine.start}` : ` ${describeTime(routine)}`)

/** How well the plan is followed. It is not progress towards a goal, so the two are never mixed. */
export function describeRecent({ sessions, done, partial, expected, skipped }: Consistency): string {
  if (sessions.length === 0) return 'No sessions yet.'
  if (expected === 0) return `All skipped in the last ${WEEKS_SHOWN} weeks`
  return `${done} of ${expected} done in the last ${WEEKS_SHOWN} weeks${partial > 0 ? `, ${partial} in part` : ''}${skipped > 0 ? `, ${skipped} skipped` : ''}`
}
export const onTrackText = (recent: Consistency) => (isOnTrack(recent) ? 'On track' : null)

export function describeNext(session: Activity, today: IsoDate): string {
  const { plannedDate, plannedStart } = session
  if (isForWeek(session)) return plannedDate <= today ? 'Any day this week' : `The week of ${formatDate(plannedDate, { day: 'numeric', month: 'long' })}`
  const day = plannedDate === today ? 'Today' : plannedDate === addDays(today, 1) ? 'Tomorrow' : formatDate(plannedDate, { weekday: 'long', day: 'numeric', month: 'short' })
  return plannedStart === null ? day : `${day} at ${plannedStart}${isSuggested(session) ? ', suggested' : ''}`
}

/** "20 min on vacation days" */
export function describeVariant({ variants }: Routine, mode: Mode): string {
  const { title, start, minutes } = variants[mode] ?? {}
  return `${[title, start && `at ${start}`, minutes != null && formatMinutes(minutes)].filter(Boolean).join(' ')} on ${mode} days`
}
