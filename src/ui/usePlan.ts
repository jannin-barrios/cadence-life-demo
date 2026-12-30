import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadDays } from '../data/loadDays'
import { loadRoadmaps } from '../data/loadRoadmaps'
import { ConflictError, type Repository } from '../data/Repository'
import { isForWeek, type Activity } from '../domain/activity'
import type { AnnualGoal } from '../domain/annualGoal'
import { withCourses, type ForCourse, type Roadmap } from '../domain/course'
import { conflictsOf, overlapsOf } from '../domain/dayChange'
import { addDays, dateInParis, timeInParis, type IsoDate } from '../domain/dates'
import { fullPlan, mapDays, type Block, type Days, type Unplaced } from '../domain/days'
import type { Goal } from '../domain/goal'
import { overlaps } from '../domain/period'
import type { DayModes, Routine } from '../domain/routine'
import { moveCards } from './motion'

/** `activities` belong to a day. `tasks` = those of a week, also the ones that you gave a time, which are then in both. `unplaced` = flexible routines that found no free time, and why. `courses` = what the sessions of a course are for. */
export type Plan = { activities: Activity[]; tasks: Activity[]; unplaced: Map<string, Unplaced>; days: Days; modes: DayModes; conflicts: Map<string, Block>; goals: Goal[]; routines: Routine[]; annualGoals: AnnualGoal[]; roadmaps: Roadmap[]; courses: Map<string, ForCourse> }

/** Everything once, for what counts or looks something up. */
export const everything = ({ activities, tasks }: Pick<Plan, 'activities' | 'tasks'>): Activity[] => [...activities, ...tasks.filter(isForWeek)]

/** Enough days to count the goals of the year, show the last two months, and find the next session of a routine that rarely repeats. */
export function yearAround(today: IsoDate): [IsoDate, IsoDate] {
  const [newYear, weeksAgo] = [`${today.slice(0, 4)}-01-01`, addDays(today, -63)]
  return [newYear < weeksAgo ? newYear : weeksAgo, addDays(today, 56)]
}

/**
 * Loads a range of days: what is stored, plus what the routines suggest.
 * After every change it reads storage again, so the screen only ever shows what was really saved.
 */
export function usePlan(repository: Repository, from: IsoDate, to: IsoDate) {
  return useStored(
    useCallback(async (): Promise<Plan> => {
      const [{ stored, routines, days }, goals, annualGoals] = await Promise.all([
        loadDays(repository, from, to),
        repository.listGoals(),
        repository.listAnnualGoals(),
      ])
      const today = dateInParis()
      const roadmaps = await loadRoadmaps(repository, annualGoals, today)
      const { activities: all, unplaced } = fullPlan(routines, days, stored, from, to, { today, now: timeInParis() })
      const { activities: planned, courses } = withCourses(all, stored, roadmaps, today)
      const activities = planned.filter((a) => !isForWeek(a))
      return {
        activities,
        tasks: planned.filter((a) => a.byWeek && a.status !== 'rescheduled'),
        roadmaps,
        courses,
        unplaced,
        days,
        modes: mapDays(from, to, days.modeOn),
        conflicts: new Map([...overlapsOf(activities), ...conflictsOf(activities, days)]),
        routines,
        annualGoals: annualGoals.sort((a, b) => a.year - b.year || a.position - b.position), // the rest is the order they are stored in
        goals: goals.filter((g) => overlaps(g, from, to)).sort((a, b) => a.title.localeCompare(b.title)),
      }
    }, [repository, from, to]),
  )
}

/** Something was written, here or by Cadence itself, so everything on screen that shows it reads it again. `detail` = who already did. */
export const RECORDS_CHANGED = 'cadence:records'

const swap = <T extends { id: string }>(list: T[], changed: T[]): T[] => list.map((old) => changed.find((c) => c.id === old.id) ?? old)
/** How the plan will look once this is saved. Only what is already in it changes. */
export const withActivities = (changed: Activity[]) => (plan: Plan): Plan => ({ ...plan, activities: swap(plan.activities, changed), tasks: swap(plan.tasks, changed) })
export const withGoal = (goal: AnnualGoal) => (plan: Plan): Plan => ({ ...plan, annualGoals: swap(plan.annualGoals, [goal]) })

