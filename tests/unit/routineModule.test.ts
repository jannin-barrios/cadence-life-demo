import { expect, it } from 'vitest'
import { changeRoutineFrom, changeWholeRoutine } from '../../src/data/changeRoutine'
import { createLocalRepository } from '../../src/data/localRepository'
import { complete, editActivity, moveTo, recordFacts, reopen, reschedule, skip, waitingForYou, type Activity } from '../../src/domain/activity'
import { consistencyOf, isOnTrack, tally, weeklyTrend } from '../../src/domain/consistency'
import { NO_FOOD } from '../../src/domain/food/data'
import { NO_DAY_SETTINGS, NO_DAYS, readDays } from '../../src/domain/days'
import { approve, archive, createRoutine, idsOf, inputOf, pause, reactivate, seriesList, stateOf, suggestActivities, type DayModes, type Routine } from '../../src/domain/routine'
import { clashes, freeSlots } from '../../src/domain/slots'
import { routineInput } from './samples'

const NOW = '2027-01-20T10:00:00Z' // a Wednesday
const TODAY = '2027-01-20'
const run = createRoutine({ ...routineInput, weekdays: [2, 4] })
const plan = (routines: Routine[], stored: Activity[] = [], from = '2027-01-01', to = '2027-01-31', modes: DayModes = {}) =>
  [...stored, ...suggestActivities(routines, modes, stored, from, to)].sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))
const days = (activities: Activity[]) => activities.map((a) => a.plannedDate)
const on = (date: string) => plan([run]).find((a) => a.plannedDate === date)!

function store(routines: Routine[]) {
  const values = new Map<string, string>()
  const memory = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v) }
  return createLocalRepository(memory, 'test', () => ({ activities: [], routines, goals: [], annualGoals: [], transactions: [], scheduledPayments: [], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null, modes: {}, daySettings: null, ...NO_FOOD }))
}

it('repeats by days, whatever the day of the week is', () => {
  const water = createRoutine({ ...routineInput, everyDays: 3, startsOn: '2027-03-25' })
  expect(days(plan([water], [], '2027-03-25', '2027-04-05'))).toEqual(['2027-03-25', '2027-03-28', '2027-03-31', '2027-04-03']) // across the change of the clocks
  expect(() => createRoutine({ ...routineInput, everyDays: 1 })).toThrow()
})
it('needs a start for a time window, and does not need any time at all', () => {
  expect(plan([createRoutine({ ...routineInput, latest: '09:00' })])[0]).toMatchObject({ plannedStart: '07:00', plannedLatest: '09:00' })
  expect(plan([createRoutine({ ...routineInput, start: null })])[0]!.plannedStart).toBeNull()
  expect(() => createRoutine({ ...routineInput, start: null, latest: '09:00' })).toThrow('start')
  expect(() => createRoutine({ ...routineInput, latest: '06:00' })).toThrow()
})
it('keeps a proposal out of every plan until you approve it', () => {
  const proposal = { ...run, proposed: true }
  expect(plan([proposal])).toEqual([])
  expect(days(plan([approve(proposal, TODAY)]))).toEqual(['2027-01-21', '2027-01-26', '2027-01-28'])
})
it('leaves paused days out, before and after it starts again', () => {
  const [paused] = pause(seriesList([run], '2027-01-12')[0]!, '2027-01-12') as [Routine]
  expect(stateOf(seriesList([paused], TODAY)[0]!, TODAY)).toBe('paused')
  expect(days(plan([paused]))).toEqual(['2027-01-05', '2027-01-07'])
  const [again] = reactivate(seriesList([paused], TODAY)[0]!, TODAY) as [Routine]
  expect(days(plan([again]))).toEqual(['2027-01-05', '2027-01-07', '2027-01-21', '2027-01-26', '2027-01-28'])
  expect(consistencyOf([run.id], plan([again]), '2027-01-01', TODAY).expected).toBe(2) // the pause is not a miss
})
it('archives from today, and comes back without the days in between', () => {
  const [archived] = archive(seriesList([run], '2027-01-12')[0]!, '2027-01-12') as [Routine]
  expect(stateOf(seriesList([archived], TODAY)[0]!, TODAY)).toBe('archived')
  expect(days(plan([archived]))).toEqual(['2027-01-05', '2027-01-07'])
  const [again] = reactivate(seriesList([archived], TODAY)[0]!, TODAY) as [Routine]
  expect(days(plan([again]))).toEqual(['2027-01-05', '2027-01-07', '2027-01-21', '2027-01-26', '2027-01-28'])
  const ended = { ...run, endsOn: '2027-01-10' }
  expect(days(plan(reactivate(seriesList([ended], TODAY)[0]!, TODAY)))).toEqual(['2027-01-05', '2027-01-07', '2027-01-21', '2027-01-26', '2027-01-28'])
})

