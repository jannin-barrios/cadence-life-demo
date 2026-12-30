import { expect, it } from 'vitest'
import { previewSeries } from '../../src/data/changeRoutine'
import { createLocalRepository } from '../../src/data/localRepository'
import type { Repository } from '../../src/data/Repository'
import { complete, isForWeek, markNotCompleted, moveTo, planActivity, skip, waitingForYou, type Activity } from '../../src/domain/activity'
import { fromBackup, toBackup } from '../../src/domain/backup'
import { consistencyOf } from '../../src/domain/consistency'
import { fullPlan, NO_DAY_SETTINGS, readDays, sessionsOf, type DayMarks } from '../../src/domain/days'
import { deadlinesOf, missDeadline, moveDeadline, reachDeadline } from '../../src/domain/deadline'
import { createAnnualGoal } from '../../src/domain/annualGoal'
import { NO_FOOD } from '../../src/domain/food/data'
import { createMilestone } from '../../src/domain/milestone'
import { changeFrom, createRoutine, pastToKeep, seriesList, type Routine, type RoutineInput } from '../../src/domain/routine'
import { routineInput } from './samples'

const ALL = ['work', 'school', 'vacation'] as const
const TODAY = '2027-03-03' // a Wednesday
const task = (more: Partial<RoutineInput> = {}) => createRoutine({ ...routineInput, title: 'Show one drawing', category: 'personal', tracking: 'simple', modes: [...ALL], start: '18:00', latest: '20:00', minutes: null, byWeek: true, startsOn: '2027-01-04', ...more })
const planOf = (routines: Routine[], stored: Activity[] = [], from = '2027-03-01', to = '2027-03-21', marks: DayMarks = {}) => fullPlan(routines, readDays(marks, NO_DAY_SETTINGS), stored, from, to, { today: TODAY, now: '09:00' }).activities
const look = (list: Activity[]) => list.map((a) => `${a.plannedDate} ${a.plannedStart ?? '-'} ${a.status}`)

