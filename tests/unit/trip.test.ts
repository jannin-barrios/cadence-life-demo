import { describe, expect, it } from 'vitest'
import { acceptTime, isSuggested, planActivity, recordFacts, type Activity } from '../../src/domain/activity'
import { conflictsOf, homelessOf, markDays, overlapsOf, previewDays, withMarks } from '../../src/domain/dayChange'
import { addDays, datesBetween, weekOf } from '../../src/domain/dates'
import { cleanParts, freeGaps, fullPlan, kindOfDay, NO_DAY_SETTINGS, readDays, shapeOf, type DayMark, type DayMarks, type DayPart } from '../../src/domain/days'
import { createGoal, goalProgress } from '../../src/domain/goal'
import { minuteOf } from '../../src/domain/timeline'
import { createRoutine, isPersonalPlan, type Routine, type RoutineInput } from '../../src/domain/routine'
import { freeSlots } from '../../src/domain/slots'
import { sameEveryDay } from '../../src/ui/TimesToDecide'
import { routineInput } from './samples'

/** An invented life: work from Monday to Friday, a class on some days, and a weekend at the coast. */
const [FRI, SAT, SUN] = ['2027-02-05', '2027-02-06', '2027-02-07'] as const
const WEEK = weekOf(FRI), TODAY = '2027-01-04'
const settings = { ...NO_DAY_SETTINGS, workCommute: 30, schoolCommute: 40, weeks: [{ from: '2027-01-01', days: ['work', 'work', 'work', 'work', 'work', null, null] as DayMark['mode'][] as never }] }
const make = (title: string, weekdays: number[], start: string | null, latest: string | null, minutes: number | null, more: Partial<RoutineInput> = {}) =>
  createRoutine({ ...routineInput, title, category: 'personal', weekdays, start, latest, minutes, modes: ['work', 'school', 'vacation'], startsOn: '2027-01-01', ...more })
const part = (kind: DayPart['kind'], from: string | null, to: string | null, isConfirmed = true): DayPart => ({ kind, from, to, isConfirmed })
const mark = (mode: DayMark['mode'], ...parts: DayPart[]): DayMark => ({ mode, countsAs: null, relaxed: true, label: 'Coast weekend', parts })
const TRIP: DayMarks = {
  [FRI]: mark('work', part('work', '08:00', '12:00', false), part('travel', '12:00', null, false)),
  [SAT]: mark('vacation', part('away', null, null)),
  [SUN]: mark('vacation', part('travel', null, null, false)),
}
const lesson = (date: string, from = '09:00', to = '11:00'): Activity =>
  planActivity({ title: 'Law', category: 'learning', note: '', plannedDate: date, plannedStart: from, plannedMinutes: minuteOf(to) - minuteOf(from), goalId: null, commitment: 'class' })
const daysWith = (marks: DayMarks = {}, routines: Routine[] = []) => readDays(marks, settings, routines)
const look = (routines: Routine[], dates: string[], marks: DayMarks = {}, stored: Activity[] = []) => {
  const days = daysWith(marks, routines)
  const { activities, unplaced } = fullPlan(routines, days, stored, dates[0]!, dates.at(-1)!, { today: TODAY, now: '08:00' })
  const conflicts = new Map([...overlapsOf(activities), ...conflictsOf(activities, days)])
  return { days, activities, unplaced, conflicts, homeless: homelessOf({ activities, unplaced, conflicts, days }, dates, TODAY).map((h) => `${h.activity.title} ${h.why}`) }
}

