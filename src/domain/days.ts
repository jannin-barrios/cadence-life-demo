import { isForWeek, isSuggested, type Activity } from './activity'
import { datesBetween, weekdayOf, weekOf, type IsoDate, type IsoTime } from './dates'
import { runsOn, suggestActivities, type DayKind, type DayModes, type Mode, type Routine } from './routine'
import type { Stamped } from './stamp'
import { minuteOf } from './timeline'

/**
 * What kind of day it is, and which hours that leaves free.
 *  - Work has fixed hours, from your settings.
 *  - School has none. Its hours are the classes on that date: written down here. Without classes, they are unknown, which is not the same as free.
 *  - Vacation has no busy hours, and its routines are optional.
 *  - A sick day is the same, and exercise waits too: it is excused, never missed.
 */

/** One day that you chose yourself. It wins over your usual week. 'none' = no kind of day at all. */
export type DayMark = Stamped & {
  mode: DayKind | 'none'
  /** Set when a day was changed after it was over: its routines are still counted by the kind of day it had. null = by its mode. */
  countsAs: DayKind | 'none' | null
  /** A routine without a record is not missed. Off for days that ended before this rule existed, so old numbers stay as they were. */
  relaxed: boolean
  /** What the day is for, such as "Coast weekend". */
  label?: string
  /** Set for a day that is not all of one kind. Then they say its hours, instead of the usual ones. */
  parts?: DayPart[]
}
/**
 * A stretch of a mixed day: work, a journey, or away from home. `null` = from the beginning, or until the end.
 * While one is not confirmed, the hours of the day are not known, and Cadence suggests nothing on it.
 */
export type DayPart = { kind: (typeof PART_KINDS)[number]; from: IsoTime | null; to: IsoTime | null; isConfirmed: boolean }
export const PART_KINDS = ['work', 'travel', 'away'] as const
export const MOST_PARTS = 8
export const LONGEST_LABEL = 60

/** In order, and without two at the same time. */
export function cleanParts(parts: DayPart[]): DayPart[] {
  if (parts.length > MOST_PARTS) throw new Error(`A day has at most ${MOST_PARTS} parts.`)
  const sorted = [...parts].sort((a, b) => (a.from ?? '').localeCompare(b.from ?? ''))
  if (sorted.some((p) => p.from !== null && p.to !== null && p.to <= p.from)) throw new Error('Each part of the day ends after it starts.')
  if (sorted.some((p, i) => i > 0 && (sorted[i - 1]!.to ?? '24:00') > (p.from ?? '00:00'))) throw new Error('Two parts of the day are at the same time.')
  return sorted
}

export type DayMarks = Record<IsoDate, DayMark>

/** Seven kinds of day, Monday first. A new version starts on `from`, so changing your week never changes the past. */
export type UsualWeek = { from: IsoDate; days: (Mode | null)[] }

/** Somewhere you go besides work and school. The way back takes the same. */
export type Place = { id: string; name: string; minutes: number }

export type DaySettings = Stamped & {
  weeks: UsualWeek[]
  workStart: IsoTime
  workEnd: IsoTime
  workCommute: number // minutes, each way
  schoolCommute: number // before the first class and after the last one
  classBreak: number // kept free around each class
  mealStart: IsoTime | null // kept free when Cadence looks for a moment
  mealEnd: IsoTime | null
  places: Place[]
}
export const NO_DAY_SETTINGS: DaySettings = { weeks: [], workStart: '08:00', workEnd: '16:00', workCommute: 0, schoolCommute: 0, classBreak: 15, mealStart: '12:30', mealEnd: '13:30', places: [] }

export function cleanDaySettings(s: DaySettings): DaySettings {
  if (s.workEnd <= s.workStart) throw new Error('Work must end after it starts.')
  if ((s.mealStart === null) !== (s.mealEnd === null)) throw new Error('Give the meal a start and an end, or leave both empty.')
  if (s.mealStart !== null && s.mealEnd! <= s.mealStart) throw new Error('The meal must end after it starts.')
  for (const minutes of [s.workCommute, s.schoolCommute, s.classBreak, ...s.places.map((p) => p.minutes)]) if (!Number.isInteger(minutes) || minutes < 0 || minutes > 240) throw new Error('Travel and breaks go from 0 to 240 minutes.')
  if (s.places.length > 20 || s.places.some((p) => p.name.trim() === '')) throw new Error('Give each place a name.')
  return s
}

