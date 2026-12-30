import { excuse, isSuggested, moveTo, type Activity } from './activity'
import { consistencyOf } from './consistency'
import { addDays, datesBetween, type IsoDate, type IsoTime } from './dates'
import { blockInTheWay, classesOn, cleanParts, lengthOf, LONGEST_LABEL, mapDays, readDays, routinesOn, shapeOf, type Block, type DayMark, type DayMarks, type Days, type DaySettings, type Unplaced } from './days'
import { exerciseOf, restsWhenSick } from './exercise'
import { suggestActivities, type DayKind, type Routine } from './routine'
import { freeSlots, type Slot } from './slots'
import { minuteOf } from './timeline'

/** What will be stored: new marks, and days that go back to the usual week. */
export type MarkChange = { set: DayMarks; clear: DayMarks } // `clear` has the marks to remove
export const LONGEST_RANGE = 366

/**
 * Marks a range of days. null = back to the usual week.
 * A day that is over keeps being counted by the kind of day it had, so changing it never rewrites how you did.
 */
export function markDays(days: Days, from: IsoDate, to: IsoDate, mode: DayKind | 'none' | null, today: IsoDate, { label = '', parts = [] }: Pick<DayMark, 'label' | 'parts'> = {}): MarkChange {
  if (label.length > LONGEST_LABEL) throw new Error('That name is too long.')
  const more = mode === null ? {} : { ...(label.trim() ? { label: label.trim() } : {}), ...(parts.length > 0 ? { parts: cleanParts(parts) } : {}) }
  if (to < from) throw new Error('The last day is before the first day.')
  const dates = datesBetween(from, to)
  if (dates.length > LONGEST_RANGE) throw new Error('Change at most one year at a time.')
  const change: MarkChange = { set: {}, clear: {} }
  for (const date of dates) {
    const old = days.marks[date]
    if (date >= today) {
      if (mode === null) { if (old) change.clear[date] = old }
      else change.set[date] = { mode, countsAs: null, relaxed: true, ...more, stamp: old?.stamp }
      continue
    }
    const next = mode ?? days.usualOn(date) ?? 'none'
    if ((days.modeOn(date) ?? 'none') === next && (mode !== null || !old) && JSON.stringify([old?.label ?? '', old?.parts ?? []]) === JSON.stringify([more.label ?? '', more.parts ?? []])) continue
    change.set[date] = { mode: next, countsAs: days.countedOn(date) ?? 'none', relaxed: days.isRelaxed(date), ...more, stamp: old?.stamp } satisfies DayMark
  }
  return change
}

export function withMarks(days: Days, { set, clear }: MarkChange): Days {
  const marks = { ...days.marks, ...set }
  for (const date of Object.keys(clear)) delete marks[date]
  return readDays(marks, days.settings, days.routines)
}

/** What each activity runs into: its id, and the block or the class in the way. */
export function conflictsOf(activities: Activity[], days: Days): Map<string, Block> {
  const found = new Map<string, Block>()
  const timed = activities.filter((a) => a.status === 'open' && a.plannedStart !== null)
  for (const date of new Set(timed.map((a) => a.plannedDate))) {
    const ofDay = timed.filter((a) => a.plannedDate === date)
    const shape = shapeOf(date, days, activities)
    const classes = classesOn(date, activities)
    for (const a of ofDay) {
      const [from, to] = [minuteOf(a.plannedStart!), minuteOf(a.plannedStart!) + lengthOf(a)]
      // A class is real on any kind of day, also when it is not a school day.
      const other = classes.find((c) => c.id !== a.id && minuteOf(c.plannedStart!) < to && minuteOf(c.plannedStart!) + lengthOf(c) > from)
      const block = other ? { why: 'class' as const, title: other.title, from: minuteOf(other.plannedStart!), to: minuteOf(other.plannedStart!) + lengthOf(other) } : blockInTheWay(a, shape)
      if (block) found.set(a.id, block)
    }
  }
  return found
}

