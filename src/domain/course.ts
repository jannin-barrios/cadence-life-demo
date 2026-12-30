import type { Activity } from './activity'
import type { AnnualGoal } from './annualGoal'
import { addDays, daysUntil, type IsoDate } from './dates'
import type { Days } from './days'
import { createMilestone, LONGEST_WHY, type Course, type Milestone, type Unit } from './milestone'
import { runsOn, type Routine } from './routine'

/**
 * One course or project after another, each one a milestone of a goal of the year.
 *  - Its sessions are the ones of the routine that helps that goal and is written down as a course. Nothing else counts them.
 *  - Its days are estimates. One that passes moves on, and the courses after it wait, so there are never two at once.
 *  - It asks for a few sessions. The week after them is free, and is only offered when one of them did not happen.
 *  - Sessions never finish a course: only you do.
 */
export type CourseState = 'planned' | 'active' | 'paused' | 'completed'
export type OfCourse = Milestone & { course: Course }
export type CourseView = {
  milestone: OfCourse
  state: CourseState
  start: IsoDate | null // the day it began, or its first session if all goes as planned
  finish: IsoDate | null // the day you finished it, or about when. null = it waits
  done: Activity[] // in full
  helps: Milestone | null // what it prepares
  isMoved: boolean // it waits for another one, so it is later than what you wrote
  needsDay: boolean // there is no session near its start. You choose another moment
}
export type Roadmap = { goal: AnnualGoal; routines: Routine[]; courses: CourseView[]; /** What each day of the routine is for. null = nothing to do with a course. */ on: (date: IsoDate) => { view: CourseView | null; kind: 'session' | 'catch-up' | 'free' } | null }

export const DEFAULT_SESSIONS = 3
const LOOK_AHEAD = 70 // days
export const NEW_COURSE: Course = { kind: 'course', units: [], helps: null, next: '', startOn: null, startedOn: null, pausedOn: null, sessions: DEFAULT_SESSIONS, goalId: null }

export const isOfCourse = (m: Milestone): m is OfCourse => m.course !== null
export const coursesOf = (goal: AnnualGoal): OfCourse[] => goal.milestones.filter(isOfCourse)
export const teaches = (r: Routine, goal: AnnualGoal) => r.tracking === 'course' && !r.proposed && r.annualGoalIds.includes(goal.id)
export const leftOf = ({ milestone, done }: CourseView) => Math.max(0, milestone.course.sessions - done.length)

const dayOf = (a: Activity) => a.completedOn ?? a.plannedDate
const later = (...dates: (IsoDate | null)[]) => dates.filter((d) => d !== null).sort().at(-1)!

