import { restsWhenSick, type Movement } from './exercise'
import { assertMinutes, type Activity, type Category, type Commitment } from './activity'
import { addDays, datesBetween, daysUntil, weekdayOf, weekOf, type IsoDate, type IsoTime } from './dates'
import { isSame, type Stamped } from './stamp'
import { assertPeriod, overlaps } from './period'
import type { Tracking } from './tracking'
import type { WorkoutPlan } from './workout/workout'

export const MODES = ['work', 'school', 'vacation'] as const
export type Mode = (typeof MODES)[number]
/** Being sick is never part of a usual week, and no routine or goal is made for it. It only happens to a day. */
export const DAY_KINDS = [...MODES, 'sick'] as const
export type DayKind = (typeof DAY_KINDS)[number]
/** The mode of each day that has one. Most days may have none. */
export type DayModes = Record<IsoDate, DayKind>

export const PRIORITIES = ['high', 'normal', 'low'] as const
export type Priority = (typeof PRIORITIES)[number]

/** Days on which it did not run. They never count as missed. `to` is the last one, null = still paused. */
export type Pause = { from: IsoDate; to: IsoDate | null }

/** Another version for one kind of day, such as a shorter one on vacation. What is missing stays as usual. */
export type Variant = { title?: string; start?: IsoTime | null; minutes?: number | null }

/** A pattern, such as "every Tuesday at 07:00". It is a rule, not a list of activities. */
export type Routine = Stamped & {
  id: string
  title: string
  category: Category
  exercise: Movement | null // only for movement. null = not said
  note: string
  weekdays: number[] // 1 = Monday … 7 = Sunday. All seven when it repeats by days
  everyWeeks: number // 1 = every week, 2 = every other week, counted from the week of startsOn
  everyDays: number | null // 3 = every third day from startsOn, whatever the day of the week is
  monthWeek: number | null // 2 = only the second of its weekdays in each month, 5 = the last one. null = every week
  start: IsoTime | null // null = any time
  latest: IsoTime | null // with a start: any moment between the two is fine
  minutes: number | null
  byWeek: boolean // once in each week, on any day: a task of the week, without hours
  steps: string[] // what to do in each of those weeks, in this order and then again from the first. None = the same every week
  startsOn: IsoDate
  endsOn: IsoDate | null // last day included, null = no end
  modes: Mode[] // the kinds of day it belongs to
  variants: Partial<Record<Mode, Variant>>
  commitment: Exclude<Commitment, 'class'> // how firm its sessions are
  placeId: string | null // one of your places, whose way there and back is kept free
  annualGoalIds: string[] // the goals of the year that it helps with
  goalId: string | null // the weekly goal its time counts for
  priority: Priority
  remindMinutes: number | null // how long before it starts Cadence tells you, while it is open
  tracking: Tracking // what to write down after each session
  workout: WorkoutPlan | null // what to do in each session. null = you or your teacher decide
  proposed: boolean // waiting for your approval. Until then it is not in any plan
  pauses: Pause[]
  archivedOn: IsoDate | null // it stopped that day. Its history stays
  seriesId: string | null // the first routine it continues, when you changed "this and the following ones"
}

/** What you fill in. The rest changes only by pausing, archiving, approving and so on. */
export type RoutineInput = Omit<Routine, 'id' | 'stamp' | 'proposed' | 'pauses' | 'archivedOn' | 'seriesId' | 'exercise' | 'workout' | 'byWeek' | 'steps'> & { exercise?: Movement | null; workout?: WorkoutPlan | null; byWeek?: boolean; steps?: string[] }
export const LONGEST_INTERVAL = 90
export const MOST_STEPS = 53
export const LONGEST_STEP = 200

/** 'fixed' = always at that time. 'flexible' = Cadence suggests one inside its window. 'any' = a reminder of the day. 'week' = a task of the week. */
export type Timing = 'fixed' | 'flexible' | 'any' | 'week'
export const timingOf = ({ start, latest, byWeek }: Pick<Routine, 'start' | 'latest' | 'byWeek'>): Timing => (byWeek ? 'week' : start === null ? 'any' : latest === null ? 'fixed' : 'flexible')
/** Without a window and a duration, Cadence cannot suggest a time, and it never guesses them. */
export const canBeSuggested = (r: Routine) => timingOf(r) === 'flexible' && r.minutes !== null