const SOON = 5_000
const NOW_AND_THEN = 5 * 60_000

/** Taps that already show are saved one after another, so a quick Undo finds what it takes back, also on a slow connection. */
let inLine: Promise<unknown> = Promise.resolve()

/** What a tap will have changed, shown before it is saved. It must give the same when it is applied twice. */
type Guess<Data> = (data: Data) => Data

/**
 * Shared by every screen: loading, errors, and reloading after a change or when another device may have changed something.
 * What you see is what is stored, with the taps that are still being saved on top. One that could not be saved comes off again.
 */
export function useStored<Data>(load: () => Promise<Data>) {
  const [stored, setStored] = useState<Data | null>(null)
  const [guesses, setGuesses] = useState<Guess<Data>[]>([])
  const saved = useRef(new Set<Guess<Data>>()) // stored by now, so the next reading brings them
  const [error, setError] = useState('')
  const latestRequest = useRef(0)
  const self = useRef({}) // who tells the others

  const loadedAt = useRef(0)

  const reload = useCallback(async (afterChange = false, isQuiet = false, keepsProblem = false) => {
    const request = ++latestRequest.current
    const included = [...saved.current]
    loadedAt.current = Date.now()
    try {
      const loaded = await load()
      // If you moved to other days while this was loading, a newer request owns the screen.
      if (request !== latestRequest.current) return
      const show = () => {
        setStored(loaded)
        setGuesses((all) => (all.some((g) => included.includes(g)) ? all.filter((g) => !included.includes(g)) : all))
        included.forEach((g) => saved.current.delete(g))
        if (!keepsProblem) setError('')
      }
      if (afterChange) await moveCards(show)
      else show()
    } catch (cause) {
      if (request === latestRequest.current && !isQuiet) setError(messageOf(cause)) // without a connection, what you see stays
    }
  }, [load])

  useEffect(() => {
    setStored(null)
    setGuesses([])
    void reload()
  }, [reload])

  // You may have changed something on your other device: look again when you come back, and now and then while this stays open.
  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible' && Date.now() - loadedAt.current > SOON) void reload(false, true) }
    const timer = setInterval(look, NOW_AND_THEN)
    document.addEventListener('visibilitychange', look)
    window.addEventListener('focus', look)
    window.addEventListener('online', look)
    const lookToo = (event: Event) => { if ((event as CustomEvent).detail !== self.current) void reload(false, true) }
    window.addEventListener(RECORDS_CHANGED, lookToo)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('focus', look)
      window.removeEventListener('online', look)
      window.removeEventListener(RECORDS_CHANGED, lookToo)
    }
  }, [reload])

  /**
   * Runs a change. Returns null once it is saved, or what went wrong. The screen shows the problem too.
   * The change starts at once. `shown` only holds back redrawing the screen. `guess` shows it before it is saved.
   */
  const change = useCallback(
    async (action: () => Promise<void>, shown?: Promise<unknown>, guess?: Guess<Data>): Promise<string | null> => {
      if (guess) setGuesses((all) => [...all, guess])
      const saving = guess ? inLine.then(action) : action()
      if (guess) inLine = saving.catch(() => undefined)
      try {
        await Promise.all([saving, shown])
      } catch (cause) {
        const problem = messageOf(cause)
        if (guess) setGuesses((all) => all.filter((g) => g !== guess))
        if (cause instanceof ConflictError) await reload()
        setError(problem)
        // Maybe it was saved and only the answer was lost, so every screen looks at what is really there.
        if (!(cause instanceof ConflictError)) {
          window.dispatchEvent(new CustomEvent(RECORDS_CHANGED, { detail: self.current }))
          void reload(false, true, true)
        }
        return problem
      }
      if (guess) saved.current.add(guess)
      window.dispatchEvent(new CustomEvent(RECORDS_CHANGED, { detail: self.current }))
      await reload(true)
      return null
    },
    [reload],
  )

  const data = useMemo(() => (stored === null ? null : guesses.reduce<Data>((shown, guess) => guess(shown), stored)), [stored, guesses])
  return { data, error, reload, change }
}

export const messageOf = (cause: unknown) => (cause instanceof Error ? cause.message : 'Something went wrong.')
