import type { Activity, Category } from './activity'
import type { IsoDate } from './dates'
import { createMilestone, type Milestone } from './milestone'
import type { Routine } from './routine'
import type { Stamped } from './stamp'

export const MEASURES = ['sessions', 'minutes', 'milestones', 'none'] as const
export type Measure = (typeof MEASURES)[number]

/** One image on the board of a goal. The picture itself is a photo, stored apart where only you can read it. */
export type GoalImage = { photoId: string; alt: string; ratio: number } // ratio = width divided by height, so the board knows its place before it loads
export const MOST_IMAGES = 12
export const LONGEST_ALT = 200
/** The narrowest and the widest shape the board can show whole. */
export const RATIOS = [0.2, 5] as const

/** Something you want from a whole year. Routines are how you get there. */
export type AnnualGoal = Stamped & {
  id: string
  title: string
  category: Category
  note: string // why it matters to you
  year: number
  /**
   * How its progress is counted: from the routines linked to it, or from the milestones you reach.
   * With 'none', no number is shown, because there would be no honest one.
   */
  measure: Measure
  target: number | null // sessions or minutes. null for the other two
  milestones: Milestone[] // only with 'milestones'
  images: GoalImage[] // your board for it, in your order. The first one leads
  position: number // its place among the goals. The same number = the order they are stored in
  countsWater: boolean // its page also says on how many days you reached your water target. It never moves its number
  achievedOn: IsoDate | null // the day you said that you did it. No number decides it for you
}

export type AnnualGoalInput = Omit<AnnualGoal, 'id' | 'stamp' | 'images' | 'position' | 'countsWater'> & Partial<Pick<AnnualGoal, 'countsWater'>>

export const createAnnualGoal = (input: AnnualGoalInput, position = 0): AnnualGoal => ({ countsWater: false, ...clean(input), images: [], position, id: crypto.randomUUID() })
/** A new goal goes after the others. */
export const nextPosition = (goals: AnnualGoal[]) => Math.max(-1, ...goals.map((g) => g.position)) + 1
export const editAnnualGoal = (goal: AnnualGoal, input: AnnualGoalInput): AnnualGoal => ({ countsWater: goal.countsWater, ...clean(input), images: goal.images, position: goal.position, id: goal.id, stamp: goal.stamp })

export const MAX_TARGET = 1_000_000

function clean(input: AnnualGoalInput): AnnualGoalInput {
  const title = input.title.trim()
  if (title === '') throw new Error('Give the goal a name.')
  if (!Number.isInteger(input.year) || input.year < 2000 || input.year > 2200) throw new Error('Choose a year.')
  const isCounted = input.measure === 'sessions' || input.measure === 'minutes'
  const milestones = input.measure === 'milestones' ? input.milestones.map((m) => ({ ...m, title: m.title.trim() })).filter((m) => m.title !== '') : []
  if (input.measure === 'milestones' && milestones.length === 0) throw new Error('Write at least one milestone.')
  if (isCounted && (input.target === null || !Number.isInteger(input.target) || input.target < 1 || input.target > MAX_TARGET)) {
    throw new Error('Set how much you want to reach this year.')
  }
  return { ...input, title, note: input.note.trim(), target: isCounted ? input.target : null, milestones }
}

/** The board of a goal, changed as a whole. Its milestones, its note and its routines are not touched. */
export function setImages(goal: AnnualGoal, images: GoalImage[]): AnnualGoal {
  if (images.length > MOST_IMAGES) throw new Error(`A goal can have up to ${MOST_IMAGES} images.`)
  if (new Set(images.map((i) => i.photoId)).size < images.length) throw new Error('The same image is there twice.')
  if (images.some((i) => !(i.ratio >= RATIOS[0] && i.ratio <= RATIOS[1]))) throw new Error('This image is too long or too narrow.')
  return { ...goal, images: images.map((i) => ({ ...i, alt: i.alt.trim().slice(0, LONGEST_ALT) })) }
}

/** The same list with one thing in another place. */
export function moved<T>(list: T[], from: number, to: number): T[] {
  const rest = list.filter((_, i) => i !== from)
  return [...rest.slice(0, to), list[from]!, ...rest.slice(to)]
}

/** One milestone on each line. A line that did not change keeps its record. */
export function readMilestones(text: string, before: Milestone[]): Milestone[] {
  const left = [...before]
  return text.split('\n').map((line) => line.trim()).filter(Boolean).map((title) => {
    const at = left.findIndex((m) => m.title === title)
    return at >= 0 ? left.splice(at, 1)[0]! : createMilestone({ title })
  })
}

/** The sessions of a goal that these routines did, in its own year. */
export const sessionsOf = (goal: AnnualGoal, routines: Routine[], activities: Activity[]): Activity[] =>
  activities.filter((a) => a.status === 'completed' && routines.some((r) => r.id === a.routineId) && (a.completedOn ?? a.plannedDate).startsWith(`${goal.year}-`))

export type AnnualProgress = { done: number; untimed: number }

/**
 * Counts completed sessions in the goal's own year, or the milestones you reached. Never planned ones, and never a share between routines.
 * A session counts if its routine helps the goal, or if it did when the two were separated: see `settleGoals`.
 * How well you follow a routine is another question: see consistency.ts.
 * Returns null when the goal has no rule to measure it.
 */
export function annualProgress(goal: AnnualGoal, routines: Routine[], activities: Activity[]): AnnualProgress | null {
  if (goal.measure === 'none') return null
  if (goal.measure === 'milestones') return { done: goal.milestones.filter((m) => m.doneOn !== null).length, untimed: 0 }
  const linked = new Set(routines.filter((r) => r.annualGoalIds.includes(goal.id)).map((r) => r.id))
  const done = activities.filter((a) =>
    a.status === 'completed' && (a.annualGoalIds.includes(goal.id) || linked.has(a.routineId ?? '')) && (a.completedOn ?? a.plannedDate).startsWith(`${goal.year}-`))
  return {
    done: goal.measure === 'sessions' ? done.length : done.reduce((sum, a) => sum + (a.actualMinutes ?? 0), 0),
    untimed: goal.measure === 'minutes' ? done.filter((a) => a.actualMinutes === null).length : 0,
  }
}

/**
 * Call it before routines stop helping goals, or are deleted. What was done for a goal was done for it, so each session writes down the goals it keeps.
 * `forget` is for a link that was a mistake: those goals lose the sessions. Returns the sessions to save.
 */
export function settleGoals(parts: Routine[], leaving: string[], activities: Activity[], forget: string[] = []): Activity[] {
  const helped = new Map(parts.map((r) => [r.id, r.annualGoalIds.filter((id) => leaving.includes(id))]))
  return activities.flatMap((a) => {
    if (a.status !== 'completed' || a.routineId === null || !helped.has(a.routineId)) return []
    const goals = [...new Set([...a.annualGoalIds, ...helped.get(a.routineId)!])].filter((id) => !forget.includes(id))
    return goals.join() === a.annualGoalIds.join() ? [] : [{ ...a, annualGoalIds: goals }]
  })
}
