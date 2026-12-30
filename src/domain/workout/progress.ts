import type { Activity } from '../activity'
import { addDays, daysUntil, formatDate, type IsoDate } from '../dates'
import { exerciseOf } from '../exercise'
import type { Routine } from '../routine'
import { distanceIn, paceFor, type Kind } from './pace'
import { fresh, growsHarder, isRun, mainSeconds, mostStep, prescribe, runningSeconds, TEMPLATES, type TemplateKey, type Workout, type WorkoutPlan } from './workout'

/** Two sessions in a row that went well, and then a small step. */
export const GOOD_NEEDED = 2
const TOO_LONG_AWAY = 15 // days. After that the next one is a step easier
const REST_AFTER = 2 // days in which something very hard still counts
const PAIN_COUNTS_FOR = 10

const dayOf = (a: Activity) => a.completedOn ?? a.plannedDate
const shortDay = (date: IsoDate) => formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })

export const planOf = (activity: Activity, routines: Routine[]): WorkoutPlan | null =>
  (activity.category !== 'movement' ? null : routines.find((r) => r.id === activity.routineId)?.workout ?? (activity.workout ? { template: activity.workout.template, pacesFrom: null } : null))
/** A teacher decides what happens in it. Cadence only keeps what you write down. */
export const isLedByTeacher = (activity: Activity, routines: Routine[]) => activity.category === 'movement' && activity.tracking === 'class' && planOf(activity, routines) === null

/** What a finished session says about the next one. */
export type Outcome = 'good' | 'hold' | 'back'
export function outcomeOf(a: Activity, template: TemplateKey): { outcome: Outcome; why: string } {
  const most = TEMPLATES[template].effort[1]
  const { effort, pain } = a.log
  if (pain === 'strong') return { outcome: 'back', why: 'Pain made you change or stop.' }
  if (pain === 'mild') return { outcome: 'hold', why: 'You felt some discomfort.' }
  if (a.partial) return { outcome: 'hold', why: 'You did a part of it.' }
  if (effort === undefined) return { outcome: 'hold', why: 'It has no effort yet.' }
  if (effort >= 9) return { outcome: 'back', why: `It felt like ${effort} of 10.` }
  if (effort > most) return { outcome: 'hold', why: `It felt like ${effort} of 10, more than the ${most} it asks for.` }
  if (a.workout?.size === 'lighter') return { outcome: 'hold', why: 'It was the lighter version.' }
  // In strength, a tick is what says that you controlled an exercise to the end. Without it, nothing gets harder.
  if (!isRun(template) && (!a.workout || a.workout.items.some((i) => growsHarder(i.exercise) && !i.done))) return { outcome: 'hold', why: 'Not every exercise was ticked as controlled.' }
  if (a.workout?.items.some((i) => i.version === 'easier' && growsHarder(i.exercise))) return { outcome: 'hold', why: 'You did some exercises in their easier form.' }
  return { outcome: 'good', why: `It went well, at ${effort} of 10.` }
}

export type Progress = { step: number; good: number; last: Activity | null; why: string }

/**
 * Where you are, read from the sessions you really finished, oldest first. Sessions that were missed, skipped or moved are not in it:
 * they never make the next one harder, and nothing is added to make up for them.
 */
export function progressOf(template: TemplateKey, activities: Activity[], routines: Routine[], before: IsoDate): Progress {
  const mine = activities.filter((a) => a.status === 'completed' && dayOf(a) < before && (a.workout?.template ?? planOf(a, routines)?.template) === template)
    .sort((a, b) => dayOf(a).localeCompare(dayOf(b)))
  let [step, good, why, last] = [0, 0, 'This is where everyone starts. If it feels too easy, choose "A step more".', null as Activity | null]
  const rest = (until: IsoDate) => {
    if (last === null) return
    const steps = Math.floor(Math.max(0, daysUntil(until, dayOf(last)) - 1) / TOO_LONG_AWAY)
    if (steps === 0 || step === 0) return
    ;[step, good, why] = [Math.max(0, step - steps), 0, `Your last one was on ${shortDay(dayOf(last))}, so this one is a little easier.`]
  }
  for (const a of mine) {
    rest(dayOf(a))
    if (a.workout) { if (a.workout.step !== step) good = 0; step = a.workout.step } // what you really did, also when you chose it yourself
    const { outcome, why: reason } = outcomeOf(a, template)
    const isTop = step >= mostStep(template)
    if (outcome === 'good') {
      good++
      if (good >= GOOD_NEEDED && !isTop) [step, good, why] = [step + 1, 0, `Your last ${GOOD_NEEDED} went well, so this one is a small step more.`]
      else why = isTop ? `${reason} ${isRun(template) ? 'You are at the longest one.' : 'You are at the last step. From here only the weight grows, a little at a time.'}` : `${reason} One more like that before the next step.`
    } else if (outcome === 'hold') [good, why] = [0, `The same as last time. ${reason}`]
    else [step, good, why] = [Math.max(0, step - 1), 0, `A step back. ${reason}`]
    last = a
  }
  rest(before)
  return { step, good, last, why }
}

