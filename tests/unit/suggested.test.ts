import { describe, expect, it } from 'vitest'
import { acceptTime, complete, dismissTime, isSuggested, planActivity, reopen, upNext, type Activity } from '../../src/domain/activity'
import { conflictsOf } from '../../src/domain/dayChange'
import { fullPlan, NO_DAY_SETTINGS, readDays, type DayMark, type Moment } from '../../src/domain/days'
import { canBeSuggested, createRoutine, timingOf, untouched, type RoutineInput } from '../../src/domain/routine'
import { timesOn } from '../../src/domain/slots'
import { minuteOf } from '../../src/domain/timeline'
import { routineInput } from './samples'

/** Everything here is invented. The classes change from day to day. */
const [TUE, WED] = ['2027-01-05', '2027-01-06'] as const
const BEFORE: Moment = { today: '2027-01-03', now: '12:00' }
const routine = (more: Partial<RoutineInput> = {}) => createRoutine({ ...routineInput, title: 'Practice', weekdays: [2], start: '08:00', latest: '20:00', minutes: 60, modes: ['work', 'school', 'vacation'], ...more })
const lesson = (title: string, date: string, from: string, to: string): Activity =>
  planActivity({ title: title, category: 'learning', note: '', plannedDate: date, plannedStart: from, plannedMinutes: minuteOf(to) - minuteOf(from), goalId: null, commitment: 'class' })
const mark = (mode: DayMark['mode']): DayMark => ({ mode, countsAs: null, relaxed: true })
/** The days, with the classes that are written down for them. */
const daysWith = (classes: Activity[], mode: DayMark['mode'] | null = 'school', more = {}) =>
  ({ classes, ...readDays(mode ? { [TUE]: mark(mode), [WED]: mark(mode) } : {}, { ...NO_DAY_SETTINGS, ...more }) })
const plan = (r = routine(), days = daysWith([]), stored: Activity[] = [], moment = BEFORE, date: string = TUE) => {
  const { activities, unplaced } = fullPlan([r], days, [...days.classes, ...stored], date, date, moment)
  const a = activities.find((x) => x.title === r.title)!
  return { a, activities, start: a?.plannedStart, why: unplaced.get(a?.id) }
}
const LAW = lesson('Law', TUE, '08:00', '11:00'), DESIGN = lesson('Design', TUE, '14:00', '16:00')

describe('fixed and flexible', () => {
  it('tells them apart by what you filled in, and never guesses what is missing', () => {
    expect([routine({ latest: null }), routine(), routine({ start: null, latest: null })].map(timingOf)).toEqual(['fixed', 'flexible', 'any'])
    expect([routine(), routine({ minutes: null }), routine({ latest: null })].map(canBeSuggested)).toEqual([true, false, false])
  })
  it('keeps a fixed routine at its time, also during a class', () => {
    const { a } = plan(routine({ start: '09:00', latest: null }), daysWith([LAW]))
    expect([a.plannedStart, isSuggested(a)]).toEqual(['09:00', false])
  })
})

