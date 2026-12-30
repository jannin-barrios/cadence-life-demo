import type { AnnualGoal } from './annualGoal'
import { coursesOf, teaches } from './course'
import type { IsoDate } from './dates'
import { marksItself, type Milestone, type Proof } from './milestone'
import { inQueue } from './reading'
import { seriesList, stateOf, type Routine, type Series } from './routine'

/** What a milestone has in the calendar: the routines that feed it, and its own day. */
export type Links = { series: Series[]; date: IsoDate | null; hasBooks: boolean }
export const isLinked = ({ series, date, hasBooks }: Links) => series.length > 0 || date !== null || hasBooks

export function linksOf(goal: AnnualGoal, m: Milestone, { routines, goals, library }: Pick<Proof, 'routines' | 'goals' | 'library'>, today: IsoDate): Links {
  const { rule } = m
  const weekly = new Set(goals.filter((g) => g.annualGoalIds.includes(goal.id)).map((g) => g.id))
  /** The weekly goals that a routine counts for, also through the courses it is for. */
  const countsFor = (r: Routine) => [r.goalId, ...(teaches(r, goal) ? coursesOf(goal).filter((c) => c.doneOn === null).map((c) => c.course.goalId) : [])].filter((id) => id !== null)
  const isHelped = coursesOf(goal).some((c) => c.doneOn === null && c.course.helps === m.id)
  const feeds = ({ id, current: r }: Series): boolean => {
    if (m.via.includes(id) || ((m.course !== null || isHelped) && teaches(r, goal))) return true
    if (rule === null) return false
    if (rule.kind === 'distance') return r.exercise === rule.exercise
    if ('exercises' in rule && rule.exercises.length > 0) return rule.exercises.some((e) => e === r.exercise)
    if (!('exercises' in rule) && rule.kind !== 'time') return false
    return rule.only && rule.only.length > 0 ? rule.only.includes(id) || countsFor(r).some((g) => rule.only!.includes(g)) : r.annualGoalIds.includes(goal.id) || countsFor(r).some((g) => weekly.has(g))
  }
  return {
    series: seriesList(routines, today).filter((s) => stateOf(s, today) === 'active' && feeds(s)),
    date: marksItself(m) ? null : m.course?.startOn ?? m.targetOn,
    hasBooks: rule !== null && ['reading', 'readings', 'readingTime', 'books'].includes(rule.kind) && library !== null && inQueue(library.books).some((b) => b.targetOn !== null),
  }
}

/** The open milestones that a routine works towards. Doing its sessions never marks them. */
export const towards = (seriesId: string, goals: AnnualGoal[]) => goals.flatMap((goal) => goal.milestones.filter((m) => m.doneOn === null && m.via.includes(seriesId)).map((milestone) => ({ goal, milestone })))
