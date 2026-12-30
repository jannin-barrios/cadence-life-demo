import type { IsoDate } from '../dates'
import { guideOf, GUIDES, type ExerciseKey } from './library'

/** How one exercise is done today: as described, or in its easier or harder form. */
export const VERSIONS = ['easier', 'usual', 'harder'] as const
export type Version = (typeof VERSIONS)[number]
export type Item = {
  exercise: ExerciseKey
  version: Version
  sets: number
  reps: number | null // on each side, when it has sides
  seconds: number | null // on each side, when it has sides
  rest: number // seconds between sets
  done: boolean
}

/** Minutes for each kilometre, as seconds. `from` is the quicker end. */
export type PaceRange = {
  from: number
  to: number
  about: 'running' | 'main' | 'whole' // what the average is of: the running parts, the main part with its walks, or everything
  why: string
}
export type RunPart = {
  warmUp: number // minutes of brisk walking
  times: number // how often running and walking repeat. 1 = without walks
  run: number // seconds
  walk: number // seconds. 0 = without walks
  coolDown: number // minutes
  effort: [from: number, to: number] // of 10
  pace: PaceRange | null // null = by effort only
}

export const TEMPLATES = {
  'easy-run': { name: 'Easy run', kind: 'run', about: 'A calm run in which you could hold a conversation.', effort: [3, 4] },
  'long-run': { name: 'Long run', kind: 'run', about: 'Time on your feet, controlled and comfortable from beginning to end.', effort: [3, 5] },
  'core-lines': { name: 'Core and dance lines', kind: 'circuit', about: 'Real abdominal work: curling, resisting and turning, all of it slow. One dance line to finish.', effort: [6, 7] },
  'balance-turns': { name: 'Balance, turns and preparation', kind: 'circuit', about: 'Turns first, while you are fresh. Then strong legs, ankles and core for dancing and running. Nothing upside down.', effort: [5, 7] },
} as const satisfies Record<string, { name: string; kind: 'run' | 'circuit'; about: string; effort: [number, number] }>
export type TemplateKey = keyof typeof TEMPLATES
export const isRun = (template: TemplateKey) => TEMPLATES[template].kind === 'run'

/** What a routine asks for. `pacesFrom`: the first day with a target pace. null = by effort only. */
export type WorkoutPlan = { template: TemplateKey; pacesFrom: IsoDate | null }

/**
 * One session, exactly as it was asked for. It is stored inside its activity, so the plan and what happened are one record,
 * and it stays as it was when the templates change.
 */
export type Workout = {
  template: TemplateKey
  step: number // where it is on the way from the first session to the longest one
  size: 'usual' | 'lighter'
  items: Item[]
  run: RunPart | null
}

/** Easy runs always fit in about half an hour. What grows is how long you run between walks. The first one is the first session of the NHS plan for beginners. */
const EASY: [run: number, walk: number, times: number][] = [[60, 90, 7], [120, 120, 5], [180, 60, 5], [240, 60, 4], [360, 60, 3], [570, 60, 2], [1200, 0, 1]]
/** Long runs grow in small steps, and keep one minute of walking: it is a normal way to run a half marathon. */
const LONG: typeof EASY = [[60, 90, 10], [120, 120, 7], [180, 60, 8], [240, 60, 7], [360, 60, 6], ...[5, 6, 7, 8, 9, 10, 11, 12, 13].map((times): [number, number, number] => [540, 60, times])]
const WARM_UP = 5
const COOL_DOWN = 5

type Dose = [exercise: ExerciseKey, sets: number, reps: number | null, seconds: number | null, rest: number]
const BALANCE: Dose[] = [
  ['wrist-rocks', 1, 8, null, 0], ['ankle-rocks', 1, 8, null, 0], ['passe', 2, null, 20, 20], ['spotting', 2, 3, null, 30], ['quarter-turns', 2, 3, null, 30],
  ['split-squat', 3, 8, null, 60], ['hip-hinge', 3, 8, null, 45], ['calf-raise', 3, 8, null, 30], ['hollow', 3, null, 20, 30], ['pike', 2, 8, null, 45], ['calf-stretch', 1, null, 30, 0],
]
/**
 * The core session: one place for each job of the abdominals, and what stands there at each step. A step changes the exercise or its form,
 * and the repetitions stay between 6 and 10, because control is what grows. No step changes every place at once.
 */
