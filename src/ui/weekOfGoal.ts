import type { Activity } from '../domain/activity'
import { formatMinutes, type IsoDate } from '../domain/dates'
import type { Days } from '../domain/days'
import { countsSessions, countsTime, goalProgress, sessionProgress, weeklyTarget, type Goal, type LeftOut } from '../domain/goal'
import type { Routine } from '../domain/routine'

export type WeekData = { activities: Activity[]; tasks?: Activity[]; routines: Routine[]; days: Days }
/** A weekly goal in one week, ready to show. Every screen says the same because they all read this. */
export type WeekOfGoal = {
  done: number // minutes or sessions
  target: number // 0 = this week asks for nothing
  text: string // "50 min of 2 h", "2 / 3 sessions"
  notes: string[]
  sessions: string[] // the names of those that count, only when it counts sessions
  leftOut: string[]
  untimed: number
}

export function weekOfGoal(goal: Goal, { activities: ofDays, tasks = [], routines, days }: WeekData, week: IsoDate[]): WeekOfGoal {
  const activities = [...ofDays, ...tasks] // each one counts once
  const [from, to] = [week[0]!, week[6]!]
  if (countsSessions(goal)) {
    const { counted, leftOut, planned } = sessionProgress(goal, activities, routines, from, to)
    const { target, shortest } = goal.sessions
    const why: Record<LeftOut, (a: Activity) => string> = {
      partial: () => 'done in part', 'untimed part': () => 'done in part, without its minutes', 'no kind': () => 'its kind of exercise is missing',
      short: (a) => `${formatMinutes(a.actualMinutes!)}, under ${formatMinutes(shortest!)}`,
    }
    return {
      done: counted.length, target, text: `${counted.length} / ${target} ${target === 1 ? 'session' : 'sessions'}`, untimed: 0,
      notes: planned > 0 ? [`${planned} still planned`] : [], sessions: counted.map((a) => a.title),
      leftOut: leftOut.map(({ activity, why: reason }) => `${activity.title}: ${why[reason](activity)}`),
    }
  }
  if (!countsTime(goal)) throw new Error('This goal counts nothing.')
  const p = goalProgress(goal, activities, from, to)
  const target = weeklyTarget(goal, week, days)
  return {
    done: p.loggedMinutes, target: target.minutes, untimed: p.sessionsWithoutDuration, sessions: [], leftOut: [],
    text: target.minutes === 0 ? `${formatMinutes(p.loggedMinutes)}, none asked this week` : `${formatMinutes(p.loggedMinutes)} of ${formatMinutes(target.minutes)}`,
    notes: [
      ...(target.minutes < goal.weeklyMinutes ? [`usually ${formatMinutes(goal.weeklyMinutes)}, for ${target.days} of ${target.usual} days this week`] : []),
      ...(p.sessions > 0 ? [`${p.sessions} ${p.sessions === 1 ? 'session' : 'sessions'}`] : []),
      ...(p.plannedMinutes > 0 ? [`${formatMinutes(p.plannedMinutes)} still planned`] : []),
      ...(p.sessionsWithoutDuration > 0 ? [`${p.sessionsWithoutDuration} without a duration`] : []),
    ],
  }
}