/** The usual week from a day on. The versions before it stay, for the days they were true for. */
export function withUsualWeek(settings: DaySettings, days: (Mode | null)[], from: IsoDate): DaySettings {
  return { ...settings, weeks: [...settings.weeks.filter((week) => week.from < from), { from, days }] }
}
export const usualWeekOn = ({ weeks }: DaySettings, date: IsoDate): UsualWeek | undefined => weeks.filter((week) => week.from <= date).sort((a, b) => a.from.localeCompare(b.from)).at(-1)

/** Your marks and your settings, ready to answer questions about any day. */
export type Days = {
  marks: DayMarks
  settings: DaySettings
  /** Your usual week. */
  usualOn: (date: IsoDate) => Mode | undefined
  modeOn: (date: IsoDate) => DayKind | undefined
  /** The kind of day that decides its routines. The same as modeOn, except in days changed after they were over. */
  countedOn: (date: IsoDate) => DayKind | undefined
  isRelaxed: (date: IsoDate) => boolean
  /** The parts of a mixed day. Most days have none. */
  partsOn: (date: IsoDate) => DayPart[]
  routines: Routine[]
  /** Where an activity happens, when its routine has a place. */
  placeOf: (activity: Activity) => Place | undefined
}

const known = <Kind extends DayKind>(mode: Kind | 'none' | null | undefined): Kind | undefined => (mode === 'none' || mode == null ? undefined : mode)

export function readDays(marks: DayMarks, settings: DaySettings, routines: Routine[] = []): Days {
  const places = new Map(routines.map((r) => [r.id, settings.places.find((p) => p.id === r.placeId)]))
  const usualOn = (date: IsoDate) => known(usualWeekOn(settings, date)?.days[weekdayOf(date) - 1])
  const modeOn = (date: IsoDate) => (marks[date] ? known(marks[date].mode) : usualOn(date))
  const countedOn = (date: IsoDate) => (marks[date] ? known(marks[date].countsAs ?? marks[date].mode) : usualOn(date))
  return { marks, settings, usualOn, modeOn, countedOn, routines, partsOn: (date) => marks[date]?.parts ?? [], placeOf: (a) => (a.routineId === null ? undefined : places.get(a.routineId)), isRelaxed: (date) => (countedOn(date) === 'vacation' || countedOn(date) === 'sick') && (marks[date]?.relaxed ?? true) }
}
export const NO_DAYS = readDays({}, NO_DAY_SETTINGS)

export const mapDays = (from: IsoDate, to: IsoDate, read: (date: IsoDate) => DayKind | undefined): DayModes =>
  Object.fromEntries(datesBetween(from, to).flatMap((date) => { const mode = read(date); return mode ? [[date, mode]] : [] }))

export type Block = { from: number; to: number; why: 'work' | 'class' | 'event' | 'travel' | 'break' | 'meal' | 'away'; title: string; place?: true; route?: string } // route = which way: 'work', 'school' or the id of a place, place = travel to one of your places or on a trip, which is never a guess
/** The hours of a day that are taken before anything flexible. `isKnown` is false on a school day without classes, and while the times of a trip are not confirmed. */
export type Shape = { mode: DayKind | undefined; blocks: Block[]; isKnown: boolean; /** Each journey by itself, before those that touch become one. */ trips: Block[] }

const isClass = (a: Activity) => a.commitment === 'class' && a.plannedStart !== null && a.plannedMinutes !== null
export const classesOn = (date: IsoDate, activities: Activity[]) =>
  activities.filter((a) => isClass(a) && a.plannedDate === date && (a.status === 'open' || a.status === 'completed')).sort((a, b) => a.plannedStart!.localeCompare(b.plannedStart!))