/** `activities` = everything stored since the first course began. */
export function roadmapOf(goal: AnnualGoal, allRoutines: Routine[], activities: Activity[], days: Days, today: IsoDate): Roadmap {
  const routines = allRoutines.filter((r) => teaches(r, goal))
  const own = [...new Map(activities.map((a) => [a.id, a])).values()].filter((a) => routines.some((r) => r.id === a.routineId))
  const runs = (date: IsoDate) => !days.isRelaxed(date) && routines.some((r) => runsOn(r, date, days.countedOn(date)))
  const firstRun = (from: IsoDate) => { for (let i = 0; i < LOOK_AHEAD; i++) if (runs(addDays(from, i))) return addDays(from, i); return null }
  const list = coursesOf(goal).sort((a, b) => (a.course.startOn ?? '9999').localeCompare(b.course.startOn ?? '9999'))

  // Each session is for the course that was open on that day. Studying one for the first time also begins it.
  const began = new Map(list.map((m) => [m.id, m.course.startedOn]))
  const done = new Map(list.map((m) => [m.id, [] as Activity[]]))
  for (const a of own.filter((o) => o.status === 'completed').sort((x, y) => dayOf(x).localeCompare(dayOf(y)))) {
    const day = dayOf(a)
    const open = list.filter((m) => began.get(m.id) != null && began.get(m.id)! <= day && (m.doneOn === null || day <= m.doneOn) && (m.course.pausedOn === null || day <= m.course.pausedOn))
      .sort((x, y) => began.get(x.id)!.localeCompare(began.get(y.id)!)).at(-1)
      ?? list.find((m) => (m.doneOn === null || day <= m.doneOn) && began.get(m.id) === null && m.course.startOn !== null && m.course.startOn <= day)
    if (!open) continue
    if (began.get(open.id) === null) began.set(open.id, day)
    if (!a.partial) done.get(open.id)!.push(a)
  }

  const stateOf = (m: OfCourse): CourseState => (m.doneOn !== null ? 'completed' : m.course.pausedOn !== null ? 'paused' : began.get(m.id) !== null ? 'active' : 'planned')
  const weeks = (m: OfCourse) => 7 * Math.max(1, m.course.sessions - done.get(m.id)!.length)
  const isBusy = list.some((m) => stateOf(m) === 'active')
  let free: IsoDate | null = null // the first day for another one
  for (const m of list) {
    const state = stateOf(m)
    if (state === 'active') free = later(free, addDays(later(m.targetOn ?? addDays(today, weeks(m)), today), 1))
    if (state === 'paused' && !isBusy) free = later(free, addDays(today, weeks(m) + 1))
  }
  const courses = list.map((milestone): CourseView => {
    const state = stateOf(milestone)
    const { course, targetOn, doneOn } = milestone
    const base = { milestone, state, done: done.get(milestone.id)!, helps: goal.milestones.find((m) => m.id === course.helps) ?? null, isMoved: false, needsDay: false }
    if (state !== 'planned') return { ...base, start: began.get(milestone.id) ?? null, finish: state === 'completed' ? doneOn : state === 'paused' ? null : targetOn ?? addDays(today, weeks(milestone)) }
    if (course.startOn === null) return { ...base, start: null, finish: null }
    const wanted = later(course.startOn, free, today)
    const found = firstRun(wanted)
    const start = found ?? wanted
    const isMoved = daysUntil(start, course.startOn) >= 7
    // It keeps the end you wrote while its sessions and one spare week fit before it.
    const needed = addDays(start, 7 * course.sessions)
    const finish = targetOn === null ? needed : isMoved ? later(targetOn, needed) : later(targetOn, start)
    free = addDays(finish, 1)
    return { ...base, start, finish, isMoved, needsDay: found === null }
  })

  const recorded = new Set(own.filter((a) => a.status !== 'open' && a.routineDate !== null).map((a) => a.routineDate))
  const movedAhead = own.filter((a) => a.status === 'open' && a.routineDate === null && a.plannedDate >= today)
  function kindOn(view: CourseView, date: IsoDate) {
    let slots = 0
    let sure = view.done.length + movedAhead.filter((a) => a.plannedDate >= view.start!).length // done, or still to come
    for (let day = view.start!; day <= date; day = addDays(day, 1)) {
      if (!runs(day)) continue
      const kind = slots < view.milestone.course.sessions ? 'session' : sure < view.milestone.course.sessions ? 'catch-up' : 'free'
      if (day === date) return kind
      if (kind === 'session') slots++
      if (kind !== 'free' && day >= today && !recorded.has(day)) sure++
    }
    return 'free'
  }
  return {
    goal, routines, courses,
    on(date) {
      const begun = courses.filter((v) => v.start !== null && v.start <= date)
      const view = begun.filter((v) => v.state !== 'completed' || date <= v.finish!).sort((a, b) => a.start!.localeCompare(b.start!)).at(-1)
      if (view) return { view, kind: view.state === 'paused' && date >= view.milestone.course.pausedOn! ? 'free' : kindOn(view, date) }
      // Between two courses the hour is yours. Once the last one is finished, or before the first, the routine is like any other.
      return begun.length > 0 && courses.some((v) => v.start !== null && v.start > date) ? { view: null, kind: 'free' } : null
    },
  }
}

/** What a session of the plan is for. */
export type ForCourse = { view: CourseView; goal: AnnualGoal; isCatchUp: boolean }

/**
 * The plan with its courses: the sessions a course needs, a free hour when it needs none, and a spare one as optional when one did not happen.
 * Something that you recorded, or changed for a day ahead, always stays.
 */
export function withCourses(activities: Activity[], stored: Activity[], roadmaps: Roadmap[], today: IsoDate): { activities: Activity[]; courses: Map<string, ForCourse> } {
  const courses = new Map<string, ForCourse>()
  if (roadmaps.length === 0) return { activities, courses }
  const own = new Set(stored.map((a) => a.id))
  return {
    courses,
    activities: activities.flatMap((a) => {
      const map = roadmaps.find((r) => r.routines.some((routine) => routine.id === a.routineId))
      if (!map) return [a]
      const was = map.courses.find((v) => v.done.some((d) => d.id === a.id))
      const now = was ? { view: was, kind: 'session' as const } : map.on(a.status === 'completed' ? dayOf(a) : a.plannedDate)
      if (now === null) return [a]
      const mayGo = a.status === 'open' && a.routineDate !== null && (!own.has(a.id) || a.plannedDate < today)
      if (now.kind === 'free' && mayGo) return []
      const isCatchUp = now.kind === 'catch-up' && a.status === 'open' && a.routineDate !== null
      if (now.view) courses.set(a.id, { view: now.view, goal: map.goal, isCatchUp })
      const goalId = now.view?.milestone.course.goalId
      return [a.status !== 'open' ? a : { ...a, optional: a.optional || isCatchUp, goalId: goalId ?? a.goalId }]
    }),
  }
}

