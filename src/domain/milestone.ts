import type { Activity } from './activity'
import type { AnnualGoal } from './annualGoal'
import { addDays, addMonths, formatDate, formatMinutes, weekOf, type IsoDate } from './dates'
import { EXERCISES, exerciseOf, isExercise, type Exercise } from './exercise'
import type { Goal } from './goal'
import { formatMoney, isAmount } from './money'
import { LANGUAGES, type Language, type Library } from './reading'
import { seriesOf, type Routine } from './routine'
import { reachedOn, savedIn, type Savings } from './savings'

/**
 * What proves a milestone, from what you already record. Each one says exactly what it asks for, so the answer is always the same.
 * `exercises`: the kinds that count, from any routine or none. Empty = what is linked to the goal: its routines and its weekly goals.
 * `only`: of what is linked, just these weekly goals, or routines by the first one of their series. Nothing there = all of them.
 */
export type Rule =
  | { kind: 'distance'; exercise: Exercise; km: number } // one session that is at least this long
  | { kind: 'weeks'; exercises: Exercise[]; perWeek: number; weeks: number; from: IsoDate; to: IsoDate; only?: string[] } // this many sessions, in this many weeks of the period
  | { kind: 'months'; exercises: Exercise[]; perMonth: number; months: number; from: IsoDate; to: IsoDate; only?: string[] } // the same, by calendar month
  | { kind: 'sessions'; exercises: Exercise[]; count: number; only?: string[]; withResult?: boolean } // `withResult` = only those that say what you finished
  | { kind: 'time'; minutes: number; only?: string[] } // logged in what is linked
  /**
   * Money really put aside. `share` = this part of the budget you decided, in percent, and 0 = the first money. `amount` = an exact amount.
   * With both, the share was reached when the budget asked for that amount, so a new budget changes nothing. pocketId null = all your pockets in euros.
   */
  | { kind: 'saved'; pocketId: string | null; share?: Share; amount?: number }
  | { kind: 'books'; count: number; languages: Language[] } // finished in the year of the goal. Without languages, any of them
  | { kind: 'reading'; days: number; weeks: number; from: IsoDate; to: IsoDate } // read on this many days, in this many weeks of the period
  | { kind: 'readings'; count: number } // reading sessions you logged
  | { kind: 'readingTime'; minutes: number } // of those that say how long they took
export const SHARES = [0, 25, 50, 75, 100] as const
export type Share = (typeof SHARES)[number]

/** One line of the history of a milestone. Lines are only ever added. */
export type Entry = {
  at: string // the moment it was written
  what: 'reached' | 'reopened' | 'date' | 'notDone' // notDone = its day came and you said not yet. It stays open
  on: IsoDate | null // the day it was reached. For notDone, the day you had planned
  by: 'cadence' | 'you'
  why: string // the evidence as it was then, or your own words
}

/** One course or unit inside it. Only you say that it is completed. `url` '' = without a link. */
export type Unit = { title: string; url: string; doneOn: IsoDate | null }
/** What a milestone also has when it is something to study or to make. Its days are estimates: see course.ts. */
export type Course = {
  kind: 'course' | 'project'
  units: Unit[] // the courses you chose, in order. None = still to choose
  helps: string | null // another milestone of the same goal that it prepares. It never marks it
  next: string // the next lesson or action
  startOn: IsoDate | null // when you would like to begin
  startedOn: IsoDate | null
  pausedOn: IsoDate | null
  sessions: number // how many it asks for
  goalId: string | null // the weekly goal that its time counts for
}

