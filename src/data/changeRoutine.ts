import { settleGoals } from '../domain/annualGoal'
import type { Activity } from '../domain/activity'
import { withCourses } from '../domain/course'
import { conflictsOf, overlapsOf } from '../domain/dayChange'
import { addDays, weekOf, type IsoDate, type IsoTime } from '../domain/dates'
import { fullPlan, mapDays, readDays, type Block } from '../domain/days'
import { changeAll, changeFrom, changeSeries, pastToKeep, seriesList, untouched, type Routine, type RoutineInput, type Series, type SeriesPatch, type SeriesScope } from '../domain/routine'
import { isSame } from '../domain/stamp'
import { loadDays } from './loadDays'
import { loadRoadmaps } from './loadRoadmaps'
import type { Repository } from './Repository'

const [EARLIEST, LATEST]: IsoDate[] = ['0001-01-01', '9999-12-31']

/** Gives everything back as it was, except what you recorded in the meantime. */
export type Undo = () => Promise<void>
type RoutineChange = { activities: Activity[]; routines: Routine[]; remove: Activity[]; before: { routines: Routine[]; activities: Activity[] } }

/** Stored days that only repeated the old routine. They go, so the new version takes their place. `also` is a day that must change with it. */
function toLetGo(routine: Routine, stored: Activity[], from: IsoDate, also?: Activity): Activity[] {
  const chosen = stored.find((a) => a.id === also?.id && a.status === 'open')
  return [...new Set([...untouched(routine, stored, routine.byWeek ? weekOf(from)[0]! : from), ...(chosen ? [chosen] : [])])]
}

async function saveChange(repository: Repository, { activities, routines, remove, before }: RoutineChange): Promise<Undo> {
  await repository.save({ activities, routines, remove: { activities: remove } })
  return async () => {
    const [nowRoutines, stored] = await Promise.all([repository.listRoutines(), repository.listActivities(EARLIEST!, LATEST!)])
    const current = routines.map((changed) => nowRoutines.find((r) => r.id === changed.id))
    if (current.some((r, i) => !r || !isSame(r, routines[i]))) throw new Error('This routine changed again after that, so nothing was undone.')
    const restored = current.flatMap((r) => { const was = before.routines.find((b) => b.id === r!.id); return was ? [{ ...was, stamp: r!.stamp }] : [] })
    const added = current.flatMap((r) => (before.routines.some((b) => b.id === r!.id) ? [] : [r!]))
    const written = activities.flatMap((changed) => { const now = stored.find((a) => a.id === changed.id); return now && isSame(now, changed) ? [now] : [] }) // what you changed since is yours
    const back = written.flatMap((now) => { const was = before.activities.find((a) => a.id === now.id); return was ? [{ ...was, stamp: now.stamp }] : [] })
    const gone = written.filter((now) => !before.activities.some((a) => a.id === now.id))
    const left = stored.filter((a) => !gone.includes(a))
    // What was recorded on a new part goes with the part that covers its day again.
    const handedOver = left.filter((a) => added.some((r) => r.id === a.routineId)).map((a) => ({ ...a, routineId: (before.routines.findLast((r) => a.routineDate !== null && r.startsOn <= a.routineDate) ?? before.routines[0]!).id }))
    const ids = new Set([...before.routines, ...added].map((r) => r.id))
    const isTaken = (a: Activity) => left.some((o) => o.id === a.id || (a.routineDate !== null && o.routineDate === a.routineDate && ids.has(o.routineId ?? '')))
    await repository.save({
      routines: restored,
      activities: [...back, ...handedOver, ...remove.filter((a) => !isTaken(a)).map((a) => ({ ...a, stamp: undefined }))],
      remove: { routines: added, activities: gone },
    })
  }
}