describe('a day in parts', () => {
  it('has the hours you gave instead of the usual ones, and does not go home before the trip', () => {
    const shape = shapeOf(FRI, daysWith(TRIP), [])
    expect(shape.blocks.map((b) => `${b.title} ${b.from / 60}-${b.to / 60}`)).toEqual(['Travel to work 7.5-8', 'Work 8-12', 'Journey: Coast weekend 12-24', 'Meal 12.5-13.5'])
    expect(shape.isKnown).toBe(false)
    expect([FRI, SAT, SUN].map((d) => kindOfDay(daysWith(TRIP), d))).toEqual(['work + travel', 'vacation', 'vacation + travel'])
  })
  it('suggests nothing while a time is not confirmed, and fits around it afterwards', () => {
    const tidy = make('Tidy', [7], '17:00', '20:00', 45)
    expect([...look([tidy], WEEK, TRIP).unplaced.values()]).toEqual(['trip'])
    const known = look([tidy], WEEK, { ...TRIP, [SUN]: mark('vacation', part('travel', '10:00', '17:30')) })
    expect(known.activities[0]).toMatchObject({ plannedStart: '17:30', plannedLatest: '20:00' })
    expect(freeGaps(shapeOf(SUN, known.days, []), SUN, [])).toEqual([{ from: '07:00', to: '10:00' }, { from: '17:30', to: '22:00' }])
  })
  it('keeps what repeats, says that it does not fit, and offers the days around it', () => {
    const run = make('Run', [6], '08:00', '11:00', 60, { category: 'movement' }), club = make('Club', [6], '17:00', null, 90), prep = make('Prep', [7], '14:00', null, 90), tidy = make('Tidy', [7], '18:00', '20:00', 45)
    const { activities, homeless, days } = look([run, club, prep, tidy], WEEK, TRIP)
    expect(activities.map((a) => a.title).sort()).toEqual(['Club', 'Prep', 'Run', 'Tidy'])
    expect(homeless.sort()).toEqual(['Club conflict', 'Prep trip', 'Run away', 'Tidy trip'])
    const free = freeSlots(activities.find((a) => a.title === 'Prep')!, { activities, routines: [prep], days }, TODAY, '08:00', 90, addDays(SUN, -3)).map((s) => s.date)
    expect(free.length).toBeGreaterThan(0)
    for (const date of [FRI, SAT, SUN]) expect(free).not.toContain(date)
  })
  it('keeps every plan of the day when it is marked, also a confirmed one', () => {
    const dinner = planActivity({ title: 'Dinner', category: 'personal', note: '', plannedDate: SAT, plannedStart: '20:00', plannedMinutes: 90, goalId: null, commitment: 'confirmed' })
    const before = daysWith()
    const after = withMarks(before, { set: TRIP, clear: {} })
    const preview = previewDays(before, after, [FRI, SAT, SUN], { routines: [], stored: [dinner], today: TODAY, now: '08:00' })
    expect(preview.affected).toEqual([])
    expect(preview.staying.map((a) => a.title)).toEqual(['Dinner'])
    expect(preview.unknownSchool).toEqual([])
    expect(conflictsOf([dinner], after).size).toBe(0) // planned for that one day, so it is part of the trip
  })
  it('refuses parts that overlap or end before they start, and keeps the name', () => {
    expect(() => cleanParts([part('work', '08:00', '12:00'), part('travel', '11:00', null)])).toThrow('same time')
    expect(() => cleanParts([part('work', null, null), part('away', '09:00', null)])).toThrow('same time')
    expect(() => cleanParts([part('work', '12:00', '08:00')])).toThrow('ends after')
    const days = daysWith()
    const { set } = markDays(days, FRI, SAT, 'vacation', TODAY, { label: ' Coast ', parts: [part('away', null, null)] })
    expect(set[SAT]).toMatchObject({ label: 'Coast', parts: [{ kind: 'away' }] })
    expect(markDays(withMarks(days, { set, clear: {} }), FRI, FRI, null, TODAY)).toMatchObject({ set: {}, clear: { [FRI]: { label: 'Coast' } } })
    // A day that is over can get its name later, and it is still counted as before.
    expect(markDays(daysWith({ '2027-01-02': { mode: 'work', countsAs: null, relaxed: true } }), '2027-01-02', '2027-01-02', 'work', TODAY, { label: 'Late shift' }).set['2027-01-02']).toMatchObject({ label: 'Late shift', countsAs: 'work' })
  })
})

describe('skiing on a trip', () => {
  const goal = createGoal({ title: 'Move', category: 'movement', weeklyMinutes: 300, sessionMinutes: null, startsOn: '2027-01-01', endsOn: null, modes: ['work', 'school', 'vacation'] })
  const ski = (start: string, latest: string): Activity => ({ ...planActivity({ title: 'Skiing', category: 'movement', note: '', plannedDate: SAT, plannedStart: start, plannedMinutes: 180, goalId: goal.id }), plannedLatest: latest, tracking: 'run' })
  const morning = ski('09:30', '10:00'), afternoon = ski('13:30', '14:30')
  it('is only suggested until you accept it, and no training is put on top of it', () => {
    const run = make('Run', [6], '07:00', '20:00', 60, { category: 'movement' })
    const { activities, unplaced } = look([run], [SAT], TRIP, [morning, afternoon])
    expect(activities.filter((a) => a.title === 'Skiing').map((a) => [a.plannedStart, isSuggested(a)])).toEqual([['09:30', true], ['13:30', true]])
    expect(activities.find((a) => a.title === 'Run')!.plannedStart).toBeNull()
    expect([...unplaced.values()]).toEqual(['away'])
    const accepted = look([run], [SAT], TRIP, [acceptTime(morning)])
    expect(accepted.activities.find((a) => a.title === 'Skiing')).toMatchObject({ plannedStart: '09:30', plannedLatest: null })
    expect(accepted.conflicts.size).toBe(0)
  })
  it('counts what really happened for the week, and guesses nothing', () => {
    expect(goalProgress(goal, [acceptTime(morning)], WEEK[0]!, WEEK[6]!)).toMatchObject({ loggedMinutes: 0, sessions: 0 })
    const done = recordFacts(acceptTime(morning), { minutes: 150, partial: false, completedOn: SAT, log: { effort: 7 } }, '2027-02-06T17:00:00Z')
    expect(done.log).toEqual({ effort: 7 }) // no distance was given, so there is none
    expect(goalProgress(goal, [done], WEEK[0]!, WEEK[6]!)).toMatchObject({ loggedMinutes: 150, sessions: 1 })
  })
})