/** A step of a goal. Without a rule, only you can say that it is reached. */
export type Milestone = {
  id: string
  title: string
  doneOn: IsoDate | null
  targetOn: IsoDate | null // when you would like to reach it. A plan and nothing more: it never marks, closes or judges anything
  isOfficial: boolean // that day was set by somebody else, such as a race or an exam. false = it is your own plan
  note: string // what it needs, or what is still open
  group: string // what it belongs to inside the goal, such as one destination. '' = the goal itself
  rule: Rule | null
  byItself: boolean // with a rule: true = Cadence marks it, false = Cadence shows the evidence and you confirm
  history: Entry[]
  via: string[] // the routines where you work on it, by the first one of their series. They never mark it
  course: Course | null
}
export const OLDER_MILESTONE: Pick<Milestone, 'via' | 'course' | 'group' | 'rule' | 'byItself' | 'history' | 'targetOn' | 'isOfficial' | 'note'> = { via: [], course: null, targetOn: null, isOfficial: false, note: '', group: '', rule: null, byItself: false, history: [] }
type Planned = Pick<Milestone, 'targetOn' | 'isOfficial' | 'note'>
export const createMilestone = (input: Pick<Milestone, 'title'> & Partial<Pick<Milestone, 'group' | 'rule' | 'byItself' | 'via'> & Planned>): Milestone => ({ ...OLDER_MILESTONE, via: input.via ?? [], history: [], id: crypto.randomUUID(), doneOn: null, ...cleanMilestone({ group: '', rule: null, byItself: false, ...input }), ...cleanPlan(OLDER_MILESTONE, input) })
export const editMilestone = (m: Milestone, input: Pick<Milestone, 'title' | 'group' | 'rule' | 'byItself'> & Partial<Planned & Pick<Milestone, 'via'>>): Milestone => ({ ...m, via: input.via ?? m.via, ...cleanMilestone(input), ...cleanPlan(m, input) })
/** Its history is about what happened, so a plan that changes leaves no line there. */
export const aimFor = (m: Milestone, targetOn: IsoDate | null, isOfficial = m.isOfficial): Milestone => (m.targetOn === targetOn && m.isOfficial === isOfficial ? m : { ...m, ...cleanPlan(m, { targetOn, isOfficial }) })
/** Without a day, nothing can be official. */
function cleanPlan(before: Planned, input: Partial<Planned>): Planned {
  const { targetOn = before.targetOn, isOfficial = before.isOfficial, note = before.note } = input
  return { targetOn, isOfficial: targetOn !== null && isOfficial, note: note.trim().slice(0, LONGEST_WHY) }
}

export const LONGEST_KM = 500
export const LONGEST_WHY = 500
const isWhole = (n: number, from: number, to: number) => Number.isInteger(n) && n >= from && n <= to