it('changes one day only', async () => {
  const repository = store([run])
  await repository.save({ activities: [editActivity(on('2027-01-21'), { ...on('2027-01-21'), title: 'Hill run', plannedStart: '08:00' })] })
  const all = plan(await repository.listRoutines(), await repository.listActivities('2027-01-01', '2027-01-31'))
  expect(all.filter((a) => a.title === 'Hill run').map((a) => a.plannedDate)).toEqual(['2027-01-21'])
  expect(all).toHaveLength(8)
})
it('changes this day and the following ones, without repeating or losing any', async () => {
  const repository = store([run])
  const byHand = editActivity(on('2027-01-28'), { ...on('2027-01-28'), note: 'With Sam' })
  const undone = reopen(skip(on('2027-01-26'))) // stored, but the same as the routine
  await repository.save({ activities: [complete(on('2027-01-05'), NOW), byHand, undone] })
  await changeRoutineFrom(repository, (await repository.listRoutines())[0]!, { ...inputOf(run), title: 'Long run', minutes: 60, weekdays: [2, 4, 6] }, '2027-01-26')

  const routines = await repository.listRoutines()
  const all = plan(routines, await repository.listActivities('2027-01-01', '2027-01-31'))
  expect(all.map((a) => [a.plannedDate.slice(8), a.title])).toEqual([
    ['05', 'Easy run'], ['07', 'Easy run'], ['12', 'Easy run'], ['14', 'Easy run'], ['19', 'Easy run'], ['21', 'Easy run'],
    ['26', 'Long run'], ['28', 'Easy run'], ['30', 'Long run'],
  ])
  expect(all.find((a) => a.plannedDate === '2027-01-28')!.note).toBe('With Sam')
  expect(new Set(all.map((a) => a.id)).size).toBe(all.length)
  // Both parts are read as one routine.
  const [series] = seriesList(routines, TODAY)
  expect(seriesList(routines, TODAY)).toHaveLength(1)
  expect(series!.next!.title).toBe('Long run')
  expect(idsOf(series!.next!.id, routines)).toHaveLength(2)
  expect(consistencyOf(idsOf(run.id, routines), all, '2027-01-01', '2027-01-30').sessions).toHaveLength(8)
})
it('changes the whole routine and keeps the history', async () => {
  const repository = store([run])
  await repository.save({ activities: [complete(on('2027-01-05'), NOW)] })
  await changeWholeRoutine(repository, seriesList(await repository.listRoutines(), TODAY)[0]!, { ...inputOf(run), title: 'Evening run', start: '19:00' }, TODAY)
  const all = plan(await repository.listRoutines(), await repository.listActivities('2027-01-01', '2027-01-31'))
  expect(all.map((a) => a.title)).toEqual([...Array(5).fill('Easy run'), ...Array(3).fill('Evening run')])
  expect(all[0]!.status).toBe('completed')
})
it('changes every part of a routine that already continues as another one', async () => {
  const repository = store([run])
  await changeRoutineFrom(repository, (await repository.listRoutines())[0]!, { ...inputOf(run), title: 'Long run' }, '2027-01-26')
  await changeWholeRoutine(repository, seriesList(await repository.listRoutines(), TODAY)[0]!, { ...inputOf(run), title: 'Trail run', endsOn: null }, TODAY)
  const all = plan(await repository.listRoutines(), await repository.listActivities('2027-01-01', '2027-01-31'))
  expect(all.map((a) => a.title)).toEqual([...Array(5).fill('Easy run'), ...Array(3).fill('Trail run')])
  expect(new Set(days(all)).size).toBe(8)
})