it('is one task in each week, with no day and no hours, whatever the form still had', () => {
  const plan = planOf([task()])
  expect(look(plan)).toEqual(['2027-03-01 - open', '2027-03-08 - open', '2027-03-15 - open'])
  expect(plan.every(isForWeek)).toBe(true)
  expect(look(planOf([task({ everyWeeks: 2 })]))).toEqual(['2027-03-01 - open', '2027-03-15 - open'])
  expect(look(planOf([task({ startsOn: '2027-03-11' })]))).toEqual(['2027-03-08 - open', '2027-03-15 - open']) // the week that it starts in
})
it('done on a Tuesday, it is done for its week, on that Tuesday, and does not come back on Sunday', () => {
  const [first] = planOf([task()])
  const done = complete(first!, '2027-03-02T17:00:00Z')
  expect(done).toMatchObject({ status: 'completed', completedOn: '2027-03-02', plannedStart: null, actualMinutes: null })
  expect(look(planOf([task(), ...[]], []))).toHaveLength(3)
  const again = planOf([{ ...task(), id: first!.routineId! }], [done])
  expect(look(again)).toEqual(['2027-03-01 - completed', '2027-03-08 - open', '2027-03-15 - open'])
  expect(complete(first!, '2027-03-20T10:00:00Z').completedOn).toBe('2027-03-07') // ticked later, it still belongs to its own week
})
it('a week that was missed is not a queue, and not done or skipped only answers for that week', () => {
  const routine = task()
  const plan = planOf([routine], [], '2027-02-15', '2027-03-14')
  expect(waitingForYou(plan, TODAY)).toEqual([])
  const thisWeek = plan.find((a) => a.plannedDate === '2027-03-01')!
  for (const answer of [skip, markNotCompleted]) expect(look(planOf([routine], [answer(thisWeek)])).slice(1)).toEqual(['2027-03-08 - open', '2027-03-15 - open'])
  expect(consistencyOf([routine.id], plan, '2027-02-15', TODAY)).toMatchObject({ expected: 2, done: 0 }) // the present week can still be done
})
it('takes a day and an hour without becoming another task, gives them back, and only another week is a move', () => {
  const routine = task()
  const [first] = planOf([routine])
  const [timed, ...none] = moveTo(first!, '2027-03-04', '10:30')
  expect(none).toEqual([])
  expect(timed).toMatchObject({ id: first!.id, plannedDate: '2027-03-04', plannedStart: '10:30', byWeek: true, routineDate: '2027-03-01' })
  expect(look(planOf([routine], [timed!]))).toEqual(['2027-03-04 10:30 open', '2027-03-08 - open', '2027-03-15 - open'])
  expect(moveTo(timed!, '2027-03-05', null)).toMatchObject([{ plannedDate: '2027-03-01', plannedStart: null }])
  const [was, copy] = moveTo(first!, '2027-03-11', null)
  expect([was, copy]).toMatchObject([{ status: 'rescheduled', plannedDate: '2027-03-01' }, { status: 'open', plannedDate: '2027-03-08', byWeek: true }])
})
it('is optional in a week that is all free, there in a week that is only partly free, and asks for one session', () => {
  const free = (dates: string[]): DayMarks => Object.fromEntries(dates.map((d) => [d, { mode: 'vacation' as const, countsAs: null, relaxed: true }]))
  const week = ['2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13', '2027-03-14']
  const second = (marks: DayMarks, routine = task()) => planOf([routine], [], '2027-03-08', '2027-03-14', marks).map((a) => a.optional)
  expect([second(free(week)), second(free(week.slice(3)))]).toEqual([[true], [false]])
  expect(second({}, task({ priority: 'low' }))).toEqual([true]) // "if there is time" is never missed
  expect(second(free(week), task({ modes: ['work'] }))).toEqual([]) // it is not for vacation
  expect(sessionsOf([task()], readDays({}, NO_DAY_SETTINGS), week)).toEqual({ now: 1, usual: 1 })
})
it('says what to do in each week, in order and again from the first, also after its rule changes', () => {
  const routine = task({ steps: ['Ask', ' Visit ', '', 'Choose'], startsOn: '2027-03-01' })
  const notes = (routines: Routine[]) => planOf(routines, [], '2027-03-01', '2027-04-04').map((a) => a.note)
  expect(notes([routine])).toEqual(['Ask', 'Visit', 'Choose', 'Ask', 'Visit'])
  const { id: _, ...input } = routine
  expect(notes(changeFrom(routine, { ...input, title: 'Another name' }, '2027-03-10'))).toEqual(['Ask', 'Visit', 'Choose', 'Ask', 'Visit'])
})
it('writes down only the weeks that are over', () => {
  expect(pastToKeep(task({ startsOn: '2027-02-17' }), {}, [], TODAY).map((a) => a.plannedDate)).toEqual(['2027-02-15', '2027-02-22'])
})
it('refuses a class or a course without its own day, and keeps a single task of the week in its Monday', () => {
  expect(() => task({ tracking: 'course' })).toThrow('its own day')
  const input = { title: 'Buy film', category: 'personal', note: '', plannedDate: '2027-03-04', plannedStart: null, plannedMinutes: null, goalId: null, byWeek: true } as const
  expect(planActivity(input)).toMatchObject({ byWeek: true, plannedDate: '2027-03-01' })
  expect(() => planActivity({ ...input, commitment: 'class', plannedMinutes: 60 })).toThrow()
})