function cleanMilestone(input: Pick<Milestone, 'title' | 'group' | 'rule' | 'byItself'>) {
  const title = input.title.trim()
  if (title === '') throw new Error('Give the milestone a name.')
  if (input.rule) assertRule(input.rule)
  return { title, group: input.group.trim(), rule: input.rule, byItself: input.rule !== null && input.byItself }
}
export function assertRule(rule: Rule) {
  if (rule.kind === 'distance' && !(rule.km > 0 && rule.km <= LONGEST_KM)) throw new Error('Say how many kilometres.')
  if (rule.kind === 'sessions' && !isWhole(rule.count, 1, 1000)) throw new Error('Say how many sessions.')
  if (rule.kind === 'time' && !isWhole(rule.minutes, 1, 600_000)) throw new Error('Say how many hours.')
  if (rule.kind === 'weeks') {
    if (!isWhole(rule.perWeek, 1, 50)) throw new Error('Say how many sessions each week.')
    if (rule.to < rule.from) throw new Error('The last day is before the first one.')
    const most = weeksIn(rule.from, rule.to).length
    if (!isWhole(rule.weeks, 1, most)) throw new Error(`Say in how many weeks, up to ${most}.`)
  }
  if (rule.kind === 'books' && !isWhole(rule.count, 1, 500)) throw new Error('Say how many books.')
  if (rule.kind === 'reading') {
    if (!isWhole(rule.days, 1, 7)) throw new Error('Say on how many days each week, from 1 to 7.')
    if (rule.to < rule.from) throw new Error('The last day is before the first one.')
    const most = weeksIn(rule.from, rule.to).length
    if (!isWhole(rule.weeks, 1, most)) throw new Error(`Say in how many weeks, up to ${most}.`)
  }
  if (rule.kind === 'months') {
    if (!isWhole(rule.perMonth, 1, 200)) throw new Error('Say how many sessions each month.')
    if (rule.to < rule.from) throw new Error('The last day is before the first one.')
    const most = monthsIn(rule.from, rule.to).length
    if (!isWhole(rule.months, 1, most)) throw new Error(`Say in how many months, up to ${most}.`)
  }
  if (rule.kind === 'readings' && !isWhole(rule.count, 1, 5000)) throw new Error('Say how many reading sessions.')
  if (rule.kind === 'readingTime' && !isWhole(rule.minutes, 1, 600_000)) throw new Error('Say how many hours.')
  if (rule.kind === 'saved') {
    if (rule.pocketId === '') throw new Error('Choose its savings pocket.')
    if (rule.pocketId === null && rule.share !== undefined) throw new Error('All your pockets together have no budget, so write an amount.')
    if (rule.share !== undefined && !SHARES.includes(rule.share)) throw new Error('Choose which part of the budget.')
    if (rule.amount === undefined ? rule.pocketId === null : !isAmount(rule.amount)) throw new Error('Write an amount above zero.')
  }
}
/** The Monday of every week that touches a period. */
export function weeksIn(from: IsoDate, to: IsoDate): IsoDate[] {
  const weeks: IsoDate[] = []
  for (let monday = weekOf(from)[0]!; monday <= to; monday = addDays(monday, 7)) weeks.push(monday)
  return weeks
}

/** The first day of every month that touches a period. */
export function monthsIn(from: IsoDate, to: IsoDate): IsoDate[] {
  const months: IsoDate[] = []
  for (let first = `${from.slice(0, 7)}-01`; first <= to; first = addMonths(first, 1)) months.push(first)
  return months
}

/** What the evidence is read from. `goals` are the weekly ones. Savings and books are null while they are not known. */
export type Proof = { activities: Activity[]; routines: Routine[]; goals: Goal[]; savings: Savings | null; library: Library | null }

export type Evidence = {
  metOn: IsoDate | null // the day it became true. null = not yet
  done: number
  target: number
  text: string // where it stands, in a few words
  why: string // what proves it, for the history
  notes: string[] // what was left out, and why
  blocked: string // what is missing before it can be checked at all. '' = nothing
}

const dayOf = (a: Activity) => a.completedOn ?? a.plannedDate
const dayName = (date: IsoDate) => formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' })
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

const once = (activities: Activity[]) => [...new Map(activities.map((a) => [a.id, a])).values()]

/** The completed sessions that help a goal: through a linked routine or weekly goal, or because they did before the link ended. Each one is there once, whatever it is linked to. */
export function sessionsFor(goal: AnnualGoal, { activities, routines, goals }: Pick<Proof, 'activities' | 'routines' | 'goals'>): Activity[] {
  const linked = new Set([...routines, ...goals].filter((r) => r.annualGoalIds.includes(goal.id)).map((r) => r.id))
  return once(activities).filter((a) => a.status === 'completed' && (a.annualGoalIds.includes(goal.id) || linked.has(a.routineId ?? '') || linked.has(a.goalId ?? '')))
    .sort((a, b) => dayOf(a).localeCompare(dayOf(b)))
}