it('records what happened, also in part and on another day', () => {
  const facts = recordFacts(on('2027-01-19'), { minutes: 20, partial: true, completedOn: '2027-01-20', log: { distance: 3.2, effort: 6, note: ' Windy ' } }, NOW)
  expect(facts).toMatchObject({ status: 'completed', actualMinutes: 20, plannedMinutes: 30, partial: true, plannedDate: '2027-01-19', completedOn: '2027-01-20', log: { distance: 3.2, effort: 6, note: 'Windy' } })
  expect(complete(on('2027-01-19'), NOW).completedOn).toBe('2027-01-19') // ticked later, but it was done on its day
  expect(() => recordFacts(on('2027-01-19'), { minutes: null, partial: false, completedOn: '2027-01-21', log: {} }, NOW)).toThrow('not come')
  expect(() => recordFacts(on('2027-01-19'), { minutes: null, partial: false, completedOn: TODAY, log: { effort: 12 } }, NOW)).toThrow()
  expect(reopen(facts)).toMatchObject({ status: 'open', log: {}, partial: false, completedOn: null })
})
it('asks only about the last days, so nothing piles up', () => {
  expect(days(waitingForYou(plan([run]), TODAY))).toEqual(['2027-01-19', '2027-01-14'])
  expect(waitingForYou([skip(on('2027-01-19'))], TODAY)).toEqual([])
})
it('tells the plan and what happened apart, and never counts a skip or a move as missed', () => {
  const [moved, copy] = reschedule(on('2027-01-14'), '2027-01-15', null)
  const all = [
    recordFacts(on('2027-01-05'), { minutes: 30, partial: false, completedOn: '2027-01-05', log: {} }, NOW), complete(on('2027-01-07'), NOW),
    recordFacts(on('2027-01-12'), { minutes: 15, partial: true, completedOn: '2027-01-12', log: {} }, NOW), moved, copy, skip(on('2027-01-19')), on('2027-01-21'),
  ]
  expect(tally(all, '2027-01-01', '2027-01-31', TODAY)).toEqual({
    planned: 6, done: 2, partial: 1, skipped: 1, excused: 0, optional: 0, notDone: 0, noRecord: 1, toCome: 1, moved: 1, plannedMinutes: 60, actualMinutes: 45, untimed: 1,
  })
  const recent = consistencyOf([run.id], all, '2027-01-01', TODAY)
  expect(recent).toMatchObject({ done: 3, partial: 1, skipped: 1, expected: 4 })
  expect(isOnTrack(recent)).toBe(true) // 3 of 4
  expect(isOnTrack({ ...recent, done: 2 })).toBe(false)
  expect(weeklyTrend([run.id], all, TODAY, 3).map((w) => [w.week, w.done, w.expected])).toEqual([['2027-01-04', 2, 2], ['2027-01-11', 1, 2], ['2027-01-18', 0, 0]])
})

it('makes a session shorter, or moves it, without touching the rest', () => {
  expect(moveTo(on('2027-01-21'), '2027-01-21', '18:30', 15)).toEqual([{ ...on('2027-01-21'), plannedStart: '18:30', plannedMinutes: 15 }])
  const [original, copy] = moveTo(on('2027-01-19'), '2027-01-23', '10:00', 15) as [Activity, Activity]
  expect(original).toMatchObject({ status: 'rescheduled', plannedMinutes: 30 })
  expect(copy).toMatchObject({ status: 'open', plannedMinutes: 15, plannedDate: '2027-01-23', routineId: run.id })
})
it('offers free moments that keep plans, work, rest and trips', () => {
  const swim = createRoutine({ ...routineInput, title: 'Swim', weekdays: [6], start: '09:00', modes: ['work', 'school', 'vacation'] })
  const dinner = { ...createRoutine({ ...routineInput, title: 'Dinner', category: 'personal', weekdays: [5], start: '18:00', minutes: 180 }) }
  const once = createRoutine({ ...routineInput, weekdays: [2], start: '18:15' })
  const activities = plan([once, swim, dinner])
  const missed = activities.find((a) => a.title === 'Easy run' && a.plannedDate === '2027-01-19')!
  const slots = freeSlots(missed, { activities, routines: [once, swim, dinner], days: NO_DAYS }, TODAY, '10:00')
  // Wed and Thu after work. Friday evening is taken, Saturday has a training, and Monday is the day before the next run.
  expect(slots).toEqual([{ date: '2027-01-20', start: '18:15' }, { date: '2027-01-21', start: '18:15' }, { date: '2027-01-22', start: '17:00' }, { date: '2027-01-24', start: '18:15' }])
  // On a trip that this routine does not belong to, nothing is offered.
  const away = readDays(Object.fromEntries(['20', '21', '22', '23', '24', '25', '26'].map((d) => [`2027-01-${d}`, { mode: 'vacation' as const, countsAs: null, relaxed: true }])), NO_DAY_SETTINGS)
  expect(freeSlots(missed, { activities, routines: [once, swim, dinner], days: away }, TODAY, '10:00')).toEqual([])
  expect(clashes(missed, '2027-01-22', '19:00', activities).map((a) => a.title)).toEqual(['Dinner'])
  expect(clashes(missed, '2027-01-22', '21:00', activities)).toEqual([])
})