/** Two plans of yours at the same time, when neither is only a suggestion. Each one says what the other is. */
export function overlapsOf(activities: Activity[]): Map<string, Block> {
  const found = new Map<string, Block>()
  const timed = activities.filter((a) => a.status === 'open' && a.plannedStart !== null && !isSuggested(a)).map((a) => ({ a, from: minuteOf(a.plannedStart!), to: minuteOf(a.plannedStart!) + lengthOf(a) }))
  for (const one of timed) {
    const other = timed.find((o) => o !== one && o.a.plannedDate === one.a.plannedDate && o.from < one.to && o.to > one.from)
    if (other) found.set(one.a.id, { why: 'event', title: other.a.title, from: other.from, to: other.to })
  }
  return found
}

/** What something would run into at another time of its day. The way to its place counts too, so it may be the other one that is in trouble. */
export function blockAtTime(activity: Activity, start: IsoTime, activities: Activity[], days: Days): Block | null {
  const sameDay = activities.filter((a) => a.plannedDate === activity.plannedDate && a.status !== 'rescheduled')
  const moved = sameDay.map((a) => (a.id === activity.id ? { ...a, plannedStart: start, plannedLatest: null } : a))
  const [was, is] = [conflictsOf(sameDay, days), conflictsOf(moved, days)]
  const own = is.get(activity.id) ?? overlapsOf(moved).get(activity.id)
  if (own) return own
  const other = moved.find((a) => a.id !== activity.id && is.has(a.id) && !was.has(a.id))
  return other ? { why: 'event', title: `${other.title}, counting the way there and back`, from: minuteOf(other.plannedStart!), to: minuteOf(other.plannedStart!) + lengthOf(other) } : null
}

/** A session of a routine that found no place on its day, or that a trip may take. You decide: nothing is moved, skipped or deleted by itself. */
export type Homeless = { activity: Activity; why: Unplaced | 'conflict'; block: Block | null }
export function homelessOf({ activities, unplaced, conflicts, days }: { activities: Activity[]; unplaced: Map<string, Unplaced>; conflicts: Map<string, Block>; days: Days }, dates: IsoDate[], today: IsoDate): Homeless[] {
  return activities.flatMap((activity): Homeless[] => {
    const { id, plannedDate: date } = activity
    if (activity.status !== 'open' || activity.routineId === null || date < today || !dates.includes(date) || isSuggested(activity)) return []
    const block = conflicts.get(id)
    if (block) return [{ activity, why: 'conflict', block }]
    const why = unplaced.get(id)
    if (why === 'trip' || why === 'away' || why === 'full' || why === 'guess') return [{ activity, why, block: null }]
    return activity.plannedStart !== null && days.partsOn(date).some((p) => !p.isConfirmed) ? [{ activity, why: 'trip', block: null }] : []
  }).sort((a, b) => a.activity.plannedDate.localeCompare(b.activity.plannedDate) || (a.activity.plannedStart ?? '99').localeCompare(b.activity.plannedStart ?? '99'))
}

export type Choice = 'keep' | 'move' | 'skip'
/** One thing to decide: a single activity, or every session of one routine in those days. */
export type Affected = {
  key: string
  sessions: Activity[]
  why: 'leaves' | 'conflict' | 'off'
  block: Block | null
  isFirm: boolean // important, confirmed or paid
  usual: Choice // what happens unless you choose something else
  /** Free moments. For several sessions, one for each, or null where there is none. */
  slots: Slot[]
  moves: (Slot | null)[]
}

export type Preview = {
  affected: Affected[]
  appearing: { title: string; count: number; optional: boolean }[]
  /** Flexible routines that find another moment, or another version, by themselves. */
  adapted: { before: Activity; after: Activity }[]
  counts: { title: string; before: number; after: number }[]
  staying: Activity[] // firm things on those days that do not change
  replaced: IsoDate[] // days that had another kind chosen by you
  unknownSchool: IsoDate[]
  isSick: boolean // some of those days become sick days
  past: { excusable: Activity[]; done: number; expected: number; expectedIfExcused: number } | null
}

type Context = { routines: Routine[]; stored: Activity[]; today: IsoDate; now: IsoTime }
const isFirm = (a: Activity, routines: Routine[]) => a.commitment !== 'flexible' || routines.find((r) => r.id === a.routineId)?.priority === 'high'

/**
 * Everything a change would do, before anything is stored. `stored` needs a week more than the range, to look for free moments.
 * `storedAfter` is for a change of classes: the same days with other hours. `except` are the ones you are changing, so it does not ask about them.
 */