/** The completed sessions that a rule can count, oldest first, and how many of the goal could not be judged. */
function countable(goal: AnnualGoal, { exercises, only = [] }: { exercises: Exercise[]; only?: string[] }, from: IsoDate, to: IsoDate, proof: Proof) {
  const isInside = (a: Activity) => dayOf(a) >= from && dayOf(a) <= to
  const helping = sessionsFor(goal, proof).filter(isInside)
  const kindOf = (a: Activity) => exerciseOf(a, proof.routines)
  const isChosen = (a: Activity) => {
    const routine = proof.routines.find((r) => r.id === a.routineId)
    return only.length === 0 || (routine !== undefined && only.includes(seriesOf(routine))) || (a.goalId !== null && only.includes(a.goalId))
  }
  if (exercises.length === 0) return { sessions: helping.filter((a) => { const kind = kindOf(a); return isChosen(a) && (kind === null || isExercise(kind)) }), unknown: 0 } // recovery and getting around are not training
  const sessions = once(proof.activities).filter((a) => { const kind = kindOf(a); return a.status === 'completed' && isInside(a) && isExercise(kind) && exercises.includes(kind) })
  return { sessions: sessions.sort((a, b) => dayOf(a).localeCompare(dayOf(b))), unknown: helping.filter((a) => a.category === 'movement' && kindOf(a) === null).length }
}
const noKind = (n: number) => (n > 0 ? [`${plural(n, 'session has', 'sessions have')} no kind of exercise, so not counted.`] : [])