// ── a whole series ──────────────────────────────────────────────────────────
function store(routines: Routine[], activities: Activity[] = [], modes: DayMarks = {}): Repository {
  const values = new Map<string, string>()
  return createLocalRepository({ getItem: (k) => values.get(k) ?? null, setItem: (k, v) => void values.set(k, v) }, 'test', () => ({ activities, routines, goals: [], annualGoals: [], transactions: [], scheduledPayments: [], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null, modes, daySettings: null, ...NO_FOOD }))
}
const shop = (more: Partial<RoutineInput> = {}) => createRoutine({ ...routineInput, title: 'Market', category: 'food', tracking: 'simple', modes: [...ALL], weekdays: [5], start: '17:00', minutes: 45, startsOn: '2027-01-04', ...more })
const at = async (repository: Repository, date: string) => planOf(await repository.listRoutines(), await repository.listActivities('2027-01-01', '2027-12-31'), '2027-02-01', '2027-04-30').find((a) => a.routineDate === date || a.plannedDate === date)
const everything = async (repository: Repository) => JSON.stringify([await repository.listRoutines(), await repository.listActivities('2027-01-01', '2028-12-31')], (key, value: unknown) => (key === 'stamp' ? undefined : value))
const asked = (activity: Activity, scope: 'following' | 'all', patch: object) => ({ activity, patch, scope, today: TODAY, now: '09:00' })

it('moves every session from one day on to another day and hour, shows each one first, and Undo gives all of it back', async () => {
  const market = shop()
  const all = planOf([market], [], '2027-02-01', '2027-04-30')
  const done = complete(all.find((a) => a.plannedDate === '2027-02-26')!, '2027-02-26T18:00:00Z')
  const [own] = moveTo(all.find((a) => a.plannedDate === '2027-03-19')!, '2027-03-19', '19:15')
  const repository = store([market], [done, own!])
  const before = await everything(repository)
  const preview = await previewSeries(repository, asked((await at(repository, '2027-03-05'))!, 'following', { weekdays: [6], start: '12:00' }))
  expect(preview.sessions[0]).toMatchObject({ before: { plannedDate: '2027-03-05', plannedStart: '17:00' }, after: { plannedDate: '2027-03-06', plannedStart: '12:00', plannedMinutes: 45 } })
  expect(preview.staying).toEqual({ done: 0, own: 1 })
  expect(await everything(repository)).toBe(before) // looking changes nothing
  const undo = await preview.save()
  const plan = planOf(await repository.listRoutines(), await repository.listActivities('2027-01-01', '2027-12-31'), '2027-02-22', '2027-03-28')
  expect(plan.map((a) => `${a.plannedDate} ${a.plannedStart} ${a.status}`)).toEqual(expect.arrayContaining(['2027-02-26 17:00 completed', '2027-03-06 12:00 open', '2027-03-13 12:00 open', '2027-03-19 19:15 open', '2027-03-27 12:00 open']))
  expect(plan.filter((a) => a.plannedDate >= '2027-03-01' && a.plannedDate <= '2027-03-14')).toHaveLength(2) // and none twice
  await undo()
  expect(await everything(repository)).toBe(before)
})
it('the entire series: every part keeps what is its own, and a kind of day with its own hour only changes there', async () => {
  const [first, second] = changeFrom(shop({ variants: { school: { start: '18:45' } } }), { ...routineInput, title: 'Big market', category: 'food', tracking: 'simple', modes: [...ALL], weekdays: [5], start: '16:00', minutes: 90 }, '2027-04-02')
  const repository = store([first!, second!])
  const preview = await previewSeries(repository, asked((await at(repository, '2027-03-05'))!, 'all', { commitment: 'confirmed' }))
  await preview.save()
  expect((await repository.listRoutines()).map((r) => [r.title, r.start, r.minutes, r.commitment])).toEqual([['Market', '17:00', 45, 'confirmed'], ['Big market', '16:00', 90, 'confirmed']])
  const school = store([first!, second!], [], { '2027-03-05': { mode: 'school', countsAs: null, relaxed: false } })
  const own = await previewSeries(school, asked((await at(school, '2027-03-05'))!, 'all', { start: '19:30' }))
  await own.save()
  expect((await school.listRoutines())[0]).toMatchObject({ start: '17:00', variants: { school: { start: '19:30' } } })
  expect(seriesList(await school.listRoutines(), TODAY)).toHaveLength(1)
})
it('says what it would run into, and what you did after the change survives its Undo', async () => {
  const market = shop()
  const yoga = createRoutine({ ...routineInput, title: 'Yoga', modes: [...ALL], weekdays: [6], start: '12:15', minutes: 60, startsOn: '2027-03-10', endsOn: '2027-03-14' })
  const repository = store([market, yoga])
  const preview = await previewSeries(repository, asked((await at(repository, '2027-03-05'))!, 'following', { weekdays: [6], start: '12:00' }))
  expect(preview.inTheWay.map(({ activity, block }) => [activity.plannedDate, block.title])).toEqual([['2027-03-13', 'Yoga']])
  const undo = await preview.save()
  await repository.save({ activities: [complete((await at(repository, '2027-03-06'))!, '2027-03-06T12:00:00Z')] })
  await undo()
  const stored = await repository.listActivities('2027-01-01', '2027-12-31')
  expect(stored).toMatchObject([{ status: 'completed', completedOn: '2027-03-06', routineId: market.id }])
  expect(await repository.listRoutines()).toHaveLength(2)
})