export function createRoutine(input: RoutineInput): Routine {
  return { ...cleanRoutine(input), id: crypto.randomUUID(), proposed: false, pauses: [], archivedOn: null, seriesId: null }
}

export function editRoutine(routine: Routine, input: RoutineInput): Routine {
  return { ...routine, ...cleanRoutine(input) }
}

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7]

function cleanRoutine(typed: RoutineInput): RoutineInput & Pick<Routine, 'exercise' | 'workout' | 'byWeek' | 'steps'> {
  const byWeek = typed.byWeek ?? false
  // A task of the week has no day and no hours, so nothing can be left over from before.
  const input = byWeek ? { ...typed, weekdays: EVERY_DAY, start: null, latest: null, everyDays: null, monthWeek: null, variants: {}, remindMinutes: null } : typed
  const steps = byWeek ? (typed.steps ?? []).map((s) => s.trim()).filter((s) => s !== '') : []
  if (steps.length > MOST_STEPS || steps.some((s) => s.length > LONGEST_STEP)) throw new Error(`Write at most ${MOST_STEPS} lines, of up to ${LONGEST_STEP} letters.`)
  if (byWeek && input.tracking === 'course') throw new Error('A course needs its own day and time.')
  const title = input.title.trim()
  if (title === '') throw new Error('Give the routine a name.')
  if (input.weekdays.length === 0) throw new Error('Pick at least one day of the week.')
  if (input.modes.length === 0) throw new Error('Pick at least one kind of day.')
  if (!Number.isInteger(input.everyWeeks) || input.everyWeeks < 1 || input.everyWeeks > 8) throw new Error('Choose how often it repeats.')
  if (input.everyDays !== null && (!Number.isInteger(input.everyDays) || input.everyDays < 2 || input.everyDays > LONGEST_INTERVAL)) throw new Error(`Repeat it every 2 to ${LONGEST_INTERVAL} days.`)
  if (input.monthWeek !== null && (![1, 2, 3, 4, 5].includes(input.monthWeek) || input.everyWeeks !== 1 || input.everyDays !== null)) throw new Error('Choose which week of the month it is.')
  if (input.latest !== null && (input.start === null || input.latest <= input.start)) throw new Error('The time window needs a start, and an end that comes later.')
  if (input.minutes !== null) assertMinutes(input.minutes)
  assertPeriod(input)
  const variants: Routine['variants'] = {}
  for (const mode of input.modes) {
    const { title: other, start, minutes } = input.variants[mode] ?? {}
    if (minutes != null) assertMinutes(minutes)
    const variant: Variant = { ...(other?.trim() && other.trim() !== title ? { title: other.trim() } : {}), ...(start !== undefined && start !== input.start ? { start } : {}), ...(minutes !== undefined && minutes !== input.minutes ? { minutes } : {}) }
    if (Object.keys(variant).length > 0) variants[mode] = variant
  }
  return { ...input, byWeek, steps, title, exercise: input.category === 'movement' ? input.exercise ?? null : null, workout: input.category === 'movement' ? input.workout ?? null : null, note: input.note.trim(), weekdays: [...input.weekdays].sort(), variants }
}

/** Is it the second Friday, for example? 5 = the last one of the month. */
const isTurnOfMonth = (date: IsoDate, turn: number) => (turn === 5 ? addDays(date, 7).slice(0, 7) !== date.slice(0, 7) : Math.ceil(Number(date.slice(8)) / 7) === turn)

/** Something firm of your own, such as an evening with friends. It is a plan to keep free, not a habit to keep up with. */
export const isPersonalPlan = (r: Pick<Routine, 'category' | 'commitment'>) => r.category === 'personal' && r.commitment !== 'flexible'

/** A day without a mode shows every routine: missing information never hides your plan. A sick day has those of a vacation, without the exercise. */
export function runsOn(routine: Routine, date: IsoDate, mode: DayKind | undefined): boolean {
  return (
    !routine.proposed &&
    overlaps(routine, date, date) &&
    (routine.archivedOn === null || date < routine.archivedOn) &&
    !routine.pauses.some((pause) => date >= pause.from && (pause.to === null || date <= pause.to)) &&
    (routine.everyDays !== null
      ? daysUntil(date, routine.startsOn) % routine.everyDays === 0
      : routine.weekdays.includes(weekdayOf(date)) && (routine.monthWeek === null || isTurnOfMonth(date, routine.monthWeek))) &&
    (routine.everyDays !== null || routine.everyWeeks === 1 || daysUntil(weekOf(date)[0]!, weekOf(routine.startsOn)[0]!) % (7 * routine.everyWeeks) === 0) &&
    (mode === undefined || (mode === 'sick' ? routine.modes.includes('vacation') && !restsWhenSick(routine.category, routine.exercise) : routine.modes.includes(mode)))
  )
}