type Form = [exercise: ExerciseKey, version: Version, amount: number] // repetitions, or seconds in a hold
type Place = { sets: number; rest: number; isHold?: boolean; forms: Form[] }
const CORE: Place[] = [
  { sets: 1, rest: 0, forms: [['brace', 'usual', 8]] }, // wakes up the deep core
  { sets: 3, rest: 45, forms: [['reverse-crunch', 'usual', 10], ['reverse-crunch', 'harder', 8], ['reverse-crunch', 'harder', 10], ['leg-lower', 'usual', 8], ['leg-lower', 'harder', 6], ['leg-lower', 'harder', 8]] },
  { sets: 3, rest: 30, forms: [['dead-bug', 'usual', 6], ['dead-bug', 'usual', 6], ['dead-bug', 'harder', 6], ['dead-bug', 'harder', 6], ['dead-bug', 'harder', 8], ['dead-bug', 'harder', 8]] },
  { sets: 2, rest: 20, forms: [['side-plank-turn', 'usual', 8], ['side-plank-turn', 'usual', 8], ['side-plank-turn', 'harder', 6], ['side-plank-turn', 'harder', 8], ['side-plank-turn', 'harder', 8], ['side-plank-turn', 'harder', 8]] },
  { sets: 2, rest: 30, forms: [['shoulder-taps', 'usual', 8], ['shoulder-taps', 'harder', 8], ['shoulder-taps', 'harder', 10], ['plank-drag', 'usual', 6], ['plank-drag', 'usual', 8], ['plank-drag', 'harder', 8]] },
  { sets: 3, rest: 30, isHold: true, forms: [['hollow', 'usual', 20], ['hollow', 'harder', 20], ['hollow', 'harder', 25], ['hollow-long', 'usual', 15], ['hollow-long', 'usual', 20], ['hollow-long', 'harder', 15]] },
  { sets: 2, rest: 30, forms: [['slow-curl', 'usual', 10], ['slow-curl', 'usual', 10], ['slow-curl', 'harder', 8], ['slow-curl', 'harder', 10], ['tuck-up', 'usual', 6], ['tuck-up', 'usual', 8]] },
  { sets: 1, rest: 0, forms: [['leg-lift', 'usual', 8]] }, // the dance line
]
const CORE_STEPS = Math.max(...CORE.map((p) => p.forms.length))
const formAt = ({ forms }: Place, step: number) => forms[Math.min(step, forms.length - 1)]!

/** Preparing and stretching do not need to grow, and turns grow in quality. */
const STEADY: ExerciseKey[] = ['cat-cow', 'hip-stretch', 'wrist-rocks', 'ankle-rocks', 'calf-stretch', 'spotting', 'quarter-turns', 'brace']
export const growsHarder = (exercise: ExerciseKey) => !STEADY.includes(exercise)

/**
 * How the strength exercises of the other circuit grow: first a little more of the same, then the harder form with fewer repetitions, and last more weight.
 * The minutes stay nearly the same, because what grows is how hard an exercise is and not how long it lasts.
 */
type Rung = { version: Version; reps: number; seconds: number; says: string }
const LADDER: Rung[] = [
  { version: 'usual', reps: 0, seconds: 0, says: 'Learn each movement. Take a light weight, or none.' },
  { version: 'usual', reps: 2, seconds: 5, says: 'The same exercises, with two more repetitions or five more seconds.' },
  { version: 'harder', reps: -2, seconds: -5, says: 'The harder form of each strength exercise, with fewer repetitions.' },
  { version: 'harder', reps: 0, seconds: 0, says: 'The harder form, with two more repetitions than before.' },
  { version: 'harder', reps: 2, seconds: 5, says: 'The harder form, with two more repetitions again.' },
  { version: 'harder', reps: 0, seconds: 5, says: 'A little more weight, about one kilo, and two repetitions fewer to get used to it.' },
]

/** What is different at a step of a circuit, in words. For the core it is read from the exercises, so it is always what you will do. */
export function newAt(template: TemplateKey, step: number): string {
  if (template !== 'core-lines') return LADDER[step]!.says
  if (step === 0) return 'Slow repetitions with your lower back under control. If you control every one, it is time for the next step.'
  const changed = CORE.flatMap((place) => {
    const [[before, form], [now, next]] = [formAt(place, step - 1), formAt(place, step)]
    return before !== now ? [`${guideOf(now).name} instead of ${guideOf(before).name.toLowerCase()}`] : form !== next ? [`${guideOf(now).name}, in its harder form`] : []
  })
  return `New: ${changed.join('. ') || 'nothing but a little more of the same'}.`
}

export const mostStep = (template: TemplateKey) => (template === 'easy-run' ? EASY.length : template === 'long-run' ? LONG.length : template === 'core-lines' ? CORE_STEPS : LADDER.length) - 1
const inside = (template: TemplateKey, step: number) => Math.min(mostStep(template), Math.max(0, Math.round(step)))