describe('the second Friday of the month', () => {
  const evening = make('Board games', [5], '19:30', null, 150, { monthWeek: 2, commitment: 'confirmed' })
  const dates = (r: Routine, to = '2027-06-30') => fullPlan([r], daysWith(), [], '2027-01-01', to).activities.map((a) => a.plannedDate)
  it('follows the weekday and not the date', () => {
    expect(dates(evening)).toEqual(['2027-01-08', '2027-02-12', '2027-03-12', '2027-04-09', '2027-05-14', '2027-06-11'])
    expect(dates({ ...evening, monthWeek: 5 }, '2027-09-30')).toEqual(['2027-01-29', '2027-02-26', '2027-03-26', '2027-04-30', '2027-05-28', '2027-06-25', '2027-07-30', '2027-08-27', '2027-09-24'])
    expect(dates({ ...evening, monthWeek: 1 }, '2027-02-28')).toEqual(['2027-01-01', '2027-02-05'])
    expect(() => make('Odd', [5], null, null, null, { monthWeek: 2, everyWeeks: 2 })).toThrow('month')
    expect(isPersonalPlan(evening)).toBe(true)
  })
  it('stays when a trip or another plan takes it, and says so', () => {
    const friday = '2027-02-12'
    const { activities, conflicts, homeless } = look([evening], [friday], { [friday]: mark('vacation', part('away', null, null)) })
    expect(activities).toHaveLength(1)
    expect(conflicts.get(activities[0]!.id)).toMatchObject({ why: 'away', title: 'Coast weekend' })
    expect(homeless).toEqual(['Board games conflict'])
    const cinema = planActivity({ title: 'Cinema', category: 'personal', note: '', plannedDate: friday, plannedStart: '20:00', plannedMinutes: 120, goalId: null })
    expect([...look([evening], [friday], {}, [cinema]).conflicts.values()].map((b) => b.title).sort()).toEqual(['Board games', 'Cinema'])
  })
})

describe('a whole week with a time for everything', () => {
  const study = make('Study', [1, 2, 3, 5, 7], '17:00', '20:00', 30, { category: 'learning' })
  const routines = [study, make('Reset', [7], '18:00', '20:00', 45), make('Prep', [7], '14:00', '17:00', 90), make('Dance', [2], '20:30', null, 90, { category: 'movement' }), make('Plan', [4], '07:00', '20:00', 15)]
  it('places five sessions of half an hour, without two things at the same time', () => {
    const week = weekOf('2027-01-12')
    const { activities, unplaced, conflicts } = look(routines, week, { '2027-01-14': { mode: 'school', countsAs: null, relaxed: true } }, [lesson('2027-01-14')])
    const sessions = activities.filter((a) => a.title === 'Study')
    expect(sessions).toHaveLength(5)
    expect(sessions.reduce((sum, a) => sum + a.plannedMinutes!, 0)).toBe(150)
    expect(activities.every((a) => a.plannedStart !== null)).toBe(true)
    expect(unplaced.size + conflicts.size).toBe(0)
    expect(overlapsOf(activities.map(acceptTime)).size).toBe(0)
    expect(activities.find((a) => a.title === 'Reset')).toMatchObject({ plannedStart: '18:00', plannedMinutes: 45 })
    expect(sameEveryDay(activities.filter(isSuggested), activities).map(({ activity, start }) => `${activity.title} ${start}`).sort()).toEqual(['Plan 07:00', 'Prep 14:00', 'Reset 18:00', 'Study 17:00'])
  })
  it('gives a reason for anything without a time', () => {
    const { activities, unplaced } = look([make('Loose', [1], null, null, null), make('Late', [1], '08:00', '15:00', 30)], datesBetween('2027-01-11', '2027-01-11'))
    expect(activities.map((a) => `${a.title} ${unplaced.get(a.id)}`).sort()).toEqual(['Late full', 'Loose time'])
  })
})