/**
 * Works out the activities that routines suggest between two dates.
 * They are calculated each time and stored only once you record something about them.
 * A day that already has a stored version is left out, so nothing appears twice.
 */
export function suggestActivities(
  routines: Routine[], modes: DayModes, stored: Activity[], from: IsoDate, to: IsoDate, isRelaxed: (date: IsoDate) => boolean = () => false,
): Activity[] {
  // A series counts as one routine, so a day you changed by hand is not suggested again by the part that continues it.
  const series = new Map(routines.map((r) => [r.id, seriesOf(r)]))
  const recorded = new Set(stored.map((a) => occurrenceKey(series.get(a.routineId ?? '') ?? a.routineId, a.routineDate)))
  const tasks = routines.filter((r) => r.byWeek)
  return datesBetween(from, to).flatMap((date) => [
    ...routines
      .filter((r) => !r.byWeek && runsOn(r, date, modes[date]) && !recorded.has(occurrenceKey(seriesOf(r), date)))
      .map((r) => suggestion(r, date, modes[date], isRelaxed(date))),
    ...(tasks.length > 0 && weekdayOf(date) === 1 ? tasksOfWeek(tasks, date, modes, isRelaxed).filter((a) => !recorded.has(occurrenceKey(series.get(a.routineId!)!, date))) : []),
  ])
}

/** One for each routine, however many of its parts meet in that week, and only if the week has a day that it is for. */
function tasksOfWeek(tasks: Routine[], monday: IsoDate, modes: DayModes, isRelaxed: (date: IsoDate) => boolean): Activity[] {
  const week = weekOf(monday)
  const once = new Map<string, Routine>()
  for (const r of [...tasks].sort((a, b) => a.startsOn.localeCompare(b.startsOn))) if (!once.has(seriesOf(r)) && week.some((date) => runsOn(r, date, modes[date]))) once.set(seriesOf(r), r)
  return [...once.values()].map((r) => suggestion(r, monday, undefined, r.priority === 'low' || week.every(isRelaxed))) // "if there is time" is never missed
}

/** How many weeks into its list of steps a week is. */
const stepAt = ({ steps, startsOn, everyWeeks }: Routine, monday: IsoDate) => (steps.length === 0 ? 0 : Math.max(0, Math.floor(daysUntil(monday, weekOf(startsOn)[0]!) / 7 / everyWeeks)) % steps.length)

const occurrenceKey = (routineId: string | null, date: IsoDate | null) => `${routineId} ${date}`

export function suggestion(routine: Routine, date: IsoDate, mode?: DayKind, optional = false): Activity {
  const variant = (mode && mode !== 'sick' && routine.variants[mode]) || {}
  const start = variant.start === undefined ? routine.start : variant.start
  return {
    id: occurrenceId(routine.id, date),
    title: variant.title ?? routine.title,
    category: routine.category,
    exercise: routine.exercise,
    note: routine.byWeek ? routine.steps[stepAt(routine, date)] ?? routine.note : routine.note,
    origin: 'planned',
    plannedDate: date,
    plannedStart: start,
    byWeek: routine.byWeek,
    plannedLatest: routine.latest !== null && start !== null && start < routine.latest ? routine.latest : null,
    plannedMinutes: variant.minutes === undefined ? routine.minutes : variant.minutes,
    commitment: routine.commitment,
    optional,
    excused: false,
    status: 'open',
    actualMinutes: null,
    completedAt: null,
    completedOn: null,
    partial: false,
    tracking: routine.tracking,
    log: {},
    workout: null,
    movedToDate: null,
    movedFromId: null,
    routineId: routine.id,
    routineDate: date,
    goalId: routine.goalId,
    annualGoalIds: [],
  }
}

/**
 * The same routine on the same day always gets the same id. If you tap Done on your phone
 * and on your computer, both write to one record instead of creating two.
 */
function occurrenceId(routineId: string, date: IsoDate): string {
  return `${routineId.slice(0, 24)}0000${date.replaceAll('-', '')}`
}