/** The past is written down in the same save, so it never changes. */
async function wholeChange(repository: Repository, series: Series, changed: Routine[], today: IsoDate, also?: Activity, forget: string[] = [], keeps?: string[]): Promise<RoutineChange> {
  const [yesterday, first] = [addDays(today, -1), series.parts[0]!.startsOn]
  const [stored, marks, settings] = await Promise.all([repository.listActivities(EARLIEST!, LATEST!), repository.listMarks(first, yesterday), repository.daySettings()])
  const days = readDays(marks, settings)
  const past = series.parts.flatMap((part) => pastToKeep(part, mapDays(part.startsOn, yesterday, days.countedOn), stored, today, days.isRelaxed))
  const leaving = keeps ? series.parts.flatMap((part) => part.annualGoalIds).filter((id) => !keeps.includes(id)) : []
  // Parts that ended keep their own links, unless a link was a mistake.
  const mistaken = series.parts.filter((part) => !changed.some((r) => r.id === part.id) && part.annualGoalIds.some((id) => forget.includes(id)))
    .map((part) => ({ ...part, annualGoalIds: part.annualGoalIds.filter((id) => !forget.includes(id)) }))
  return {
    activities: [...past, ...settleGoals(series.parts, leaving, stored, forget)],
    routines: [...changed, ...mistaken],
    remove: [...new Set(series.parts.flatMap((part) => toLetGo(part, stored, today, also)))],
    before: { routines: series.parts, activities: stored },
  }
}
async function changeAfter(repository: Repository, parts: Routine[], changed: Routine[], from: IsoDate, also?: Activity): Promise<RoutineChange> {
  const stored = await repository.listActivities(from, LATEST!)
  return { activities: [], routines: changed, remove: [...new Set(parts.flatMap((part) => toLetGo(part, stored, from, also)))], before: { routines: parts, activities: stored } }
}

/**
 * The whole routine, from today on.
 * A goal that it stops helping keeps the sessions already done, except the goals in `forget`.
 */
export const changeWholeRoutine = async (repository: Repository, series: Series, input: RoutineInput, today: IsoDate, also?: Activity, forget: string[] = []): Promise<Undo> =>
  saveChange(repository, await wholeChange(repository, series, changeAll(series, input, today), today, also, forget, input.annualGoalIds))

/** One day and all the following ones. */
export const changeRoutineFrom = async (repository: Repository, routine: Routine, input: RoutineInput, from: IsoDate, also?: Activity): Promise<Undo> =>
  saveChange(repository, await changeAfter(repository, [routine], changeFrom(routine, input, from), from, also))

/** One session that a change of its series would change. null = there was none, or there is none any more. */
export type ChangedSession = { before: Activity | null; after: Activity | null }
export type SeriesPreview = {
  scope: SeriesScope
  until: IsoDate // how far it was looked at. The change itself has no end
  sessions: ChangedSession[]
  staying: { done: number; own: number } // recorded, and changed by hand
  inTheWay: { activity: Activity; block: Block }[] // what is new to run into something
  save: () => Promise<Undo>
}
export type SeriesRequest = { activity: Activity; patch: SeriesPatch; scope: SeriesScope; today: IsoDate; now: IsoTime }
const DAYS_LOOKED_AT = 364
const SHOWN = ['plannedDate', 'plannedStart', 'plannedLatest', 'plannedMinutes', 'title', 'category', 'note', 'commitment', 'goalId', 'exercise'] as const
const looksOf = (a: Activity | undefined) => a && SHOWN.map((field) => a[field])