/** Reads the records again and says whether they prove a rule. It changes nothing. */
export function evidenceOf(goal: AnnualGoal, rule: Rule, proof: Proof): Evidence {
  const [newYear, lastDay] = [`${goal.year}-01-01`, `${goal.year}-12-31`]
  switch (rule.kind) {
    case 'distance': {
      const { sessions, unknown } = countable(goal, { exercises: [rule.exercise] }, newYear, lastDay, proof)
      const long = sessions.find((a) => (a.log.distance ?? 0) >= rule.km)
      const longest = Math.round(Math.max(0, ...sessions.map((a) => a.log.distance ?? 0)) * 100) / 100
      const silent = sessions.filter((a) => a.log.distance === undefined).length
      return {
        metOn: long ? dayOf(long) : null, done: longest, target: rule.km, blocked: '',
        text: longest === 0 ? `No distance logged yet, of ${rule.km} km` : `Longest ${longest} of ${rule.km} km`,
        why: long ? `${long.title} on ${dayName(dayOf(long))}: ${long.log.distance} km.` : '',
        notes: [...(silent > 0 ? [`${plural(silent, 'session has', 'sessions have')} no distance, so not counted.`] : []), ...noKind(unknown)],
      }
    }
    case 'sessions': {
      const { sessions: all, unknown } = countable(goal, rule, newYear, lastDay, proof)
      const whole = all.filter((a) => !a.partial)
      const sessions = rule.withResult ? whole.filter((a) => a.log.result !== undefined) : whole
      const last = sessions[rule.count - 1]
      return {
        metOn: last ? dayOf(last) : null, done: sessions.length, target: rule.count, blocked: '',
        text: `${sessions.length} of ${rule.withResult ? plural(rule.count, 'finished piece of work', 'finished pieces of work') : plural(rule.count, 'session')}`,
        why: !last ? '' : rule.withResult ? `Finished: ${sessions.slice(0, rule.count).map((a) => a.log.result).join('; ')}.` : `${plural(rule.count, 'completed session')}. The last one was ${last.title} on ${dayName(dayOf(last))}.`,
        notes: [...inPart(all.length - whole.length), ...(whole.length > sessions.length ? [`${plural(whole.length - sessions.length, 'session does', 'sessions do')} not say what you finished, so not counted.`] : []), ...noKind(unknown)],
      }
    }
    case 'weeks': {
      const { sessions: all, unknown } = countable(goal, rule, rule.from, rule.to, proof)
      const sessions = all.filter((a) => !a.partial)
      const reached = weekly(rule, sessions).filter((w) => w.metOn !== null)
      const last = reached[rule.weeks - 1]
      return {
        metOn: last?.metOn ?? null, done: reached.length, target: rule.weeks, blocked: '',
        text: `${reached.length} of ${plural(rule.weeks, 'week')} with ${rule.perWeek} or more`,
        why: last ? `${plural(rule.weeks, 'week')} with at least ${plural(rule.perWeek, 'completed session')}, between ${dayName(rule.from)} and ${dayName(rule.to)}.` : '',
        notes: [...inPart(all.length - sessions.length), ...noKind(unknown)],
      }
    }
    case 'months': {
      const { sessions: all, unknown } = countable(goal, rule, rule.from, rule.to, proof)
      const sessions = all.filter((a) => !a.partial)
      const reached = monthsIn(rule.from, rule.to).flatMap((first) => sessions.filter((a) => dayOf(a).startsWith(first.slice(0, 7)))[rule.perMonth - 1] ?? [])
      const last = reached[rule.months - 1]
      return {
        metOn: last ? dayOf(last) : null, done: reached.length, target: rule.months, blocked: '',
        text: `${reached.length} of ${plural(rule.months, 'month')} with ${rule.perMonth} or more`,
        why: last ? `${plural(rule.months, 'month')} with at least ${plural(rule.perMonth, 'completed session')}, by ${dayName(dayOf(last))}.` : '',
        notes: [...inPart(all.length - sessions.length), ...noKind(unknown)],
      }
    }
    case 'time': {
      const sessions = countable(goal, { exercises: [], only: rule.only }, newYear, lastDay, proof).sessions
      let [done, metOn] = [0, null as IsoDate | null]
      for (const a of sessions) if ((done += a.actualMinutes ?? 0) >= rule.minutes && metOn === null) metOn = dayOf(a)
      const untimed = sessions.filter((a) => a.actualMinutes === null).length
      return {
        metOn, done, target: rule.minutes, blocked: '', text: `${formatMinutes(done)} of ${formatMinutes(rule.minutes)}`,
        why: metOn ? `${formatMinutes(rule.minutes)} logged by ${dayName(metOn)}.` : '',
        notes: untimed > 0 ? [`${plural(untimed, 'session has', 'sessions have')} no duration, so not counted.`] : [],
      }
    }
    case 'books': {
      const nothing = { metOn: null, done: 0, target: rule.count, text: '', why: '', notes: [], blocked: 'Your books are not loaded yet.' }
      if (proof.library === null) return nothing
      const finished = proof.library.books.filter((b) => b.status === 'finished' && (rule.languages.length === 0 || rule.languages.includes(b.language)))
      const books = finished.filter((b) => b.finishedOn !== null && b.finishedOn >= newYear && b.finishedOn <= lastDay).sort((a, b) => a.finishedOn!.localeCompare(b.finishedOn!))
      const last = books[rule.count - 1]
      const undated = finished.filter((b) => b.finishedOn === null).length
      return {
        metOn: last?.finishedOn ?? null, done: books.length, target: rule.count, blocked: '', text: `${books.length} of ${plural(rule.count, 'book')}`,
        why: last ? `${plural(rule.count, 'finished book')}. The last one was ${last.title} on ${dayName(last.finishedOn!)}.` : '',
        notes: undated > 0 ? [`${plural(undated, 'finished book has', 'finished books have')} no date, so not counted.`] : [],
      }
    }
    case 'reading': {
      if (proof.library === null) return { metOn: null, done: 0, target: rule.weeks, text: '', why: '', notes: [], blocked: 'Your books are not loaded yet.' }
      const days = [...new Set(proof.library.sessions.map((s) => s.date))].filter((d) => d >= rule.from && d <= rule.to).sort()
      const reached = weeksIn(rule.from, rule.to).flatMap((monday) => days.filter((d) => d >= monday && d <= addDays(monday, 6))[rule.days - 1] ?? [])
      const metOn = reached[rule.weeks - 1] ?? null
      return {
        metOn, done: reached.length, target: rule.weeks, blocked: '', notes: [], text: `${reached.length} of ${plural(rule.weeks, 'week')} with ${plural(rule.days, 'day')} of reading`,
        why: metOn ? `${plural(rule.weeks, 'week')} with reading on at least ${plural(rule.days, 'day')}, between ${dayName(rule.from)} and ${dayName(rule.to)}.` : '',
      }
    }
    case 'readings':
    case 'readingTime': {
      const target = rule.kind === 'readings' ? rule.count : rule.minutes
      if (proof.library === null) return { metOn: null, done: 0, target, text: '', why: '', notes: [], blocked: 'Your books are not loaded yet.' }
      const own = proof.library.sessions.filter((s) => s.date >= newYear && s.date <= lastDay).sort((a, b) => a.date.localeCompare(b.date))
      // Two books in the same planned session are one session of reading.
      const sessions = rule.kind === 'readingTime' ? own : [...new Map(own.toReversed().map((s) => [s.activityId ?? s.id, s])).values()].reverse()
      let [done, metOn] = [0, null as IsoDate | null]
      for (const s of sessions) if ((done += rule.kind === 'readings' ? 1 : s.minutes ?? 0) >= target && metOn === null) metOn = s.date
      const untimed = rule.kind === 'readingTime' ? own.filter((s) => s.minutes === null).length : 0
      const amount = rule.kind === 'readings' ? plural(target, 'reading session') : formatMinutes(target)
      return {
        metOn, done, target, blocked: '', text: `${rule.kind === 'readings' ? done : formatMinutes(done)} of ${amount}`,
        why: metOn ? `${amount} logged by ${dayName(metOn)}.` : '',
        notes: untimed > 0 ? [`${plural(untimed, 'reading session has', 'reading sessions have')} no duration, so not counted.`] : [],
      }
    }
    case 'saved': {
      const nothing = { metOn: null, done: 0, target: 1, text: '', why: '', notes: [] }
      if (proof.savings === null) return { ...nothing, blocked: 'Savings are not loaded yet.' }
      const pocket = proof.savings.pockets.find((p) => p.id === rule.pocketId)
      if (!pocket && rule.pocketId !== null) return { ...nothing, blocked: 'Choose its savings pocket.' }
      const [name, currency] = pocket ? [pocket.name, pocket.currency] : ['all your pockets', 'EUR' as const]
      const ids = pocket ? [pocket.id] : proof.savings.pockets.filter((p) => p.currency === currency).map((p) => p.id)
      const saved = savedIn(ids, proof.savings)
      const share = rule.share ?? 100
      const target = rule.amount ?? (share === 0 ? 1 : pocket!.target === null ? null : Math.max(1, Math.round((pocket!.target * share) / 100)))
      if (target === null) return { ...nothing, done: saved, text: `${formatMoney(saved, currency)} saved`, blocked: `Decide the budget of ${name}.` }
      const metOn = reachedOn(ids, target, proof.savings)
      const isFirst = rule.share === 0
      return {
        metOn, done: saved, target, blocked: '', notes: [],
        text: isFirst ? (saved > 0 ? `${formatMoney(saved, currency)} saved` : 'Nothing put aside yet') : `${formatMoney(saved, currency)} of ${formatMoney(target, currency)} saved`,
        why: metOn ? (isFirst ? `The first money was put aside in ${name} on ${dayName(metOn)}.` : `${formatMoney(target, currency)} put aside in ${name} by ${dayName(metOn)}.`) : '',
      }
    }
  }
}
const inPart = (n: number) => (n > 0 ? [`${plural(n, 'session was', 'sessions were')} done only in part, so not counted.`] : [])