/**
 * The days before today that follow the routine but have no record yet.
 * Store these before changing a routine, so the change never rewrites the past.
 */
export function pastToKeep(routine: Routine, modes: DayModes, stored: Activity[], today: IsoDate, isRelaxed?: (date: IsoDate) => boolean): Activity[] {
  // A week that is not over is not past yet.
  return suggestActivities([routine], modes, stored, routine.byWeek ? weekOf(routine.startsOn)[0]! : routine.startsOn, addDays(today, -1), isRelaxed).filter((a) => !a.byWeek || addDays(a.plannedDate, 6) < today)
}

/** The first routine of a series. It stays the same whatever changes later. */
export const seriesOf = (routine: Routine) => routine.seriesId ?? routine.id

/** The parts of one routine, oldest first. There is more than one only after changing "this and the following ones". */
export type Series = { id: string; parts: Routine[]; current: Routine; next: Routine | null }

export function seriesList(routines: Routine[], today: IsoDate): Series[] {
  const groups = new Map<string, Routine[]>()
  for (const routine of routines) groups.set(seriesOf(routine), [...(groups.get(seriesOf(routine)) ?? []), routine])
  return [...groups].map(([id, group]) => {
    const parts = group.sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    const current = parts.findLast((r) => r.startsOn <= today) ?? parts[0]!
    return { id, parts, current, next: parts[parts.indexOf(current) + 1] ?? null }
  })
}

export type RoutineState = 'proposed' | 'active' | 'paused' | 'archived'
export function stateOf({ current, next }: Series, today: IsoDate): RoutineState {
  if (current.proposed) return 'proposed'
  if (current.archivedOn !== null || (current.endsOn !== null && current.endsOn < today && next === null)) return 'archived'
  return current.pauses.some((pause) => pause.to === null) ? 'paused' : 'active'
}

/** The parts that still have days to come. A change to the whole routine applies to each of them. */
const living = ({ parts }: Series, today: IsoDate) => parts.filter((r) => r.endsOn === null || r.endsOn >= today)

export const pause = (series: Series, today: IsoDate): Routine[] =>
  living(series, today).map((r) => ({ ...r, pauses: [...r.pauses, { from: today, to: null }] }))

export const archive = (series: Series, today: IsoDate): Routine[] => living(series, today).map((r) => ({ ...r, archivedOn: today }))

/** Starts again today, after a pause, an archive or its last day. The days in between are a pause, so they are not missed sessions. */
export function reactivate(series: Series, today: IsoDate): Routine[] {
  const yesterday = addDays(today, -1)
  const again = living(series, today)
  return (again.length > 0 ? again : [series.parts.at(-1)!]).map((r) => {
    const hasEnded = r.endsOn !== null && r.endsOn < today
    const stoppedOn = r.archivedOn ?? (hasEnded ? addDays(r.endsOn!, 1) : null)
    const pauses = [...r.pauses.map((p) => ({ ...p, to: p.to ?? yesterday })), ...(stoppedOn === null ? [] : [{ from: stoppedOn, to: yesterday }])]
    return { ...r, archivedOn: null, endsOn: hasEnded ? null : r.endsOn, pauses: pauses.filter((p) => p.from <= p.to) }
  })
}

/** A proposal becomes a real routine from today on. */
export const approve = (routine: Routine, today: IsoDate): Routine => ({ ...routine, proposed: false, startsOn: routine.startsOn < today ? today : routine.startsOn })

/** Changes the whole routine. Store `pastToKeep` first: what already happened stays as it was. */
export function changeAll(series: Series, input: RoutineInput, today: IsoDate): Routine[] {
  const parts = living(series, today)
  if (parts.length < 2) return [editRoutine(parts[0] ?? series.current, input)]
  // The form shows one part. What you did not touch there stays as each of the others has it.
  const was = inputOf(series.current)
  const { startsOn, endsOn, ...patch } = Object.fromEntries(Object.entries(input).filter(([field, value]) => !isSame(value ?? null, was[field as keyof RoutineInput] ?? null))) as Partial<RoutineInput>
  return parts.map((r, i) => editRoutine(r, { ...inputOf(r), ...patch, ...(startsOn !== undefined && i === 0 ? { startsOn } : {}), ...(endsOn !== undefined && i === parts.length - 1 ? { endsOn } : {}) }))
}