export function shapeOf(date: IsoDate, days: Days, activities: Activity[]): Shape {
  const { settings: s } = days
  const mode = days.modeOn(date)
  const blocks: Block[] = []
  const add = (why: Block['why'], title: string, from: number, to: number, route?: string) => { if (to > from) blocks.push({ why, title, from: Math.max(0, from), to: Math.min(24 * 60, to), ...(route ? { route } : {}) }) }
  const hasClasses = mode === 'school' || mode === undefined
  const classes = !hasClasses ? [] : classesOn(date, activities).map((a) => ({ title: a.title, from: minuteOf(a.plannedStart!), to: minuteOf(a.plannedStart!) + a.plannedMinutes! })).sort((a, b) => a.from - b.from)
  // A weekday that you said nothing about may be a working day. This only affects suggestions.
  const parts = days.partsOn(date)
  const mayWork = parts.length === 0 && (mode === 'work' || (mode === undefined && classes.length === 0 && weekdayOf(date) <= 5))

  if (mayWork) {
    const [from, to] = [minuteOf(s.workStart), minuteOf(s.workEnd)]
    add('travel', 'Travel to work', from - s.workCommute, from, 'work')
    add('work', 'Work', from, to)
    add('travel', 'Travel from work', to, to + s.workCommute, 'work')
  }
  for (const part of parts) {
    if (part.from === null && part.to === null && !part.isConfirmed) continue // nothing is known about it yet
    const isWork = part.kind === 'work'
    const [from, to] = [minuteOf(part.from ?? (isWork ? s.workStart : '00:00')), part.to === null && !isWork ? 24 * 60 : minuteOf(part.to ?? s.workEnd)]
    const name = days.marks[date]?.label || 'Trip'
    if (part.kind === 'away') add('away', name, from, to)
    else if (part.kind === 'travel') blocks.push({ why: 'travel', title: `Journey: ${name}`, from, to, place: true })
    else {
      add('travel', 'Travel to work', from - s.workCommute, from, 'work')
      add('work', 'Work', from, to)
      // When the trip starts right after work, nobody goes home first.
      if (!parts.some((p) => p !== part && p.from !== null && minuteOf(p.from) >= to && minuteOf(p.from) < to + s.workCommute)) add('travel', 'Travel from work', to, to + s.workCommute, 'work')
    }
  }
  if (classes.length > 0) {
    const [first, last] = [classes[0]!.from, Math.max(...classes.map((c) => c.to))]
    add('travel', 'Travel to school', first - s.schoolCommute, first, 'school')
    for (const c of classes) {
      add('class', c.title, c.from, c.to)
      if (c.from > first) add('break', 'Break', c.from - s.classBreak, c.from)
      if (c.to < last) add('break', 'Break', c.to, c.to + s.classBreak)
    }
    add('travel', 'Travel from school', last, last + s.schoolCommute, 'school')
  }
  blocks.push(...tripsOn(date, days, activities))
  if (mode !== 'vacation' && s.mealStart !== null) add('meal', 'Meal', minuteOf(s.mealStart), minuteOf(s.mealEnd!))
  blocks.sort((a, b) => a.from - b.from)
  return { mode, blocks: joinTravel(blocks), trips: blocks.filter((b) => b.why === 'travel' && b.route), isKnown: (mode !== 'school' || classes.length > 0) && parts.every((p) => p.isConfirmed) }
}

/** "work", or "work + travel" on a mixed day. */
export function kindOfDay(days: Days, date: IsoDate): string | undefined {
  const kinds = [days.modeOn(date), ...days.partsOn(date).map((p) => p.kind).filter((kind) => kind !== 'away')]
  return [...new Set(kinds.filter(Boolean))].join(' + ') || undefined
}

/** What repeats at home does not fit while you are away. Something you planned only for that day is part of the trip. */
export const shapeFor = (activity: Pick<Activity, 'routineId'>, shape: Shape): Shape => (activity.routineId !== null ? shape : { ...shape, blocks: shape.blocks.filter((b) => b.why !== 'away') })

