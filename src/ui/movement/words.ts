import type { Activity } from '../../domain/activity'
import { formatMinutes } from '../../domain/dates'
import type { Routine } from '../../domain/routine'
import { guideOf } from '../../domain/workout/library'
import { averagePace, formatPace } from '../../domain/workout/pace'
import { isLedByTeacher, planOf } from '../../domain/workout/progress'
import { TEMPLATES, type Item, type RunPart, type Workout } from '../../domain/workout/workout'

export const formatSeconds = (seconds: number) => (seconds < 60 ? `${seconds} s` : seconds % 60 === 0 ? `${seconds / 60} min` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} min`)
export function describeDose({ exercise, sets, reps, seconds }: Item): string {
  const amount = reps === null ? formatSeconds(seconds!) : `${reps} ${reps === 1 ? 'time' : 'times'}`
  return `${sets === 1 ? '' : `${sets} sets of `}${amount}${guideOf(exercise).eachSide ? ' on each side' : ''}`
}
export const describeRun = ({ times, run, walk }: RunPart) => (walk === 0 ? `Run ${formatSeconds(run)} without stopping` : `${times} times: run ${formatSeconds(run)}, walk ${formatSeconds(walk)}`)
export const describeEffort = ([low, high]: [number, number]) => `${low} to ${high} of 10`
/** What an effort feels like, so nobody needs a watch. */
export const TALK: Record<'run' | 'circuit', string> = { run: 'You can speak in whole sentences. If you cannot, slow down or walk.', circuit: 'The last repetitions are real work, and you could still do two more with the same technique.' }
export const hasWorkout = (activity: Activity, routines: Routine[]) => activity.status !== 'rescheduled' && (planOf(activity, routines) !== null || isLedByTeacher(activity, routines))

/** What was asked for and what happened, side by side. A dash = not written down. */
export function plannedAndActual(a: Activity, workout: Workout, minutes: number, expected: string): [what: string, planned: string, actual: string][] {
  const { log } = a
  const pain = log.pain === undefined ? '' : { none: 'None', mild: 'A little', strong: 'It made you change or stop' }[log.pain]
  const pace = averagePace(a)
  return [
    ['Duration', formatMinutes(minutes), a.actualMinutes === null ? '' : formatMinutes(a.actualMinutes)],
    ...(workout.run ? [
      ['Distance', expected, log.distance === undefined ? '' : `${log.distance} km`],
      ['Average pace', workout.run.pace ? `${formatPace(workout.run.pace.from)} to ${formatPace(workout.run.pace.to)}${workout.run.pace.about === 'whole' ? '' : ' while running'}` : 'By effort', pace === null ? '' : `${formatPace(pace)} per km, all of it`],
      ['Run and walk', describeRun(workout.run), log.intervals ?? ''],
    ] as [string, string, string][] : [['Exercises', String(workout.items.length), workout.items.some((i) => i.done) ? `${workout.items.filter((i) => i.done).length} ticked` : ''] as [string, string, string]]),
    ['Effort', describeEffort(workout.run?.effort ?? [...TEMPLATES[workout.template].effort]), log.effort === undefined ? '' : `${log.effort} of 10`],
    ['Pain or discomfort', '', [pain, log.painNote].filter(Boolean).join(': ')],
    ['Notes', '', log.note ?? ''],
  ]
}