/** What changes in every session. `mode` = the kind of day it was changed on: when those days have their own version, it changes there. */
export type SeriesPatch = Partial<Pick<RoutineInput, 'title' | 'category' | 'exercise' | 'note' | 'goalId' | 'commitment' | 'minutes' | 'start' | 'weekdays'>>
function withPatch(routine: Routine, { title, start, minutes, ...rest }: SeriesPatch, mode: DayKind | undefined): RoutineInput {
  const input = inputOf(routine)
  const own = mode && mode !== 'sick' ? input.variants[mode] : undefined
  const change = { ...(title === undefined ? {} : { title }), ...(start === undefined ? {} : { start }), ...(minutes === undefined ? {} : { minutes }) }
  const inVariant = Object.fromEntries(Object.entries(change).filter(([field]) => own?.[field as keyof Variant] !== undefined))
  const usual = Object.fromEntries(Object.entries(change).filter(([field]) => !(field in inVariant)))
  return { ...input, ...rest, ...usual, ...('start' in usual ? { latest: null } : {}), ...(Object.keys(inVariant).length > 0 ? { variants: { ...input.variants, [mode!]: { ...own, ...inVariant } } } : {}) }
}

export type SeriesScope = 'following' | 'all'
/** This and every later session, or the whole series from today on. Every part that is still to come changes, and keeps what is its own. */
export function changeSeries(series: Series, patch: SeriesPatch, scope: SeriesScope, part: Routine, from: IsoDate, mode: DayKind | undefined, today: IsoDate): Routine[] {
  if (scope === 'all') return living(series, today).map((r) => editRoutine(r, withPatch(r, patch, mode)))
  const later = series.parts.filter((r) => r.startsOn > part.startsOn)
  return [...changeFrom(part, withPatch(part, patch, mode), from), ...later.map((r) => editRoutine(r, withPatch(r, patch, mode)))]
}

/**
 * Changes one day and every day after it. The routine ends the day before, and a new one continues it,
 * so the days before keep their own plan. Days that you recorded or changed by hand stay as they are.
 */
export function changeFrom(routine: Routine, input: RoutineInput, from: IsoDate): Routine[] {
  if (routine.byWeek) from = weekOf(from)[0]!
  if (from <= routine.startsOn) return [editRoutine(routine, input)]
  const at = stepAt(routine, from)
  const steps = routine.byWeek && isSame(input.steps ?? [], routine.steps) ? [...routine.steps.slice(at), ...routine.steps.slice(0, at)] : input.steps // its list goes on where it was
  const next = editRoutine(routine, { ...input, steps, startsOn: from })
  return [{ ...routine, endsOn: addDays(from, -1) }, { ...next, id: crypto.randomUUID(), seriesId: seriesOf(routine) }]
}

/** What the form starts from. */
export const inputOf = ({ id: _, stamp: ______, proposed: __, pauses: ___, archivedOn: ____, seriesId: _____, ...input }: Routine): RoutineInput => input

/** Every part of the routine that this one belongs to, so its history is read as one. */
export function idsOf(routineId: string, routines: Routine[]): string[] {
  const routine = routines.find((r) => r.id === routineId)
  return routine ? routines.filter((r) => seriesOf(r) === seriesOf(routine)).map((r) => r.id) : [routineId]
}

/**
 * Days ahead that are stored but say exactly what the routine says, for example after an Undo.
 * They are not changes of yours, so they follow the routine when it changes.
 */
export function untouched(routine: Routine, stored: Activity[], from: IsoDate): Activity[] {
  return stored.filter((a) => {
    if (a.routineId !== routine.id || a.routineDate === null || a.routineDate < from || a.status !== 'open' || a.workout !== null || a.byWeek !== routine.byWeek) return false
    // The day may have had another version of it, or another moment inside its window.
    return [undefined, ...MODES].some((mode) => {
      const original = suggestion(routine, a.routineDate!, mode)
      const isInWindow = original.plannedLatest !== null && a.plannedStart !== null && a.plannedStart >= original.plannedStart! && a.plannedStart <= original.plannedLatest && a.plannedLatest === original.plannedLatest // without it, you accepted that time
      return (isInWindow || (a.plannedStart === original.plannedStart && a.plannedLatest === original.plannedLatest)) &&
        (['title', 'category', 'note', 'plannedDate', 'plannedMinutes', 'goalId', 'commitment'] as const).every((field) => a[field] === original[field]) &&
        (a.exercise === null || a.exercise === original.exercise) // the kind may have been said later
    })
  })
}