export function previewDays(before: Days, after: Days, dates: IsoDate[], { routines, stored, today, now, storedAfter = stored, except = [] }: Context & { storedAfter?: Activity[]; except?: string[] }): Preview {
  const [from, to] = [dates[0]!, dates.at(-1)!]
  const isAhead = (a: Activity) => a.plannedDate >= today && dates.includes(a.plannedDate)
  const planned = { before: routinesOn(routines, before, stored, from, to), after: routinesOn(routines, after, storedAfter, from, to) }
  const ids = { before: new Map(planned.before.map((a) => [a.id, a])), after: new Map(planned.after.map((a) => [a.id, a])) }

  const all = { before: [...stored, ...planned.before], after: [...storedAfter, ...planned.after] }
  const was = conflictsOf(all.before, before), is = conflictsOf(all.after, after)
  const old = new Map(all.before.map((a) => [a.id, a]))
  const runsInto = (a: Activity) => { const block = is.get(a.id); const earlier = was.get(a.id); return block && !(earlier && earlier.why === block.why && earlier.from === block.from && earlier.to === block.to && old.get(a.id)?.plannedStart === a.plannedStart) ? block : null }

  const groups = new Map<string, Omit<Affected, 'slots' | 'moves'>>()
  const becomes = (kind: DayKind, date: IsoDate) => after.modeOn(date) === kind && before.modeOn(date) !== kind
  const rests = (a: Activity) => becomes('sick', a.plannedDate) && restsWhenSick(a.category, exerciseOf(a, routines))
  const put = (a: Activity, why: Affected['why'], block: Block | null) => {
    const key = `${why} ${a.routineId ?? a.id}`
    const firm = isFirm(a, routines)
    const group = groups.get(key) ?? { key, sessions: [], why, block, isFirm: false, usual: (why === 'leaves' && !firm) || (why !== 'conflict' && rests(a)) ? 'skip' as const : 'keep' as const }
    groups.set(key, { ...group, sessions: [...group.sessions, a], isFirm: group.isFirm || firm })
  }
  for (const a of planned.before) if (isAhead(a) && !ids.after.has(a.id)) put(a, 'leaves', null)
  for (const a of all.after) {
    if (!isAhead(a) || a.status !== 'open' || except.includes(a.id)) continue
    const block = runsInto(a)
    if (block) put(a, 'conflict', block)
    else if (a.category === 'work' && a.routineId === null && (becomes('vacation', a.plannedDate) || becomes('sick', a.plannedDate))) put(a, 'off', null)
    else if (rests(a) || (a.commitment === 'class' && becomes('sick', a.plannedDate))) put(a, 'off', null)
  }

  // Free moments are looked for with the new kinds of day, one session after another, so two of them never get the same one.
  const taken = [...storedAfter, ...routinesOn(routines, after, storedAfter, from < today ? today : from, addDays(to, 8))]
  const affected = [...groups.values()].map((group): Affected => {
    let slots: Slot[] = []
    const moves = group.sessions.map((a, i) => {
      const look = (first: IsoDate) => freeSlots(a, { activities: taken, routines, days: after }, today, now, a.plannedMinutes, first < today ? today : first)
      const near = look(a.plannedDate)
      const found = near.length > 0 ? near : look(addDays(to, 1)) // a long trip: the week after it
      if (i === 0) slots = found
      const slot = found[0] ?? null
      if (slot && group.sessions.length > 1) taken.push({ ...a, id: `${a.id} moved`, plannedDate: slot.date, plannedStart: slot.start })
      return slot
    })
    return { ...group, slots, moves }
  })

  const ahead = { before: planned.before.filter(isAhead), after: planned.after.filter(isAhead) }
  const titles = new Map(routines.map((r) => [r.id, r.title]))
  const countBy = (list: Activity[]) => { const n = new Map<string, number>(); for (const a of list) n.set(a.routineId!, (n.get(a.routineId!) ?? 0) + 1); return n }
  const expected = { before: countBy(ahead.before.filter((a) => !a.optional)), after: countBy(ahead.after.filter((a) => !a.optional)) }
  const counts = [...new Set([...expected.before.keys(), ...expected.after.keys()])]
    .map((id) => ({ title: titles.get(id)!, before: expected.before.get(id) ?? 0, after: expected.after.get(id) ?? 0 })).filter((c) => c.before !== c.after)
  const fresh = ahead.after.filter((a) => !ids.before.has(a.id))
  const appearing = [...countBy(fresh)].map(([id, count]) => ({ title: titles.get(id)!, count, optional: fresh.find((a) => a.routineId === id)!.optional }))
  const adapted = ahead.after.flatMap((a) => {
    const old = ids.before.get(a.id)
    return old && !is.has(a.id) && (old.plannedStart !== a.plannedStart || old.plannedMinutes !== a.plannedMinutes || old.title !== a.title) ? [{ before: old, after: a }] : []
  })

  const touched = new Set(affected.flatMap((group) => group.sessions.map((a) => a.id)))
  return {
    affected: affected.sort((a, b) => Number(b.isFirm) - Number(a.isFirm)),
    appearing, adapted, counts,
    staying: all.after.filter((a) => isAhead(a) && a.status === 'open' && a.commitment !== 'flexible' && a.commitment !== 'class' && !touched.has(a.id)),
    replaced: dates.filter((date) => before.marks[date] && after.marks[date]?.mode !== before.marks[date].mode),
    unknownSchool: dates.filter((date) => date >= today && after.modeOn(date) === 'school' && !shapeOf(date, after, storedAfter).isKnown),
    isSick: dates.some((date) => becomes('sick', date)),
    past: pastOf(before, after, dates.filter((date) => date < today && after.modeOn(date) !== before.modeOn(date)), { routines, stored, today }),
  }
}