/** The course to look at now: the open one, the one that waits, or the next. */
export const currentOf = ({ courses }: Roadmap): CourseView | null =>
  courses.find((v) => v.state === 'active') ?? courses.find((v) => v.state === 'paused') ?? courses.filter((v) => v.state === 'planned').sort((a, b) => (a.start ?? '9999').localeCompare(b.start ?? '9999'))[0] ?? null

/** The two days of a course in the calendar. The first one is the day of its first session, and it adds no hour. */
export type CourseDate = { id: string; goal: AnnualGoal; view: CourseView; kind: 'start' | 'finish'; date: IsoDate; state: 'open' | 'reached' | 'passed' }
export function courseDates(roadmaps: Roadmap[], today: IsoDate): CourseDate[] {
  return roadmaps.flatMap(({ goal, courses }) => courses.flatMap((view): CourseDate[] => {
    const { milestone, state, start, finish } = view
    const at = (kind: CourseDate['kind'], date: IsoDate | null, how: CourseDate['state']): CourseDate[] => (date === null ? [] : [{ id: `${milestone.id} ${kind}`, goal, view, kind, date, state: how }])
    return [...at('start', start, state === 'planned' ? 'open' : 'reached'), ...at('finish', finish, state === 'completed' ? 'reached' : finish !== null && finish < today ? 'passed' : 'open')]
  })).sort((a, b) => a.date.localeCompare(b.date))
}

const withCourse = (goal: AnnualGoal, id: string, change: (m: OfCourse) => Partial<Milestone>): AnnualGoal => ({ ...goal, milestones: goal.milestones.map((m) => (m.id === id && isOfCourse(m) ? { ...m, ...change(m) } : m)) })

export function startCourse({ goal, courses }: Roadmap, id: string, on: IsoDate): AnnualGoal {
  const other = courses.find((v) => v.state === 'active' && v.milestone.id !== id)
  if (other) throw new Error(`“${other.milestone.title}” is still open. Finish it or pause it first.`)
  return withCourse(goal, id, ({ course }) => ({ course: { ...course, startedOn: course.startedOn ?? on, pausedOn: null } }))
}
/** What you did stays. The courses after it wait too. */
export const pauseCourse = (goal: AnnualGoal, { milestone, start }: CourseView, today: IsoDate): AnnualGoal =>
  withCourse(goal, milestone.id, ({ course }) => ({ course: { ...course, startedOn: course.startedOn ?? start, pausedOn: today } }))
/** It goes on with what is left, one session a week, and never with more to make up for the time off. */
export function resumeCourse(map: Roadmap, view: CourseView, today: IsoDate): AnnualGoal {
  const goal = startCourse(map, view.milestone.id, today)
  return withCourse(goal, view.milestone.id, (m) => ({ targetOn: later(m.targetOn, addDays(today, 7 * Math.max(1, leftOf(view)))) }))
}

export type CourseInput = Pick<Course, 'kind' | 'units' | 'helps' | 'next' | 'startOn' | 'sessions' | 'goalId'> & Pick<Milestone, 'title' | 'targetOn' | 'note' | 'group'>
export const LONGEST_URL = 500
export const MOST_UNITS = 10
function cleanUnits(units: Unit[]): Unit[] {
  const kept = units.map((u) => ({ ...u, title: u.title.trim().slice(0, 200), url: u.url.trim() })).filter((u) => u.title !== '' || u.url !== '')
  if (kept.length > MOST_UNITS) throw new Error(`Up to ${MOST_UNITS} courses fit in one.`)
  for (const { title, url } of kept) {
    if (title === '') throw new Error('Say which course the link opens.')
    if (url !== '' && (!/^https?:\/\/\S+$/i.test(url) || url.length > LONGEST_URL)) throw new Error('The link must begin with https://')
  }
  return kept
}
function cleanCourse({ title, targetOn, note, group, ...input }: CourseInput, before: Course): Pick<Milestone, 'title' | 'targetOn' | 'isOfficial' | 'note' | 'group'> & { course: Course } {
  const name = title.trim()
  if (name === '') throw new Error('Say what it is about.')
  if (!Number.isInteger(input.sessions) || input.sessions < 1 || input.sessions > 30) throw new Error('Plan from 1 to 30 sessions.')
  const start = before.startedOn ?? input.startOn
  if (start !== null && targetOn !== null && targetOn < start) throw new Error('It ends before it begins.')
  return { title: name, targetOn, isOfficial: false, note: note.trim().slice(0, LONGEST_WHY), group: group.trim().slice(0, 100), course: { ...before, ...input, units: cleanUnits(input.units), next: input.next.trim().slice(0, LONGEST_WHY) } }
}
export const editCourse = (goal: AnnualGoal, id: string, input: CourseInput): AnnualGoal => withCourse(goal, id, ({ course }) => cleanCourse(input, course))
export function createCourse(input: CourseInput): Milestone {
  const { course, ...milestone } = cleanCourse(input, NEW_COURSE)
  return { ...createMilestone(milestone), course }
}
