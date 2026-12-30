import type { Activity } from '../../domain/activity'
import { annualProgress, type AnnualGoal } from '../../domain/annualGoal'
import { nextSession } from '../../domain/consistency'
import { addDays, formatDate, formatMinutes, type IsoDate } from '../../domain/dates'
import { evidenceOf, isOver, standingOf, type Evidence, type Milestone, type Proof, type Standing } from '../../domain/milestone'
import type { Routine } from '../../domain/routine'
import type { Pocket } from '../../domain/savings'

export type Data = { routines: Routine[]; activities: Activity[] }
export const dayAndMonth = (date: IsoDate) => formatDate(date, { day: 'numeric', month: 'long' })

/** "35 of 60 sessions", or null when the goal has no rule to measure it. */
export function describeProgress(goal: AnnualGoal, { routines, activities }: Data) {
  const progress = annualProgress(goal, routines, activities)
  const target = goal.measure === 'milestones' ? goal.milestones.length : goal.target
  if (progress === null || target === null) return null
  const amount = (n: number) => (goal.measure === 'minutes' ? formatMinutes(n) : String(n))
  return {
    text: `${amount(progress.done)} of ${amount(target)}${goal.measure === 'minutes' ? '' : ` ${goal.measure}`}`,
    share: Math.min(1, progress.done / target),
    untimed: progress.untimed,
  }
}

export type Step = { milestone: Milestone; evidence: Evidence | null; standing: Standing }
/** Every milestone with what the records say about it now. */
export const stepsOf = (goal: AnnualGoal, proof: Proof): Step[] => goal.milestones.map((milestone) => {
  const evidence = milestone.rule && evidenceOf(goal, milestone.rule, proof)
  return { milestone, evidence, standing: standingOf(milestone, evidence) }
})

/** The next step that can still happen. */
export const nextOf = (steps: Step[], today: IsoDate) => steps.find((s) => s.standing === 'open' && !isOver(s.milestone, today))

/** The one line under a goal on the board: the most telling true thing, and never more than one. */
export function headlineOf(goal: AnnualGoal, proof: Proof, today: IsoDate): { text: string; isWaiting: boolean } {
  if (goal.achievedOn) return { text: `Achieved on ${dayAndMonth(goal.achievedOn)}`, isWaiting: false }
  const steps = stepsOf(goal, proof)
  const waiting = steps.find((s) => s.standing === 'ready' || s.standing === 'check')
  if (waiting) return { text: waiting.standing === 'ready' ? `Confirm: ${waiting.milestone.title}` : `Check: ${waiting.milestone.title}`, isWaiting: true }
  const next = nextOf(steps, today)
  if (next?.evidence && next.evidence.blocked === '' && next.evidence.done > 0) return { text: `${next.milestone.group || next.milestone.title}: ${next.evidence.text}`, isWaiting: false }
  return { text: describeProgress(goal, proof)?.text ?? 'Not measured', isWaiting: false }
}

/** What is worth doing next. `act` = what its button does. null = there is nothing useful to say. */
export type Advice = { text: string; act: null | { kind: 'milestone' | 'edit'; milestone: Milestone } | { kind: 'pocket'; pocket: Pocket } | { kind: 'achieve' } }

export function adviceFor(goal: AnnualGoal, steps: Step[], helpers: string[], proof: Proof, today: IsoDate): Advice | null {
  if (goal.achievedOn) return null
  const waiting = steps.find((s) => s.standing === 'ready' || s.standing === 'check')
  if (waiting) {
    const { milestone, evidence, standing } = waiting
    return { text: standing === 'ready' ? `Your records say that you reached “${milestone.title}”. ${evidence!.why} Is it right?` : `Something that proved “${milestone.title}” has changed since. Is it still true?`, act: { kind: 'milestone', milestone } }
  }
  if (steps.length > 0 && steps.every((s) => s.milestone.doneOn !== null)) return { text: 'Every milestone is reached. The goal itself is yours to call.', act: { kind: 'achieve' } }
  const next = nextOf(steps, today)
  const rule = next?.milestone.rule
  const pocket = rule?.kind === 'saved' && proof.savings?.pockets.find((p) => p.id === rule.pocketId)
  if (next?.evidence?.blocked && pocket) return { text: next.evidence.blocked, act: { kind: 'pocket', pocket } }
  if (next?.evidence?.blocked) return { text: next.evidence.blocked, act: { kind: 'edit', milestone: next.milestone } }
  const session = nextSession(helpers, proof.activities, today)
  if (!session) return null
  const day = session.plannedDate === today ? 'today' : session.plannedDate === addDays(today, 1) ? 'tomorrow' : formatDate(session.plannedDate, { weekday: 'long', day: 'numeric', month: 'long' })
  return { text: `Next session: ${session.title}, ${day}${session.plannedStart && !session.plannedLatest ? ` at ${session.plannedStart}` : ''}.`, act: null }
}