/** Each week of a period with its sessions, and the day it had enough of them. A week that has fewer says nothing bad about you. */
export function weekly(rule: Extract<Rule, { kind: 'weeks' }>, sessions: Activity[]): { monday: IsoDate; count: number; metOn: IsoDate | null }[] {
  return weeksIn(rule.from, rule.to).map((monday) => {
    const inWeek = sessions.filter((a) => dayOf(a) >= monday && dayOf(a) <= addDays(monday, 6))
    const enough = inWeek[rule.perWeek - 1]
    return { monday, count: inWeek.length, metOn: enough ? dayOf(enough) : null }
  })
}
/** The weeks of a rule, for drawing them. */
export const weeksOf = (goal: AnnualGoal, rule: Extract<Rule, { kind: 'weeks' }>, proof: Proof) =>
  weekly(rule, countable(goal, rule, rule.from, rule.to, proof).sessions.filter((a) => !a.partial))

export type Standing =
  | 'reached' // done, and nothing contradicts it
  | 'check' // Cadence marked it, and the records no longer prove it. You decide what is true
  | 'ready' // the records prove it, and it waits for your word
  | 'open'

/** After you say that it was not reached, Cadence never marks it by itself again: it asks. Opening one whose records changed is no correction of Cadence, so it still can. */
const wasCorrected = (m: Milestone) => { const last = m.history.findLast((e) => e.what !== 'notDone'); return last?.what === 'reopened' && last.by === 'you' }
export const marksItself = (m: Milestone) => m.rule !== null && m.byItself && !wasCorrected(m)