/** What excusing would do to days that are over. The sessions without a record are the only ones it can touch. */
function pastOf(before: Days, after: Days, dates: IsoDate[], { routines, stored, today }: Pick<Context, 'routines' | 'stored' | 'today'>): Preview['past'] {
  if (dates.length === 0) return null
  const [from, to] = [dates[0]!, dates.at(-1)!]
  const isThere = (a: Activity) => dates.includes(a.plannedDate)
  const all = [...stored.filter((a) => a.routineId !== null), ...suggestActivities(routines.filter((r) => !r.byWeek), mapDays(from, to, before.countedOn), stored, from, to, before.isRelaxed)].filter(isThere)
  const belongs = (a: Activity) => { const mode = after.modeOn(a.plannedDate); return mode === undefined || (mode !== 'vacation' && mode !== 'sick' && routines.find((r) => r.id === a.routineId)?.modes.includes(mode)) }
  const excusable = all.filter((a) => a.status === 'open' && !a.optional && !belongs(a))
  const ids = [...new Set(all.map((a) => a.routineId!))]
  const { done, expected } = consistencyOf(ids, all, from, today)
  return { excusable, done, expected, expectedIfExcused: expected - excusable.length }
}

export const isWorthAsking = (p: Preview) =>
  p.affected.length + p.appearing.length + p.adapted.length + p.counts.length + p.replaced.length + p.unknownSchool.length > 0 || (p.past !== null && p.past.expected > 0)

export type Choices = Record<string, { choice: Choice; slot?: Slot }>

/** The activities to store for what you chose. What stays as it is needs nothing, except a routine that would leave the day. */
export function settle(preview: Preview, choices: Choices, excusePast: boolean): Activity[] {
  const changed = preview.affected.flatMap((group) => {
    const { choice, slot } = choices[group.key] ?? { choice: group.usual }
    if (choice === 'keep') return group.why === 'leaves' ? group.sessions : []
    if (choice === 'skip') return group.why === 'leaves' && !group.isFirm ? [] : group.sessions.map(excuse)
    return group.sessions.flatMap((a, i) => {
      const to = (group.sessions.length === 1 ? slot : undefined) ?? group.moves[i]
      return to ? moveTo(a, to.date, to.start) : group.why === 'leaves' ? [a] : [] // no free moment: it stays
    })
  })
  return [...changed, ...(excusePast ? (preview.past?.excusable ?? []).map(excuse) : [])]
}

export const withSettings = (days: Days, settings: DaySettings) => readDays(days.marks, settings, days.routines)