// ── the days of milestones ──────────────────────────────────────────────────
it('a milestone is done, not done or moved, and none of them rewrites what was decided before', () => {
  const goal = createAnnualGoal({ title: 'Draw more', category: 'personal', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null, milestones: [createMilestone({ title: 'Fill a sketchbook', targetOn: '2027-03-01' })] })
  const [due] = deadlinesOf([goal], TODAY)
  expect(due!.state).toBe('passed') // the day went by, and nothing was decided
  const missed = missDeadline(due!, '2027-03-03T10:00:00Z')
  expect(missed.milestones[0]).toMatchObject({ doneOn: null, targetOn: '2027-03-01', history: [{ what: 'notDone', on: '2027-03-01' }] })
  const [still] = deadlinesOf([missed], TODAY)
  expect(still!.state).toBe('notDone')
  expect(missDeadline(still!, '2027-03-03T11:00:00Z').milestones[0]!.history).toHaveLength(1)
  const later = moveDeadline(still!, '2027-03-20', false)
  expect(deadlinesOf([later], TODAY)[0]!.state).toBe('open') // a new day asks again
  const reached = reachDeadline(deadlinesOf([later], TODAY)[0]!, '2027-03-02', '2027-03-03T12:00:00Z', TODAY)
  expect(reached.milestones[0]).toMatchObject({ doneOn: '2027-03-02', targetOn: '2027-03-20' })
  expect(reached.milestones[0]!.history.map((e) => e.what)).toContain('notDone')
})
it('goes through a backup, and an older one has no tasks of a week', () => {
  const data = { activities: [skip(planOf([task()])[0]!)], routines: [task({ steps: ['Ask', 'Visit'] })], goals: [], annualGoals: [], transactions: [], scheduledPayments: [], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null, modes: {}, daySettings: null, ...NO_FOOD }
  const file = toBackup(data, '2027-03-03T10:00:00Z')
  expect(fromBackup(file)).toMatchObject({ activities: [{ byWeek: true }], routines: [{ byWeek: true, steps: ['Ask', 'Visit'] }] })
  const broken = JSON.parse(file); broken.routines[0].start = '10:00'
  expect(() => fromBackup(JSON.stringify(broken))).toThrow('damaged')
  const older = JSON.parse(toBackup({ ...data, activities: [], routines: [shop()] }, '2027-03-03T10:00:00Z')); older.version = 20
  delete older.routines[0].byWeek; delete older.routines[0].steps
  expect(fromBackup(JSON.stringify(older)).routines[0]).toMatchObject({ byWeek: false, steps: [] })
})
