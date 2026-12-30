import type { Activity } from './activity'
import type { AnnualGoal } from './annualGoal'
import type { DayMark, DayMarks } from './days'
import type { Goal } from './goal'
import type { Transaction } from './money'
import type { Book } from './reading'
import { OLDER_MILESTONE } from './milestone'
import { MODES, type Routine } from './routine'
import type { ScheduledPayment } from './scheduled'

/** What newer fields mean for a record that was written before they existed. Used for this browser's storage and for old backup files. */
export const OLDER_ACTIVITY = { routineId: null, routineDate: null, goalId: null, plannedLatest: null, completedOn: null, partial: false, tracking: 'simple', log: {}, commitment: 'flexible', optional: false, excused: false, annualGoalIds: [] as string[], exercise: null, workout: null, byWeek: false } satisfies Partial<Activity>
export const OLDER_BOOK: Pick<Book, 'halfOn' | 'review'> = { halfOn: null, review: '' }
export const OLDER_ROUTINE: Omit<Routine, 'id' | 'title' | 'category' | 'note' | 'weekdays' | 'start' | 'minutes' | 'startsOn' | 'endsOn' | 'modes'> = {
  everyWeeks: 1, annualGoalIds: [], everyDays: null, latest: null, goalId: null, priority: 'normal', remindMinutes: null, tracking: 'simple', proposed: false, pauses: [], archivedOn: null, seriesId: null, commitment: 'flexible', variants: {}, placeId: null, monthWeek: null, exercise: null, workout: null, byWeek: false, steps: [],
}
export const OLDER_ANNUAL_GOAL: Pick<AnnualGoal, 'milestones' | 'achievedOn' | 'images' | 'position' | 'countsWater'> = { countsWater: false, milestones: [], achievedOn: null, images: [], position: 0 }
/** Milestones used to be only a name and a day. Those stay yours to mark. */
export const withMilestones = <G extends Pick<AnnualGoal, 'milestones'>>(goal: G): G => ({ ...goal, milestones: goal.milestones.map((m) => ({ ...OLDER_MILESTONE, ...m })) })
export const OLDER_GOAL: Pick<Goal, 'modes' | 'sessions' | 'annualGoalIds'> = { modes: [...MODES], sessions: null, annualGoalIds: [] }
export const OLDER_TRANSACTION = { scheduledId: null, scheduledFor: null, account: 'main', tripId: null, note: '', forMonth: null, pocketId: null, parts: [] } satisfies Partial<Transaction>
export const OLDER_SCHEDULED = { kind: 'expense', fundsNextMonth: false, postponed: {} } satisfies Partial<ScheduledPayment>
/** A day used to have only its mode. Its numbers stay as they were counted then. */
export const readMarks = (saved: Record<string, DayMark | DayMark['mode']>): DayMarks =>
  Object.fromEntries(Object.entries(saved).map(([date, mark]) => [date, typeof mark === 'string' ? { mode: mark, countsAs: null, relaxed: false } : mark]))
