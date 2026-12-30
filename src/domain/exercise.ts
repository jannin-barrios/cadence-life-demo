import type { Activity } from './activity'
import type { Routine } from './routine'

/** What a weekly goal can count. */
export const EXERCISES = {
  running: 'Running', gymnastics: 'Gymnastics', dance: 'Dance', strength: 'Core and conditioning', acrobatics: 'Acrobatics',
  skiing: 'Skiing', swimming: 'Swimming', cycling: 'Cycling', other: 'Another sport',
} as const
/** Movement that is good for you, but is not a training session. No goal counts it. */
export const NOT_TRAINING = { recovery: 'Physical recovery', commute: 'Getting around' } as const

export type Exercise = keyof typeof EXERCISES
export type Movement = Exercise | keyof typeof NOT_TRAINING
export const MOVEMENTS: Record<Movement, string> = { ...EXERCISES, ...NOT_TRAINING }
export const isExercise = (kind: Movement | null): kind is Exercise => kind !== null && kind in EXERCISES

/** What waits while you are sick: exercise of any kind. Stretching and getting around are still yours to choose. */
export const restsWhenSick = (category: string, kind: Movement | null) => category === 'movement' && (kind === null || isExercise(kind))

/**
 * What kind of exercise an activity is. A session from before you said it takes the kind of its routine.
 * null = nobody has said it. The name of an activity is never used to guess.
 */
export function exerciseOf(activity: Activity, routines: Routine[]): Movement | null {
  if (activity.category !== 'movement') return null
  return activity.exercise ?? routines.find((r) => r.id === activity.routineId)?.exercise ?? null
}
