import type { AnnualGoal } from './annualGoal'
import type { IsoDate } from './dates'
import { aimFor, marksItself, notDone, reach, saidNotDone, type Milestone } from './milestone'

/**
 * The day you want to reach a milestone, as the calendar shows it. It is read from the milestone and stored nowhere else,
 * so there is always exactly one, and both places say the same. It is not an activity: it has no hours, and no routine, weekly goal or summary counts it.
 */
export type Deadline = { goal: AnnualGoal; milestone: Milestone; date: IsoDate; state: 'open' | 'reached' | 'passed' | 'notDone' }

/** Milestones that need you to do or confirm something. What your records mark by themselves needs no reminder, and a course has its own two days. */
export function deadlinesOf(goals: AnnualGoal[], today: IsoDate): Deadline[] {
  return goals.flatMap((goal) => goal.milestones.flatMap((milestone): Deadline[] => {
    const { targetOn: date, doneOn } = milestone
    if (date === null || milestone.course !== null || marksItself(milestone) || (goal.achievedOn !== null && doneOn === null)) return []
    return [{ goal, milestone, date, state: doneOn !== null ? 'reached' : saidNotDone(milestone) ? 'notDone' : date < today ? 'passed' : 'open' }]
  })).sort((a, b) => a.date.localeCompare(b.date))
}

const withMilestone = (goal: AnnualGoal, milestone: Milestone): AnnualGoal => ({ ...goal, milestones: goal.milestones.map((m) => (m.id === milestone.id ? milestone : m)) })
/** Another day, or none. Only the plan changes. */
export const moveDeadline = ({ goal, milestone }: Deadline, date: IsoDate | null, isOfficial: boolean): AnnualGoal => withMilestone(goal, aimFor(milestone, date, isOfficial))
/** You reached it. The day you had planned stays, so the calendar keeps showing both. */
export const reachDeadline = ({ goal, milestone }: Deadline, on: IsoDate, now: string, today: IsoDate): AnnualGoal => withMilestone(goal, reach(milestone, on, '', now, today))
/** You did not reach it by that day. It stays open in its goal, and today stops asking about it. */
export const missDeadline = ({ goal, milestone }: Deadline, now: string): AnnualGoal => withMilestone(goal, notDone(milestone, now))