/** The way to your places and back. Between two sessions at the same place, without time to go home, there is one stretch and not two. */
function tripsOn(date: IsoDate, days: Days, activities: Activity[]): Block[] {
  const there = activities.flatMap((a) => {
    const place = days.placeOf(a)
    if (!place || place.minutes === 0 || a.plannedDate !== date || a.plannedStart === null || (a.status !== 'open' && a.status !== 'completed')) return []
    const from = minuteOf(a.plannedStart)
    return [{ place, from, to: from + lengthOf(a) }]
  }).sort((a, b) => a.from - b.from)
  return there.flatMap(({ place, from, to }, i): Block[] => {
    const staysAfter = (one: typeof there[number] | undefined, next: typeof there[number] | undefined) => one !== undefined && one.place.id === next?.place.id && next.from - one.to < 2 * place.minutes
    const [last, next] = [there[i - 1], there[i + 1]]
    const trip = (title: string, start: number, end: number, route?: string): Block[] => (end > start ? [{ why: 'travel', title, from: Math.max(0, start), to: Math.min(24 * 60, end), place: true, ...(route ? { route } : {}) }] : [])
    return [
      ...(staysAfter(last, there[i]) ? [] : trip(`Travel to ${place.name}`, from - place.minutes, from, place.id)),
      ...(staysAfter(there[i], next) ? trip(`Between two at ${place.name}`, to, next!.from) : trip(`Travel from ${place.name}`, to, to + place.minutes, place.id)),
    ]
  })
}

/** Two ways that overlap, such as home from school and then to the studio, are one stretch. */
function joinTravel(sorted: Block[]): Block[] {
  const joined: Block[] = []
  for (const block of sorted) {
    const last = joined.findLast((b) => b.why === 'travel')
    if (block.why !== 'travel' || !last || block.from >= last.to) { joined.push({ ...block }); continue }
    last.to = Math.max(last.to, block.to)
    if (last.title !== block.title) last.title = 'Travel'
    if (block.place) last.place = true
  }
  return joined
}

const UNKNOWN_LENGTH = 30 // what an activity without a duration is taken to need. It is never written down
export const lengthOf = (a: Pick<Activity, 'plannedMinutes'>) => a.plannedMinutes ?? UNKNOWN_LENGTH

/** What an activity runs into: work, a class or the way there. A break or a meal is only kept free in suggestions, so it is never a conflict. */
export function blockInTheWay(activity: Activity, shape: Shape): Block | null {
  if (activity.plannedStart === null || activity.status !== 'open') return null
  const away = activity.routineId !== null && blockAt(activity, shape, ['away'])
  if (away) return away
  const trip = () => blockAt(activity, { ...shape, blocks: shape.blocks.filter((b) => b.place) }, ['travel']) // the way to a place is real on any kind of day
  if (activity.commitment === 'class') return blockAt(activity, shape, ['work']) ?? trip() // a class on a day of work
  const isAtLunch = shape.blocks.some((b) => b.why === 'meal' && b.from <= minuteOf(activity.plannedStart!) && b.to >= minuteOf(activity.plannedStart!) + lengthOf(activity))
  if (isAtLunch) return blockAt(activity, shape, ['class', 'travel']) // the break of a working day is yours
  // Ordinary work belongs in work hours.
  if (activity.category === 'work' && activity.commitment === 'flexible' && shape.mode !== 'school') return trip()
  if (shape.mode === undefined && shape.blocks.every((b) => b.why !== 'class')) return trip() // those hours are only a guess
  return blockAt(activity, shape, ['work', 'class', 'travel'])
}
function blockAt(activity: Activity, shape: Shape, kinds: Block['why'][]): Block | null {
  const from = minuteOf(activity.plannedStart!), to = from + lengthOf(activity)
  const hits = shape.blocks.filter((b) => kinds.includes(b.why) && b.from < to && b.to > from)
  return hits.find((b) => b.why !== 'travel') ?? hits[0] ?? null
}

/** Is this stretch free of work, classes, travel, breaks and meals? */
export const isFreeIn = (shape: Shape, from: number, to: number) => shape.isKnown && !shape.blocks.some((b) => b.from < to && b.to > from)

