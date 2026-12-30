import type { Activity } from '../activity'
import { addDays, formatDate, type IsoDate } from '../dates'
import { exerciseOf } from '../exercise'
import type { Routine } from '../routine'
import type { PaceRange, TemplateKey } from './workout'

/**
 * Pace from facts only: races with a distance and a time, and runs you logged. Nothing is assumed when they are missing.
 * A race is an activity like any other, whose log says its official time.
 */
export type Race = { id: string; title: string; date: IsoDate; km: number; seconds: number }

const dayOf = (a: Activity) => a.completedOn ?? a.plannedDate
const isRunning = (a: Activity, routines: Routine[]) => a.status === 'completed' && exerciseOf(a, routines) === 'running'
export const paceOf = (km: number, seconds: number) => Math.round(seconds / km)

export const racesOf = (activities: Activity[], routines: Routine[]): Race[] => activities
  .filter((a) => isRunning(a, routines) && a.log.race !== undefined && a.log.distance !== undefined)
  .map((a) => ({ id: a.id, title: a.title, date: dayOf(a), km: a.log.distance!, seconds: a.log.race! }))
  .sort((a, b) => b.date.localeCompare(a.date))

/** The average of a whole session, with its walks, warm-up and cool-down. null = its distance or its time is missing. */
export const averagePace = (a: Activity): number | null => (a.log.distance !== undefined && a.log.race !== undefined ? paceOf(a.log.distance, a.log.race) : a.log.distance !== undefined && a.actualMinutes !== null ? paceOf(a.log.distance, a.actualMinutes * 60) : null)
export const mainPace = (a: Activity): number | null => (a.log.mainDistance !== undefined && a.log.mainMinutes !== undefined ? paceOf(a.log.mainDistance, a.log.mainMinutes * 60) : null)

/**
 * The formulas of Daniels and Gilbert: how much oxygen a speed asks for, and which part of your maximum you can hold for a time.
 * Together they turn one race into a number that says how fit it showed you to be. Speed is in metres a minute.
 */
const oxygenAt = (speed: number) => -4.6 + 0.182258 * speed + 0.000104 * speed ** 2
const heldFor = (minutes: number) => 0.8 + 0.1894393 * Math.exp(-0.012778 * minutes) + 0.2989558 * Math.exp(-0.1932605 * minutes)
export const fitnessOf = ({ km, seconds }: Pick<Race, 'km' | 'seconds'>) => oxygenAt((km * 1000) / (seconds / 60)) / heldFor(seconds / 60)
const paceAt = (fitness: number, share: number) => {
  const speed = (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (4.6 + fitness * share))) / (2 * 0.000104)
  return 60_000 / speed
}
/** Which part of that fitness each kind of running uses. Easy running is far below a race, on purpose. */
const SHARES = { easy: [0.71, 0.62], long: [0.68, 0.6], faster: [0.88, 0.83] } as const
export type Kind = keyof typeof SHARES

export const DAYS_OF_A_RACE = 183 // an older one says how fit you were, not how fit you are
export const DAYS_OF_TRAINING = 42
export const RUNS_NEEDED = 3
const roundTo5 = (seconds: number) => Math.round(seconds / 5) * 5
export const formatPace = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const day = (date: IsoDate) => formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' })
export function formatTime(seconds: number): string {
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}
/** "52:30" or "1:58:20". null = not a time. */
export function readTime(text: string): number | null {
  const parts = text.trim().split(':')
  if (parts.length < 2 || parts.length > 3 || !parts.every((p, i) => (i === 0 ? /^\d{1,3}$/ : /^\d{2}$/).test(p) && (i === 0 || Number(p) < 60))) return null
  return parts.reduce((total, part) => total * 60 + Number(part), 0)
}

const middle = (values: number[]) => { const s = [...values].sort((a, b) => a - b); const i = s.length >> 1; return s.length % 2 ? s[i]! : (s[i - 1]! + s[i]!) / 2 }
const templateOf = (a: Activity, routines: Routine[]): TemplateKey | null => a.workout?.template ?? routines.find((r) => r.id === a.routineId)?.workout?.template ?? null