export function standingOf(m: Milestone, evidence: Evidence | null): Standing {
  if (m.doneOn !== null) return evidence && evidence.metOn === null && evidence.blocked === '' && m.history.findLast((e) => e.what === 'reached' || e.what === 'reopened')?.by === 'cadence' ? 'check' : 'reached'
  return evidence?.metOn ? 'ready' : 'open'
}

const write = (m: Milestone, doneOn: IsoDate | null, entry: Omit<Entry, 'on'>): Milestone =>
  ({ ...m, doneOn, history: [...m.history, { ...entry, on: doneOn, why: entry.why.trim().slice(0, LONGEST_WHY) }] })

/** You say that it was reached, and when. */
export function reach(m: Milestone, on: IsoDate, why: string, now: string, today: IsoDate): Milestone {
  if (on > today) throw new Error('That day has not come yet.')
  if (m.doneOn === null) return write(m, on, { at: now, what: 'reached', by: 'you', why })
  return m.doneOn === on && why.trim() === '' ? m : write(m, on, { at: now, what: 'date', by: 'you', why })
}
/** You say that it was not, or, with `by` cadence, its records no longer prove it. What was written before stays in the history. */
export const reopen = (m: Milestone, why: string, now: string, by: Entry['by'] = 'you'): Milestone =>
  (m.doneOn === null ? m : { ...write(m, null, { at: now, what: 'reopened', by, why }), rule: m.rule?.kind === 'saved' && m.rule.share !== undefined ? { kind: 'saved', pocketId: m.rule.pocketId, share: m.rule.share } : m.rule })

/** Its day came and you did not reach it. Nothing else changes: it stays open, and another day can be chosen whenever you want. */
export const notDone = (m: Milestone, now: string): Milestone =>
  (m.doneOn !== null || saidNotDone(m) ? m : { ...m, history: [...m.history, { at: now, what: 'notDone', on: m.targetOn, by: 'you', why: '' }] })
/** You already answered for the day it has now. A new day asks again. */
export const saidNotDone = (m: Milestone): boolean => { const last = m.history.at(-1); return m.doneOn === null && last?.what === 'notDone' && last.on === m.targetOn }

/** A part of a budget keeps the amount it was when you reached it. A bigger budget later asks for more from then on, and takes nothing back. */
const settled = (rule: Rule, { target }: Evidence): Rule => (rule.kind === 'saved' && rule.amount === undefined ? { ...rule, share: rule.share ?? 100, amount: target } : rule)

/**
 * Marks what the records prove, for milestones that mark themselves. Returns the same goal when there is nothing new,
 * so running it twice, or on two devices, writes one line. It never undoes anything.
 */