export function prescribe(template: TemplateKey, wanted: number, size: Workout['size'] = 'usual', pace: PaceRange | null = null): Workout {
  const step = inside(template, wanted)
  if (template === 'easy-run' || template === 'long-run') {
    const [run, walk, times] = (template === 'easy-run' ? EASY : LONG)[step]!
    const part: RunPart = { warmUp: WARM_UP, times, run, walk, coolDown: COOL_DOWN, effort: [...TEMPLATES[template].effort], pace }
    return { template, step, size, items: [], run: size === 'usual' ? part : lighterRun(part) }
  }
  // On a tired day: one set less, the easier form, and never more than where everyone starts.
  const isTired = size === 'lighter'
  const at = isTired ? 0 : step
  const setsOf = (sets: number) => (isTired ? Math.max(1, sets - 1) : sets)
  const formOf = (exercise: ExerciseKey, version: Version): Version => (isTired && growsHarder(exercise) ? 'easier' : version)
  const items = template === 'core-lines'
    ? CORE.map((place): Item => {
      const [exercise, version, amount] = formAt(place, at)
      return { exercise, version: formOf(exercise, version), sets: setsOf(place.sets), reps: place.isHold ? null : amount, seconds: place.isHold ? amount : null, rest: place.rest, done: false }
    })
    : BALANCE.map(([exercise, sets, reps, seconds, rest]): Item => {
      const rung = growsHarder(exercise) ? LADDER[at]! : LADDER[0]!
      return { exercise, version: formOf(exercise, rung.version), sets: setsOf(sets), reps: reps === null ? null : reps + rung.reps, seconds: seconds === null ? null : seconds + rung.seconds, rest, done: false }
    })
  return { template, step, size, items, run: null }
}
/** About two thirds of it. */
const lighterRun = (part: RunPart): RunPart => (part.walk === 0 ? { ...part, run: Math.round(part.run / 90) * 60 } : { ...part, times: Math.max(1, Math.round((part.times * 2) / 3)) })
/** The same minutes, all of them running. */
export const withoutWalks = (workout: Workout): Workout => (workout.run === null || workout.run.walk === 0 ? workout : { ...workout, run: { ...workout.run, times: 1, run: mainSeconds(workout.run), walk: 0 } })
/** From here on you run six minutes or more at a time, so running without walks is a fair choice. */
export const canDropWalks = ({ run }: Workout) => run !== null && run.walk > 0 && run.run >= 360

export const mainSeconds = ({ times, run, walk }: RunPart) => times * (run + walk)
export const runningSeconds = ({ times, run }: RunPart) => times * run

const SECONDS_A_REP = 4
const TO_CHANGE = 15
/** About how long it takes, with its rests. An estimate for planning, never a record. */
export function minutesOf({ run, items }: Workout): number {
  if (run) return Math.round(run.warmUp + mainSeconds(run) / 60 + run.coolDown)
  const seconds = items.reduce((total, { exercise, sets, reps, seconds: hold, rest }) => {
    const once = (hold ?? reps! * (guideOf(exercise).repSeconds ?? SECONDS_A_REP)) * (GUIDES[exercise].eachSide ? 2 : 1)
    return total + sets * once + (sets - 1) * rest + TO_CHANGE
  }, 0)
  return Math.round(seconds / 60)
}

export const setItem = (workout: Workout, index: number, change: Partial<Pick<Item, 'done' | 'version'>>): Workout =>
  ({ ...workout, items: workout.items.map((item, i) => (i === index ? { ...item, ...change } : item)) })
export const doneOf = ({ items }: Workout) => items.filter((item) => item.done).length
/** The same plan with nothing ticked, for another day. */
export const fresh = (workout: Workout): Workout => ({ ...workout, items: workout.items.map((item) => ({ ...item, done: false })) })

const isWhole = (n: unknown, from: number, to: number) => Number.isInteger(n) && (n as number) >= from && (n as number) <= to
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isPace = (p: unknown) => isObject(p) && isWhole(p.from, 60, 3600) && isWhole(p.to, 60, 3600) && (p.from as number) <= (p.to as number) && ['running', 'main', 'whole'].includes(p.about as string) && typeof p.why === 'string' && p.why.length <= 500

/** For a backup file, which anyone can edit. */
export function isWorkout(w: unknown): w is Workout {
  return isObject(w) && typeof w.template === 'string' && Object.hasOwn(TEMPLATES, w.template) && isWhole(w.step, 0, mostStep(w.template as TemplateKey)) && (w.size === 'usual' || w.size === 'lighter') &&
    Array.isArray(w.items) && w.items.length <= 30 && w.items.every((i) => isObject(i) && typeof i.exercise === 'string' && Object.hasOwn(GUIDES, i.exercise) && VERSIONS.includes(i.version as never) && isWhole(i.sets, 1, 20) &&
      (i.reps === null) !== (i.seconds === null) && (i.reps === null || isWhole(i.reps, 1, 200)) && (i.seconds === null || isWhole(i.seconds, 1, 3600)) && isWhole(i.rest, 0, 600) && typeof i.done === 'boolean') &&
    (w.run === null || (isObject(w.run) && isWhole(w.run.warmUp, 0, 60) && isWhole(w.run.coolDown, 0, 60) && isWhole(w.run.times, 1, 60) && isWhole(w.run.run, 1, 36_000) && isWhole(w.run.walk, 0, 3600) &&
      Array.isArray(w.run.effort) && w.run.effort.length === 2 && w.run.effort.every((e) => isWhole(e, 1, 10)) && (w.run.pace === null || isPace(w.run.pace))))
}
export const isWorkoutPlan = (p: unknown): p is WorkoutPlan =>
  isObject(p) && typeof p.template === 'string' && Object.hasOwn(TEMPLATES, p.template) && (p.pacesFrom === null || (typeof p.pacesFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.pacesFrom)))