/** Works out every session that changes, before anything is saved. */
export async function previewSeries(repository: Repository, { activity, patch, scope, today, now }: SeriesRequest): Promise<SeriesPreview> {
  const until = addDays(today, DAYS_LOOKED_AT)
  const [routines, annualGoals, { days, stored }] = await Promise.all([repository.listRoutines(), repository.listAnnualGoals(), loadDays(repository, weekOf(today)[0]!, until)])
  const series = seriesList(routines, today).find((s) => s.parts.some((r) => r.id === activity.routineId))
  const part = series?.parts.find((r) => r.id === activity.routineId)
  if (!series || !part) throw new Error('This routine is not there any more.')
  // On another day of the week, its own week or month changes too, from today at the earliest.
  const start = part.monthWeek !== null ? `${activity.routineDate!.slice(0, 7)}-01` : weekOf(activity.routineDate!)[0]!
  const from = scope === 'all' ? today : patch.weekdays && !part.byWeek ? [start, today].sort().at(-1)! : activity.routineDate!
  const changed = changeSeries(series, patch, scope, part, from, days.countedOn(activity.plannedDate), today)
  const change = scope === 'all' ? await wholeChange(repository, series, changed, today, activity) : await changeAfter(repository, series.parts.filter((r) => r.startsOn >= part.startsOn), changed, part.byWeek ? weekOf(from)[0]! : from, activity)

  const roadmaps = await loadRoadmaps(repository, annualGoals, today)
  const planWith = (all: Routine[], kept: Activity[]) => withCourses(fullPlan(all, days, kept, weekOf(today)[0]!, until, { today, now }).activities, kept, roadmaps, today).activities
  const ids = new Set([...series.parts, ...change.routines].map((r) => r.id))
  const first = part.byWeek ? weekOf(from)[0]! : from
  const isNext = (a: Activity) => ids.has(a.routineId ?? '') && a.routineDate !== null && a.routineDate >= first && a.status === 'open'
  const removed = new Set(change.remove.map((a) => a.id))
  const [before, after] = [
    planWith(routines, stored),
    planWith([...routines.map((r) => change.routines.find((c) => c.id === r.id) ?? r), ...change.routines.filter((c) => !routines.some((r) => r.id === c.id))], [...stored.filter((a) => !removed.has(a.id)), ...change.activities.filter((a) => !stored.some((s) => s.id === a.id))]),
  ]
  const keyOf = (a: Activity) => (!patch.weekdays ? a.routineDate! : part.monthWeek !== null ? a.routineDate!.slice(0, 7) : weekOf(a.routineDate!)[0]!)
  const [was, will] = [before, after].map((list) => new Map(list.filter(isNext).map((a) => [keyOf(a), a]))) as [Map<string, Activity>, Map<string, Activity>]
  const sessions = [...new Set([...was.keys(), ...will.keys()])].sort().filter((key) => !isSame(looksOf(was.get(key)) ?? null, looksOf(will.get(key)) ?? null)).map((key) => ({ before: was.get(key) ?? null, after: will.get(key) ?? null }))
  const [clashedBefore, clashes] = [before, after].map((list) => new Map([...overlapsOf(list), ...conflictsOf(list, days)])) as [Map<string, Block>, Map<string, Block>]
  const staying = stored.filter((a) => ids.has(a.routineId ?? '') && a.routineDate !== null && a.routineDate >= first && !removed.has(a.id))
  return {
    scope, until, sessions,
    staying: { done: staying.filter((a) => a.status !== 'open').length, own: staying.filter((a) => a.status === 'open').length },
    inTheWay: sessions.flatMap(({ before, after }) => {
      const block = after && clashes.get(after.id)
      return !block || (before && clashedBefore.get(before.id)?.title === block.title) ? [] : [{ activity: after, block }]
    }),
    save: () => saveChange(repository, change),
  }
}

/** Deletes a routine for good. What you did stays, in the calendar and in its goals. */
export async function deleteRoutine(repository: Repository, parts: Routine[]): Promise<void> {
  const stored = await repository.listActivities(EARLIEST!, LATEST!)
  const settled = new Map(settleGoals(parts, parts.flatMap((part) => part.annualGoalIds), stored).map((a) => [a.id, a]))
  // A session that took its kind of exercise from the routine writes it down before the routine goes.
  for (const a of stored) {
    const exercise = parts.find((part) => part.id === a.routineId)?.exercise
    if (a.status === 'completed' && a.exercise === null && exercise) settled.set(a.id, { ...(settled.get(a.id) ?? a), exercise })
  }
  await repository.save({ activities: [...settled.values()], remove: { routines: parts } })
}