export function settle(goal: AnnualGoal, proof: Proof, now: string): AnnualGoal {
  let isNew = false
  const milestones = goal.milestones.map((m) => {
    if (m.doneOn !== null || !marksItself(m)) return m
    const evidence = evidenceOf(goal, m.rule!, proof)
    if (evidence.metOn === null) return m
    isNew = true
    return { ...write(m, evidence.metOn, { at: now, what: 'reached', by: 'cadence', why: evidence.why }), rule: settled(m.rule!, evidence) }
  })
  return isNew ? { ...goal, milestones } : goal
}

/** What a rule asks for, in words. `nameOf` = the name of a pocket, a routine or a weekly goal. */
export function describeRule(rule: Rule, nameOf: (id: string) => string | undefined = () => undefined): string {
  const linked = (only: string[] = []) => [...new Set(only.map((id) => nameOf(id) ?? 'something that is gone'))].join(' and ') || 'what helps this goal'
  const kinds = ({ exercises, only }: { exercises: Exercise[]; only?: string[] }) => `of ${exercises.length === 0 ? linked(only) : exercises.length === Object.keys(EXERCISES).length ? 'any exercise, not recovery' : exercises.map((e) => EXERCISES[e].toLowerCase()).join(', ')}`
  switch (rule.kind) {
    case 'distance': return `One session of ${EXERCISES[rule.exercise].toLowerCase()} of ${rule.km} km or more`
    case 'sessions': return `${plural(rule.count, 'completed session')} ${kinds(rule)}${rule.withResult ? ', with what you finished written down' : ''}`
    case 'weeks': return `${plural(rule.weeks, 'week')} with ${rule.perWeek} or more completed sessions ${kinds(rule)}, from ${dayName(rule.from)} to ${dayName(rule.to)}`
    case 'months': return `${plural(rule.months, 'month')} with ${rule.perMonth} or more completed sessions ${kinds(rule)}, from ${dayName(rule.from)} to ${dayName(rule.to)}`
    case 'time': return `${formatMinutes(rule.minutes)} logged in ${linked(rule.only)}`
    case 'books': return `${plural(rule.count, 'book')}${rule.languages.length > 0 ? ` in ${rule.languages.map((l) => LANGUAGES[l]).join(' or ')}` : ''} finished in the year of the goal`
    case 'reading': return `${plural(rule.weeks, 'week')} with reading on ${plural(rule.days, 'day')} or more, from ${dayName(rule.from)} to ${dayName(rule.to)}`
    case 'readings': return `${plural(rule.count, 'reading session')} logged in Reading`
    case 'readingTime': return `${formatMinutes(rule.minutes)} of reading, from sessions with a time in Reading`
    case 'saved': {
      const pocket = rule.pocketId === null ? 'all your pockets in euros together' : nameOf(rule.pocketId) ?? 'its pocket'
      if (rule.share === undefined && rule.amount !== undefined) return `An exact amount put aside in ${pocket}`
      return rule.share === 0 ? `The first money put aside in ${pocket}` : `${rule.share === undefined || rule.share === 100 ? 'The whole' : `${rule.share}% of the`} budget of ${pocket} put aside`
    }
  }
}

/** Its weeks have all passed without reaching it. It stays as it was, and stops being the next one. */
export const isOver = (m: Milestone, today: IsoDate): boolean => m.doneOn === null && m.rule !== null && 'to' in m.rule && m.rule.to < today
/** The next one in your order that can still happen. */
export const nextMilestone = (goal: AnnualGoal, today: IsoDate): Milestone | null => goal.milestones.find((m) => m.doneOn === null && !isOver(m, today)) ?? null

/** A trip as three separate facts: the money is there, it is booked, you went. One never stands for another. */
export const tripMilestones = (place: string, pocketId: string): Milestone[] => [
  createMilestone({ title: 'Save for it', group: place, rule: { kind: 'saved', pocketId }, byItself: true }),
  createMilestone({ title: 'Book it', group: place }),
  createMilestone({ title: 'Go there', group: place }),
]