export type Caution = { text: string; makesLighter: boolean }
/** What you did around that day. Only what really happened makes a session lighter. What is still planned is only mentioned. */
export function cautionsFor(date: IsoDate, activities: Activity[], routines: Routine[], sameDay: Activity[] = [], self?: string): Caution[] {
  const moves = activities.filter((a) => a.category === 'movement' && a.id !== self)
  const ago = (a: Activity) => daysUntil(date, dayOf(a))
  const done = moves.filter((a) => a.status === 'completed' && ago(a) >= 1)
  const cautions: Caution[] = []
  const hurt = done.filter((a) => a.log.pain === 'strong' && ago(a) <= PAIN_COUNTS_FOR).sort((a, b) => dayOf(b).localeCompare(dayOf(a)))[0]
  if (hurt) cautions.push({ makesLighter: true, text: `You had pain in ${hurt.title} on ${shortDay(dayOf(hurt))}. If it still hurts, rest today. If it does not go away, ask a doctor or a physiotherapist.` })
  const skied = done.filter((a) => exerciseOf(a, routines) === 'skiing' && ago(a) <= REST_AFTER + 1)[0]
  if (skied) cautions.push({ makesLighter: true, text: `You skied on ${shortDay(dayOf(skied))}, so your legs may still be tired.` })
  const hard = done.filter((a) => (a.log.effort ?? 0) >= 8 && ago(a) <= REST_AFTER && a !== skied)[0]
  if (hard) cautions.push({ makesLighter: true, text: `${hard.title} felt like ${hard.log.effort} of 10 on ${shortDay(dayOf(hard))}.` })
  const maybe = moves.filter((a) => a.status === 'open' && exerciseOf(a, routines) === 'skiing' && ago(a) >= 1 && ago(a) <= REST_AFTER + 1)[0]
  if (maybe && !skied) cautions.push({ makesLighter: false, text: `Skiing was planned for ${shortDay(maybe.plannedDate)}. If you went, choose the lighter one.` })
  const later = sameDay.filter((a) => a.id !== self && a.category === 'movement' && a.status !== 'skipped' && a.status !== 'not_completed' && a.status !== 'rescheduled' && (a.plannedMinutes ?? 0) >= 60)[0]
  if (later) cautions.push({ makesLighter: false, text: `${later.title}${later.plannedStart ? ` at ${later.plannedStart}` : ''} is on the same day. Keep something for it.` })
  return cautions
}

export type Prescription = { workout: Workout; why: string; cautions: Caution[]; progress: Progress; missingPace: string; canDoMore: boolean }

const kindOf = (template: TemplateKey): Kind => (template === 'long-run' ? 'long' : 'easy')
/** The target pace of a run, once its plan uses them. */
export function withPace(workout: Workout, plan: WorkoutPlan, date: IsoDate, activities: Activity[], routines: Routine[]): { workout: Workout; missing: string } {
  if (workout.run === null) return { workout, missing: '' }
  if (plan.pacesFrom === null || date < plan.pacesFrom) return { workout: { ...workout, run: { ...workout.run, pace: null } }, missing: '' }
  const { range, missing } = paceFor(kindOf(workout.template), workout.run.walk > 0, date, activities, routines)
  return { workout: { ...workout, run: { ...workout.run, pace: range } }, missing }
}

/**
 * What to do in one session. Once you changed or ticked something, or finished it, the stored version is the one that counts.
 * It never looks at what came after that day, so an old session always shows the plan it had.
 */
export function prescriptionFor(activity: Activity, activities: Activity[], routines: Routine[], sameDay: Activity[] = []): Prescription | null {
  const plan = planOf(activity, routines)
  if (plan === null) return null
  const date = activity.plannedDate
  const others = activities.filter((a) => a.id !== activity.id)
  const progress = progressOf(plan.template, others, routines, date)
  const cautions = cautionsFor(date, others, routines, sameDay, activity.id)
  const isLighter = cautions.some((c) => c.makesLighter)
  const suggested = withPace(prescribe(plan.template, progress.step, isLighter ? 'lighter' : 'usual'), plan, date, others, routines)
  return {
    workout: activity.workout ?? suggested.workout, cautions, progress, missingPace: activity.workout ? '' : suggested.missing,
    why: isLighter ? 'Lighter today, because of what you did before.' : progress.why,
    canDoMore: !isLighter && progress.last?.log.pain !== 'mild' && progress.last?.log.pain !== 'strong' && (progress.last?.log.effort ?? 0) < 9,
  }
}