describe('a suggested time', () => {
  it('goes around the real classes, with their break and the meal', () => {
    expect(plan(routine(), daysWith([LAW, DESIGN])).start).toBe('11:15')
    expect(plan(routine({ minutes: 90 }), daysWith([LAW, DESIGN])).start).toBe('16:00') // 11:15 to 12:45 would run into the meal
  })
  it('gives each day its own time, because the classes differ', () => {
    const both = routine({ weekdays: [2, 3] }), days = daysWith([LAW, lesson('History', WED, '13:00', '19:00')])
    expect([plan(both, days).start, plan(both, days, [], BEFORE, WED).start]).toEqual(['11:00', '08:00'])
  })
  it('goes around travel, work, appointments and what you planned', () => {
    expect(plan(routine(), daysWith([], 'work', { workCommute: 40 })).start).toBe('16:40')
    expect(plan(routine(), daysWith([LAW], 'school', { schoolCommute: 45 })).start).toBe('13:30') // 11:45 to 12:45 would run into the meal
    expect(plan(routine(), daysWith([{ ...lesson('Dentist', TUE, '08:30', '09:10'), commitment: 'confirmed' }], 'vacation')).start).toBe('09:10')
    const dinner = planActivity({ title: 'Dinner', category: 'personal', note: '', plannedDate: TUE, plannedStart: '08:00', plannedMinutes: 120, goalId: null, commitment: 'confirmed' })
    expect(plan(routine(), daysWith([], 'vacation'), [dinner]).start).toBe('10:00')
  })
  it('keeps the meal free on vacation too', () => expect(plan(routine({ start: '12:00' }), daysWith([], 'vacation')).start).toBe('13:30'))
  it('never gives two routines the same moment', () => {
    const [one, two] = [routine({ title: 'One' }), routine({ title: 'Two' })]
    const { activities } = fullPlan([one, two], daysWith([], 'vacation'), [], TUE, TUE, BEFORE)
    expect(activities.map((a) => a.plannedStart).sort()).toEqual(['08:00', '09:00'])
  })
  it('says why there is none, instead of a time that is taken', () => {
    expect(plan(routine(), daysWith([]))).toMatchObject({ start: null, why: 'school' }) // no classes yet: unknown, not free
    expect(plan(routine({ minutes: null }), daysWith([LAW]))).toMatchObject({ start: null, why: 'minutes' })
    expect(plan(routine({ start: '08:00', latest: '10:00' }), daysWith([LAW]))).toMatchObject({ start: null, why: 'full' })
    expect(plan(routine({ start: '08:00', latest: '10:00' }), daysWith([], null))).toMatchObject({ start: null, why: 'guess' })
    expect(plan(routine({ latest: '11:00' }), daysWith([], 'vacation'), [], { today: TUE, now: '10:50' })).toMatchObject({ start: null, why: 'over' })
  })
  it('is never in the past: later today, and none for a day that is over', () => {
    expect(plan(routine(), daysWith([], 'vacation'), [], { today: TUE, now: '09:02' }).start).toBe('09:20')
    expect(plan(routine(), daysWith([], 'vacation'), [], { today: WED, now: '09:00' })).toMatchObject({ start: null, why: undefined })
  })
  it('is not what comes next until you accept it', () => {
    const { a } = plan(routine(), daysWith([], 'vacation'))
    expect(upNext([a], '07:00')).toBeNull()
    expect(upNext([acceptTime(a)], '07:00')?.title).toBe('Practice')
  })
})

describe('your answer', () => {
  const days = daysWith([LAW, DESIGN])
  const { a } = plan(routine(), days)
  const r = routine()
  const own = plan(r, days).a
  it('accepts: it stays there when the classes change, and the change is found', () => {
    const accepted = acceptTime(own)
    const later = daysWith([lesson('Law', TUE, '08:00', '12:00'), DESIGN])
    const { activities, unplaced } = fullPlan([r], later, [...later.classes, accepted], TUE, TUE, BEFORE)
    expect(activities).toContainEqual(accepted)
    expect(activities).toHaveLength(3)
    expect(unplaced.size).toBe(0)
    expect([...conflictsOf(activities, later)]).toMatchObject([[accepted.id, { title: 'Law' }]])
    expect(plan(r, later).start).toBe('16:00')
  })
  it('keeps an accepted time when the routine itself changes, and lets a suggestion follow it', () => {
    expect(untouched(r, [acceptTime(own)], TUE)).toEqual([])
    expect(untouched(r, [own], TUE)).toEqual([own])
  })
  it('dismisses: it is still planned that day, at any time, with no other suggestion', () => {
    const { activities } = fullPlan([r], days, [dismissTime(own)], TUE, TUE, BEFORE)
    expect(activities).toMatchObject([{ plannedStart: null, plannedLatest: null, status: 'open' }])
  })
  it('looks again after an Undo, from the start of its window', () => {
    const undone = reopen(complete(own, '2027-01-05T09:00:00Z'))
    expect(plan(r, daysWith([lesson('Law', TUE, '14:00', '18:00')]), [undone]).start).toBe('08:00')
  })
  it('never touches a day that you recorded', () => {
    const done = complete(own, '2027-01-05T12:00:00Z')
    const full = daysWith([lesson('Law', TUE, '08:00', '19:00')])
    expect(fullPlan([r], full, [...full.classes, done], TUE, TUE, BEFORE).activities).toContainEqual(done)
  })
  it('offers other moments of the same day, an hour apart and all of them free', () => {
    const starts = timesOn(a, { activities: [...days.classes, a], routines: [r], days }, BEFORE.today, BEFORE.now).map((s) => s.start)
    expect(starts).toEqual(['11:30', '16:30', '17:30', '18:30'])
    expect(timesOn(a, { activities: [a], routines: [r], days: daysWith([]) }, BEFORE.today, BEFORE.now)).toEqual([])
  })
})