export const toTime = (minute: number): IsoTime => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`

/** Why a flexible routine has no suggested time. 'guess' = the day has no kind, so the hours of work are kept free just in case. */
export type Unplaced = 'time' | 'minutes' | 'school' | 'trip' | 'away' | 'guess' | 'full' | 'over' // 'time' = nobody said when it goes
export type Moment = { today: IsoDate; now: IsoTime }
const SOON = 15 // minutes from now before something can begin

/** The meal is kept free on every kind of day when Cadence suggests a time. */
export const isMealIn = ({ settings: s }: Days, from: number, to: number) => s.mealStart !== null && minuteOf(s.mealStart) < to && minuteOf(s.mealEnd!) > from

/**
 * Finds a time for each routine with a window, such as "from 07:00 to 20:00": the first moment that is really free, after work or between two classes.
 * When nothing fits it has no time, and `unplaced` says why. It never moves anything that you accepted, stored or gave an exact time.
 */
export function place(suggested: Activity[], stored: Activity[], days: Days, moment?: Moment): { activities: Activity[]; unplaced: Map<string, Unplaced> } {
  const isLoose = (a: Activity) => a.plannedStart !== null && a.plannedLatest !== null
  const placed = [...stored.filter((a) => a.status === 'open' || a.status === 'completed'), ...suggested.filter((a) => !isLoose(a))]
  const arranged = new Map<string, Activity>()
  const unplaced = new Map<string, Unplaced>(suggested.filter((a) => a.plannedStart === null && !a.byWeek).map((a) => [a.id, 'time']))
  for (const a of suggested.filter(isLoose).sort((x, y) => x.plannedDate.localeCompare(y.plannedDate) || x.plannedLatest!.localeCompare(y.plannedLatest!))) {
    // Nobody confirmed a time for a day that is over, so it shows none.
    const found = moment && a.plannedDate < moment.today ? null : firstFree(a, days, placed, moment)
    if (found && 'why' in found) unplaced.set(a.id, found.why)
    const moved = found && 'start' in found ? { ...a, plannedStart: found.start } : { ...a, plannedStart: null, plannedLatest: null }
    placed.push(moved)
    arranged.set(a.id, moved)
  }
  return { activities: suggested.map((a) => arranged.get(a.id) ?? a), unplaced }
}
export const arrange = (suggested: Activity[], stored: Activity[], days: Days, moment?: Moment) => place(suggested, stored, days, moment).activities

function firstFree(a: Activity, days: Days, others: Activity[], moment?: Moment): { start: IsoTime } | { why: Unplaced } {
  if (a.plannedMinutes === null) return { why: 'minutes' } // never guessed
  const shape = shapeFor(a, shapeOf(a.plannedDate, days, others))
  if (!shape.isKnown) return { why: days.partsOn(a.plannedDate).some((p) => !p.isConfirmed) ? 'trip' : 'school' }
  const length = a.plannedMinutes
  const way = days.placeOf(a)?.minutes ?? 0 // it needs the way there and back too
  const last = minuteOf(a.plannedLatest!)
  const first = Math.max(minuteOf(a.plannedStart!), moment?.today === a.plannedDate ? Math.ceil((minuteOf(moment.now) + SOON) / 5) * 5 : 0)
  if (first >= last) return { why: 'over' }
  const taken = others.filter((o) => o.plannedDate === a.plannedDate && o.plannedStart !== null).map((o) => ({ from: minuteOf(o.plannedStart!), to: minuteOf(o.plannedStart!) + lengthOf(o) }))
  // It can only begin at its own time or when something else ends.
  const mealEnds = days.settings.mealEnd === null ? [] : [minuteOf(days.settings.mealEnd)]
  const starts = [first, ...[...mealEnds, ...shape.blocks.map((b) => b.to), ...taken.map((t) => t.to)].map((m) => m + way)].filter((m) => m >= first && m < last && m + length <= 24 * 60).sort((x, y) => x - y)
  const start = starts.find((from) => isFreeIn(shape, from - way, from + length + way) && !isMealIn(days, from - way, from + length + way) && !taken.some((t) => t.from < from + length + way && t.to > from - way))
  if (start !== undefined) return { start: toTime(start) }
  if (shape.blocks.some((b) => b.why === 'away' && b.from < last + length && b.to > first)) return { why: 'away' }
  return { why: shape.mode === undefined && shape.blocks.some((b) => b.why === 'work') ? 'guess' : 'full' }
}

/** The stretches of at least half an hour that nothing takes, between the first and the last hour of a normal day. */
export function freeGaps(shape: Shape, date: IsoDate, activities: Activity[], day = { from: 7 * 60, to: 22 * 60 }): { from: IsoTime; to: IsoTime }[] {
  if (!shape.isKnown) return []
  const taken = [...shape.blocks, ...activities.filter((a) => a.plannedDate === date && a.plannedStart !== null && (a.status === 'open' || a.status === 'completed')).map((a) => ({ from: minuteOf(a.plannedStart!), to: minuteOf(a.plannedStart!) + lengthOf(a) }))]
    .sort((a, b) => a.from - b.from)
  const gaps: { from: IsoTime; to: IsoTime }[] = []
  let free = day.from
  for (const { from, to } of [...taken, { from: day.to, to: day.to }]) {
    if (Math.min(from, day.to) - free >= 30) gaps.push({ from: toTime(free), to: toTime(Math.min(from, day.to)) })
    free = Math.max(free, to)
  }
  return gaps
}

/**
 * What is stored between two days, plus what the routines suggest. On a day off, a routine is optional.
 * A stored day whose time was never accepted, for example after an Undo, still looks for its moment.
 */
export function fullPlan(routines: Routine[], days: Days, stored: Activity[], from: IsoDate, to: IsoDate, moment?: Moment): { activities: Activity[]; unplaced: Map<string, Unplaced> } {
  const settled = stored.filter((a) => !isSuggested(a))
  const again = stored.filter(isSuggested).map((a) => {
    const routine = routines.find((r) => r.id === a.routineId && r.latest === a.plannedLatest && r.start! < a.plannedStart!)
    return routine ? { ...a, plannedStart: routine.start } : a
  })
  const { activities, unplaced } = place([...again, ...suggestActivities(routines, mapDays(from, weekOf(to)[6]!, days.countedOn), stored, from, to, days.isRelaxed)], settled, days, moment)
  const isOff = (a: Activity) => (isForWeek(a) ? weekOf(a.plannedDate).every(days.isRelaxed) : days.isRelaxed(a.plannedDate))
  return { activities: [...settled, ...activities].map((a) => (a.routineId !== null && isOff(a) ? { ...a, optional: true } : a)), unplaced }
}
export const planOf = (routines: Routine[], days: Days, stored: Activity[], from: IsoDate, to: IsoDate, moment?: Moment): Activity[] => fullPlan(routines, days, stored, from, to, moment).activities

/** How many sessions of a routine this week expects, and how many your usual week would have. */
export function sessionsOf(parts: Routine[], days: Days, week: IsoDate[]): { now: number; usual: number } {
  const count = (modeOn: Days['modeOn'], isOff: (date: IsoDate) => boolean) => {
    const on = (some: Routine[]) => week.filter((date) => !isOff(date) && some.some((r) => runsOn(r, date, modeOn(date)))).length
    return on(parts.filter((r) => !r.byWeek)) + Math.min(1, on(parts.filter((r) => r.byWeek)))
  }
  return { now: count(days.countedOn, days.isRelaxed), usual: count(days.usualOn, (date) => days.usualOn(date) === 'vacation') }
}

/** Everything the routines suggest between two days, with the version and the time that fit each kind of day. Tasks of the week take no hours, so no kind of day moves them. */
export function routinesOn(routines: Routine[], days: Days, stored: Activity[], from: IsoDate, to: IsoDate): Activity[] {
  return arrange(suggestActivities(routines.filter((r) => !r.byWeek), mapDays(from, to, days.countedOn), stored, from, to, days.isRelaxed), stored, days)
}

/** Sessions that your usual week had, and that a day you chose leaves out. They are excused: neither planned nor missed. */
export function excusedByMode(routines: Routine[], days: Days, stored: Activity[], from: IsoDate, to: IsoDate): Activity[] {
  const usual = suggestActivities(routines, mapDays(from, to, days.usualOn), stored, from, to)
  const real = new Set(suggestActivities(routines, mapDays(from, to, days.countedOn), stored, from, to).map((a) => a.id))
  return usual.filter((a) => days.usualOn(a.plannedDate) !== undefined && !real.has(a.id))
}