/**
 * Your history with the workout of every finished session. One marked done from Home, without opening it, has none of its own:
 * it gets the plan of its day, so its walks are known and it counts like the others.
 */
export function withWorkouts(activities: Activity[], routines: Routine[]): Activity[] {
  const known = new Map(activities.map((a) => [a.id, a]))
  const missing = activities.filter((a) => a.status === 'completed' && a.workout === null && planOf(a, routines) !== null).sort((a, b) => dayOf(a).localeCompare(dayOf(b)))
  for (const a of missing) {
    const others = [...known.values()].filter((b) => b.id !== a.id)
    const isLighter = cautionsFor(a.plannedDate, others, routines, [], a.id).some((c) => c.makesLighter)
    const { template } = planOf(a, routines)!
    known.set(a.id, { ...a, workout: prescribe(template, progressOf(template, others, routines, a.plannedDate).step, isLighter ? 'lighter' : 'usual') })
  }
  return [...known.values()]
}

/** The choices you have before a session. None of them is ever made for you. */
export type Change = 'less' | 'usual' | 'repeat' | 'more' | 'no-walks'
export function adapt(change: Change, activity: Activity, { workout, progress }: Prescription, activities: Activity[], routines: Routine[]): Workout {
  const plan = planOf(activity, routines)!
  const others = activities.filter((a) => a.id !== activity.id)
  const paced = (w: Workout) => withPace(w, plan, activity.plannedDate, others, routines).workout
  switch (change) {
    case 'less': return paced(prescribe(plan.template, workout.step, 'lighter'))
    case 'usual': return paced(prescribe(plan.template, progress.step))
    case 'more': return paced(prescribe(plan.template, workout.step + 1))
    case 'repeat': return paced(progress.last?.workout ? fresh(progress.last.workout) : prescribe(plan.template, progress.step))
    case 'no-walks': return paced({ ...workout, run: workout.run && { ...workout.run, times: 1, run: mainSeconds(workout.run), walk: 0 } })
  }
}

/** About how far it takes you, only when the pace is known. */
export function expectedKm({ run }: Workout): { km: [number, number]; of: string } | null {
  if (!run?.pace) return null
  if (run.pace.about === 'whole') return { km: distanceIn((run.warmUp + run.coolDown) * 60 + mainSeconds(run), run.pace), of: 'in the whole session' }
  if (run.pace.about === 'main') return { km: distanceIn(mainSeconds(run), run.pace), of: 'in the main part' }
  return { km: distanceIn(runningSeconds(run), run.pace), of: 'while you run' }
}

/** Two different questions: did you do what you planned, and is something getting better. */
export type Trend = { longest: { km: number; date: IsoDate } | null; easy: { before: number; now: number } | null }
export function trendOf(activities: Activity[], routines: Routine[], today: IsoDate, year: number): Trend {
  const runs = activities.filter((a) => a.status === 'completed' && exerciseOf(a, routines) === 'running').sort((a, b) => dayOf(a).localeCompare(dayOf(b)))
  const long = runs.filter((a) => a.log.distance !== undefined && dayOf(a).startsWith(String(year))).sort((a, b) => b.log.distance! - a.log.distance!)[0]
  // The same kind of session at the same effort, or the comparison says nothing.
  const pace = (a: Activity) => (a.log.distance !== undefined && a.actualMinutes !== null ? (a.actualMinutes * 60) / a.log.distance : null)
  const calm = runs.filter((a) => (a.workout?.template ?? planOf(a, routines)?.template) === 'easy-run' && a.log.effort !== undefined && a.log.effort <= 4 && pace(a) !== null)
  const mean = (list: Activity[]) => Math.round(list.reduce((sum, a) => sum + pace(a)!, 0) / list.length)
  const [now, before] = [calm.filter((a) => dayOf(a) > addDays(today, -28)), calm.filter((a) => dayOf(a) <= addDays(today, -28) && dayOf(a) > addDays(today, -84))]
  return { longest: long ? { km: long.log.distance!, date: dayOf(long) } : null, easy: now.length >= 2 && before.length >= 2 ? { before: mean(before), now: mean(now) } : null }
}