type Sample = { a: Activity; pace: number }
type Trained = { samples: Sample[]; about: 'running' | 'main' | 'whole' }
/** Recent runs of one kind that were measured the same way, because an average with walks says nothing about one without them. */
function trainedAt(kind: Kind, hasWalks: boolean, before: IsoDate, activities: Activity[], routines: Routine[]): Trained {
  const [low, high] = kind === 'faster' ? [6, 8] : [1, kind === 'long' ? 5 : 4]
  const recent = activities.filter((a) => isRunning(a, routines) && a.log.race === undefined && dayOf(a) < before && dayOf(a) >= addDays(before, -DAYS_OF_TRAINING) &&
    a.log.effort !== undefined && a.log.effort >= low && a.log.effort <= high && a.log.pain !== 'strong' && a.log.pain !== 'mild')
  const alike = recent.filter((a) => (a.workout?.run ? a.workout.run.walk > 0 : false) === hasWalks)
  const read = (pace: (a: Activity) => number | null, list: Activity[]): Sample[] => list.flatMap((a) => { const p = pace(a); return p === null ? [] : [{ a, pace: p }] })
  const own = (samples: Sample[]) => { const same = samples.filter(({ a }) => templateOf(a, routines) === `${kind}-run`); return same.length >= RUNS_NEEDED ? same : samples }
  const main = own(read(mainPace, alike))
  const whole = own(read(averagePace, alike))
  return main.length >= RUNS_NEEDED || main.length >= whole.length ? { samples: main, about: hasWalks ? 'main' : 'running' } : { samples: whole, about: 'whole' }
}

export type PaceAnswer = { range: PaceRange | null; missing: string }

/**
 * The range for one kind of run, and how it was worked out. When a race and your training disagree, the slower one wins:
 * a race shows what you can do once, and an easy run has to be easy.
 */
export function paceFor(kind: Kind, hasWalks: boolean, date: IsoDate, activities: Activity[], routines: Routine[]): PaceAnswer {
  const races = racesOf(activities, routines).filter((r) => r.date < date)
  const race = races.find((r) => r.date >= addDays(date, -DAYS_OF_A_RACE))
  const { samples, about } = trainedAt(kind, hasWalks, date, activities, routines)
  const fromRace = race && SHARES[kind].map((share) => roundTo5(paceAt(fitnessOf(race), share))) as [number, number] | undefined
  const raceWhy = race && `${race.title}, ${race.km} km in ${formatTime(race.seconds)} on ${day(race.date)}`
  const share = `${Math.round(SHARES[kind][1] * 100)} to ${Math.round(SHARES[kind][0] * 100)}%`
  if (samples.length >= RUNS_NEEDED) {
    const centre = middle(samples.map((s) => s.pace))
    const [quick, slow] = kind === 'faster' ? [0.98, 1.02] : [0.97, 1.05]
    const mine: [number, number] = [roundTo5(centre * quick), roundTo5(centre * slow)]
    const trainingWhy = `The middle of your last ${samples.length} ${kind === 'faster' ? 'quicker' : 'comfortable'} runs is ${formatPace(Math.round(centre))} per km`
    // A race only speaks about running, so it cannot be compared with an average that includes walking.
    if (fromRace && about === 'running' && fromRace[0] > mine[0]) return { range: { from: fromRace[0], to: Math.max(fromRace[1], mine[1]), about, why: `${trainingWhy}. ${raceWhy} suggests a little slower, so that limit is used.` }, missing: '' }
    return { range: { from: mine[0], to: mine[1], about, why: `${trainingWhy}, so the range goes from a little quicker to a little slower.${fromRace && about === 'running' ? ` ${raceWhy} allows more, but your training decides.` : ''}` }, missing: '' }
  }
  if (fromRace) return { range: { from: fromRace[0], to: fromRace[1], about: 'running', why: `${raceWhy}. ${kind === 'faster' ? 'Faster efforts use' : 'This run uses'} ${share} of the fitness that it shows, so it is ${kind === 'faster' ? 'close to' : 'much slower than'} your race pace.` }, missing: '' }
  const [old] = races
  const need = RUNS_NEEDED - samples.length
  const oldNote = old ? ` ${old.title} was on ${day(old.date)}: too long ago to say how fit you are now.` : ''
  if (kind === 'faster') return { range: null, missing: `It needs a race from the last six months, with its distance and time, or ${RUNS_NEEDED} runs at effort 6 to 8.${oldNote}` }
  return { range: null, missing: `It needs ${need} more ${need === 1 ? 'run' : 'runs'} with distance, time and an effort of ${kind === 'long' ? 5 : 4} or less${hasWalks ? '' : ', without walks'}, or a race from the last six months.${oldNote}` }
}

/** How far a time takes you inside a range of paces. */
export const distanceIn = (seconds: number, { from, to }: PaceRange): [number, number] => [Math.round((seconds / to) * 10) / 10, Math.round((seconds / from) * 10) / 10]
