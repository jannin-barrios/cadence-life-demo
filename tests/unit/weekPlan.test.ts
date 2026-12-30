import { expect, it } from 'vitest'
import { complete, excuse, logMinutes, planActivity, reschedule, skip, type Activity } from '../../src/domain/activity'
import { weekOf } from '../../src/domain/dates'
import { fullPlan, NO_DAY_SETTINGS, readDays, type DayMarks } from '../../src/domain/days'
import { createGoal } from '../../src/domain/goal'
import { createRoutine, pause, seriesList, type Routine, type RoutineInput } from '../../src/domain/routine'
import { routinesWeek } from '../../src/domain/weekPlan'

const [NOW, TODAY] = ['2027-01-11T09:00:00Z', '2027-01-11'] // a Monday
const week = weekOf(TODAY)
const routine = (title: string, more: Partial<RoutineInput> = {}) => createRoutine({
  title, category: 'movement', note: '', weekdays: [2], everyWeeks: 1, everyDays: null, monthWeek: null, start: '19:00', latest: null, minutes: 60, startsOn: '2027-01-04', endsOn: null, modes: ['work', 'school', 'vacation'],
  variants: {}, commitment: 'flexible', placeId: null, annualGoalIds: [], goalId: null, priority: 'normal', remindMinutes: null, tracking: 'simple', ...more,
})
function read(routines: Routine[], change: (all: Activity[]) => Activity[] = (all) => all, goals: ReturnType<typeof createGoal>[] = [], marks: DayMarks = {}) {
  const days = readDays(marks, NO_DAY_SETTINGS)
  const { activities } = fullPlan(routines, days, [], week[0]!, week[6]!, { today: TODAY, now: '09:00' })
  const { rows, resting } = routinesWeek(seriesList(routines, TODAY), change(activities), goals, routines, week, TODAY)
  return { rows: rows.map((r) => `${r.title} ${r.done}/${r.target}${r.counts === 'time' ? ' min' : ''}${r.isOptional ? ' optional' : ''}`), resting: resting.map((s) => s.current.title) }
}
const only = (title: string, f: (a: Activity) => Activity | Activity[]) => (all: Activity[]) => all.flatMap((a) => (a.title === title ? f(a) : a))

it('asks for sessions, or for time when it is learning or work, and counts only what happened', () => {
  const all = [routine('Swim', { weekdays: [1, 3] }), routine('Essay', { category: 'learning', weekdays: [2, 4], minutes: 45 }), routine('Pottery class', { category: 'learning', tracking: 'class', weekdays: [5] })]
  expect(read(all).rows).toEqual(['Swim 0/2', 'Essay 0/90 min', 'Pottery class 0/1'])
  const done = read(all, (list) => list.map((a) => (a.plannedDate <= '2027-01-12' ? a.title === 'Essay' ? logMinutes(complete(a, NOW), 30) : complete(a, NOW) : a))).rows
  expect(done).toEqual(['Swim 1/2', 'Essay 30/90 min', 'Pottery class 0/1'])
  expect(read(all, only('Essay', (a) => complete(a, NOW))).rows[1]).toBe('Essay 0/90 min') // its time was never written down, so it is not guessed
})
it('leaves to a weekly goal what that goal already counts', () => {
  const words = createGoal({ title: 'Italian', category: 'learning', weeklyMinutes: 60, sessionMinutes: null, startsOn: '2027-01-04', endsOn: null, modes: ['work'] })
  const move = createGoal({ title: 'Move', category: 'movement', weeklyMinutes: null, sessions: { target: 2, exercises: ['swimming'], shortest: null, countsPartial: false }, sessionMinutes: null, startsOn: '2027-01-04', endsOn: null, modes: ['work'] })
  const all = [routine('Italian', { category: 'learning', goalId: words.id }), routine('Swim', { exercise: 'swimming' }), routine('Stretch')]
  expect(read(all, undefined, [words, move]).rows).toEqual(['Stretch 0/1'])
})
it('tells apart what is optional', () => {
  const all = [routine('Market', { category: 'food' }), routine('Second market', { category: 'food', priority: 'low', weekdays: [1] })]
  expect(read(all).rows).toEqual(['Market 0/1', 'Second market 0/1 optional'])
  expect(read([routine('Swim', { weekdays: [1, 2] })], undefined, [], Object.fromEntries(week.map((d) => [d, { mode: 'vacation', countsAs: null, relaxed: true }]))).rows).toEqual(['Swim 0/2 optional'])
})
it('follows vacations, pauses, moved and skipped sessions', () => {
  const swim = routine('Swim', { modes: ['work'], weekdays: [2, 4] })
  expect(read([swim], undefined, [], { '2027-01-12': { mode: 'vacation', countsAs: null, relaxed: false } }).rows).toEqual(['Swim 0/1'])
  expect(read([swim], only('Swim', (a) => (a.plannedDate === '2027-01-12' ? reschedule(a, '2027-01-15', null) : a))).rows).toEqual(['Swim 0/2']) // moved inside the week: once
  expect(read([swim], only('Swim', (a) => (a.plannedDate === '2027-01-12' ? reschedule(a, '2027-01-19', null) : a))).rows).toEqual(['Swim 0/1']) // to the next one: it counts there
  expect(read([swim], only('Swim', (a) => (a.plannedDate === '2027-01-12' ? excuse(a) : skip(a)))).rows).toEqual(['Swim 0/1'])
  const [paused] = pause(seriesList([swim], TODAY)[0]!, TODAY)
  expect(read([paused!])).toEqual({ rows: [], resting: ['Swim'] })
})
it('adds a class you booked for one day, and never one you have not decided', () => {
  const one = { ...planActivity({ title: 'Trial', category: 'movement', note: '', plannedDate: '2027-01-13', plannedStart: '18:00', plannedMinutes: 60, goalId: null, commitment: 'confirmed' }), tracking: 'class' as const }
  expect(read([], (all) => [...all, one, { ...one, id: 'x', title: 'Maybe', commitment: 'flexible' }]).rows).toEqual(['Trial 0/1'])
})
it('keeps an evening with friends out of it', () => {
  expect(read([routine('Dinner', { category: 'personal', commitment: 'confirmed' })])).toEqual({ rows: [], resting: [] })
})
