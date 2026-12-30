import type { AnnualGoal } from '../domain/annualGoal'
import type { IsoDate } from '../domain/dates'
import { marksItself, settle, type Rule } from '../domain/milestone'
import { ConflictError, type Changes, type Repository } from './Repository'

export type Reached = { goalId: string; title: string }

/** Only these can prove a milestone, or change what one asks for. */
const PROOF = ['activities', 'routines', 'goals', 'annualGoals', 'pockets', 'pocketMoves', 'transactions', 'books', 'readingSessions'] as const
export const canProve = (changes: Changes) => PROOF.some((name) => changes[name] !== undefined || changes.remove?.[name] !== undefined)

const waitingRules = (goal: AnnualGoal): Rule[] => goal.milestones.flatMap((m) => (m.doneOn === null && marksItself(m) ? [m.rule!] : []))

/**
 * Marks the milestones that your records prove, wherever you wrote them down, and says which ones.
 * It reads only what the rules that still wait need. It never undoes one, and it never decides that a whole goal is achieved.
 */
export async function markProven(repository: Repository, today: IsoDate, now: string): Promise<Reached[]> {
  const waiting = (await repository.listAnnualGoals()).map((goal) => ({ goal, rules: waitingRules(goal) })).filter(({ rules }) => rules.length > 0)
  if (waiting.length === 0) return []
  const rules = waiting.flatMap((w) => w.rules)
  const from = [...waiting.map(({ goal }) => `${goal.year}-01-01`), ...rules.flatMap((r) => ('from' in r ? [r.from] : []))].sort()[0]!
  const [activities, routines, goals, savings, library] = await Promise.all([
    from <= today ? repository.listActivities(from, today) : [],
    repository.listRoutines(),
    repository.listGoals(),
    rules.some((r) => r.kind === 'saved') ? repository.savings() : null,
    rules.some((r) => ['books', 'reading', 'readings', 'readingTime'].includes(r.kind)) ? repository.reading() : null,
  ])
  const settled = waiting.map(({ goal }) => ({ before: goal, after: settle(goal, { activities, routines, goals, savings, library }, now) })).filter(({ before, after }) => before !== after)
  if (settled.length === 0) return []
  try {
    await repository.save({ annualGoals: settled.map(({ after }) => after) })
  } catch (cause) {
    if (cause instanceof ConflictError) return [] // another device was first. The next look reads what it wrote
    throw cause
  }
  return settled.flatMap(({ before, after }) => after.milestones.filter((m, i) => m !== before.milestones[i]).map((m) => ({ goalId: after.id, title: m.title })))
}
