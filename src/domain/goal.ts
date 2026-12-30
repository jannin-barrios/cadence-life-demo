import { assertMinutes, type Activity, type Category } from './activity'
import type { IsoDate } from './dates'
import { exerciseOf, isExercise, type Exercise } from './exercise'
import { usualWeekOn, type Days } from './days'
import { assertPeriod } from './period'
import { MODES, type DayKind, type Mode, type Routine } from './routine'
import type { Stamped } from './stamp'

/** The rules of a goal that counts sessions. You set them: nothing is decided by how long a session usually is. */
export type SessionRule = {
  target: number // at least this many each week, whatever kinds of day it has
  exercises: Exercise[] // the kinds that count, from any routine or none. Empty = only what you link to the goal
  shortest: number | null // a session that is known to be shorter does not count
  countsPartial: boolean // one done only in part counts from `shortest` on. Otherwise it never does
}

/**
 * An amount per week without fixed days: of time, such as "Portuguese, 2 h 30 a week", or of sessions, such as "move 3 times".
 * A routine answers "when?". A goal answers "how much?".
 */
export type Goal = Stamped & {
  id: string
  title: string
  category: Category
  weeklyMinutes: number | null // null = it counts sessions
  sessions: SessionRule | null // null = it counts time
  sessionMinutes: number | null // the usual length of one session, used to log it in one tap
  startsOn: IsoDate
  endsOn: IsoDate | null
  modes: Mode[] // the kinds of day it is for. A week with fewer of them asks for less
  annualGoalIds: string[] // goals of the year it helps. Its sessions can count for their milestones. The weekly number itself never marks one
}

export type GoalInput = Omit<Goal, 'id' | 'stamp' | 'sessions' | 'annualGoalIds'> & { sessions?: SessionRule | null; annualGoalIds?: string[] }
/** Goals that count kinds of exercise find their sessions by themselves, so nothing is linked to them. */
export const takesLinks = (goal: Goal) => goal.sessions === null || goal.sessions.exercises.length === 0
export const MOST_SESSIONS = 50

const MINUTES_IN_A_WEEK = 7 * 24 * 60

export const createGoal = (input: GoalInput): Goal => ({ ...cleanGoal(input), id: crypto.randomUUID() })
export const editGoal = (goal: Goal, input: GoalInput): Goal => ({ ...cleanGoal({ ...input, annualGoalIds: input.annualGoalIds ?? goal.annualGoalIds }), id: goal.id, stamp: goal.stamp })

function cleanGoal(input: GoalInput): GoalInput & Pick<Goal, 'sessions' | 'annualGoalIds'> {
  const title = input.title.trim()
  if (title === '') throw new Error('Give the goal a name.')
  const sessions = input.sessions ? { ...input.sessions, exercises: input.category === 'movement' ? input.sessions.exercises : [] } : null
  if (sessions) {
    const { target, shortest, countsPartial } = sessions
    if (input.weeklyMinutes !== null) throw new Error('A goal counts time or sessions, not both.')
    if (!Number.isInteger(target) || target < 1 || target > MOST_SESSIONS) throw new Error('Set how many sessions you want each week.')
    if (shortest !== null) assertMinutes(shortest)
    if (countsPartial && shortest === null) throw new Error('Say from how many minutes a session done in part counts.')
  } else if (input.weeklyMinutes === null || !Number.isInteger(input.weeklyMinutes) || input.weeklyMinutes < 1 || input.weeklyMinutes > MINUTES_IN_A_WEEK) {
    throw new Error('Set how much time you want to spend each week.')
  }
  if (input.sessionMinutes !== null) assertMinutes(input.sessionMinutes)
  assertPeriod(input)
  if (!sessions && input.modes.length === 0) throw new Error('Pick at least one kind of day.')
  return { ...input, title, sessions, annualGoalIds: [...new Set(input.annualGoalIds ?? [])], ...(sessions ? { modes: [...MODES] } : {}) } // every week asks for the same sessions, also on vacation
}

export type GoalProgress = {
  loggedMinutes: number
  sessions: number
  plannedMinutes: number // still open this week
  sessionsWithoutDuration: number
}

/** For a goal that counts time. It counts only what you logged. A session without a duration is shown, but never guessed. */
export function goalProgress(goal: Goal, activities: Activity[], from: IsoDate, to: IsoDate): GoalProgress {
  const dayOf = (a: Activity) => (a.status === 'completed' ? a.completedOn ?? a.plannedDate : a.plannedDate) // it counts in the week it happened
  const linked = [...new Map(activities.map((a) => [a.id, a])).values()].filter((a) => a.goalId === goal.id && dayOf(a) >= from && dayOf(a) <= to)
  const done = linked.filter((a) => a.status === 'completed')
  const total = (minutes: (number | null)[]) => minutes.reduce<number>((sum, m) => sum + (m ?? 0), 0)
  return {
    loggedMinutes: total(done.map((a) => a.actualMinutes)),
    sessions: done.length,
    plannedMinutes: total(linked.filter((a) => a.status === 'open').map((a) => a.plannedMinutes)),
    sessionsWithoutDuration: done.filter((a) => a.actualMinutes === null).length,
  }
}

/** Why a completed session is not counted. */
export type LeftOut = 'partial' | 'untimed part' | 'short' | 'no kind'
export type SessionProgress = { counted: Activity[]; leftOut: { activity: Activity; why: LeftOut }[]; planned: number }

/**
 * The sessions of a week that a goal counts: completed ones, on the day they happened, each activity once whatever else it also counts for.
 * What is left out is said with its reason, so a missing session is never a mystery. Recovery and getting around are not sessions.
 */
export function sessionProgress(goal: Goal & { sessions: SessionRule }, activities: Activity[], routines: Routine[], from: IsoDate, to: IsoDate): SessionProgress {
  const { exercises, shortest, countsPartial } = goal.sessions
  const progress: SessionProgress = { counted: [], leftOut: [], planned: 0 }
  for (const activity of new Map(activities.map((a) => [a.id, a])).values()) {
    const isDone = activity.status === 'completed'
    const date = isDone ? activity.completedOn ?? activity.plannedDate : activity.plannedDate
    if (date < from || date > to || (!isDone && activity.status !== 'open')) continue
    const kind = exerciseOf(activity, routines)
    if (exercises.length === 0 ? activity.goalId !== goal.id : kind === null ? activity.category !== 'movement' : !isExercise(kind) || !exercises.includes(kind)) continue
    if (!isDone) { if (exercises.length === 0 || kind !== null) progress.planned++; continue }
    const { actualMinutes: minutes, partial } = activity
    const why: LeftOut | null = exercises.length > 0 && kind === null ? 'no kind'
      : partial && !countsPartial ? 'partial'
      : partial && minutes === null ? 'untimed part'
      : minutes !== null && shortest !== null && minutes < shortest ? 'short' : null
    if (why === null) progress.counted.push(activity)
    else progress.leftOut.push({ activity, why })
  }
  return progress
}

export const countsSessions = (goal: Goal): goal is Goal & { sessions: SessionRule } => goal.sessions !== null
export const countsTime = (goal: Goal): goal is Goal & { weeklyMinutes: number } => goal.weeklyMinutes !== null

/** What this week asks for. `days` of `usual` = how many of its days this week has, and how many a usual week has. */
export type Target = { minutes: number; days: number; usual: number }

/**
 * A goal for days of work and school asks for less in a week with vacation: its share of the days that a usual week has.
 * A sick day never counts, also when you say it later.
 * A day without a kind counts, because missing information never lowers a goal. It never asks for more than you set.
 */
export function weeklyTarget(goal: Goal & { weeklyMinutes: number }, week: IsoDate[], days: Days): Target {
  const isFor = (mode: DayKind | null | undefined) => mode == null || (mode !== 'sick' && goal.modes.includes(mode))
  const usual = (usualWeekOn(days.settings, week[6]!)?.days ?? week.map(() => null)).filter(isFor).length
  const now = Math.min(usual, week.filter((date) => days.modeOn(date) !== 'sick' && isFor(days.countedOn(date))).length)
  if (usual === 0 || now === usual) return { minutes: goal.weeklyMinutes, days: now, usual }
  return { minutes: Math.round((goal.weeklyMinutes * now) / usual / 5) * 5, days: now, usual }
}
