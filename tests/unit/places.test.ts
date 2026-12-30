import { describe, expect, it } from 'vitest'
import { planActivity, type Activity } from '../../src/domain/activity'
import { blockAtTime, conflictsOf } from '../../src/domain/dayChange'
import { cleanDaySettings, freeGaps, fullPlan, NO_DAY_SETTINGS, readDays, shapeOf, type DayMark, type Moment } from '../../src/domain/days'
import { createRoutine, type Routine, type RoutineInput } from '../../src/domain/routine'
import { freeSlots } from '../../src/domain/slots'
import { minuteOf } from '../../src/domain/timeline'
import { routineInput } from './samples'

/** Invented routines with fixed evening classes at two places. School hours change each week. */
const [TUE, THU, SAT] = ['2027-01-05', '2027-01-07', '2027-01-09'] as const
const BEFORE: Moment = { today: '2027-01-04', now: '08:00' }
const HALL = { id: 'hall', name: 'Hall', minutes: 30 }, GYM = { id: 'gym', name: 'Gym', minutes: 40 }
const make = (title: string, weekday: number, start: string | null, minutes: number | null, more: Partial<RoutineInput> = {}) =>
  createRoutine({ ...routineInput, title, weekdays: [weekday], start, minutes, modes: ['work', 'school', 'vacation'], ...more })
const lesson = (from: string, to: string): Activity =>
  planActivity({ title: 'Law', category: 'learning', note: '', plannedDate: THU, plannedStart: from, plannedMinutes: minuteOf(to) - minuteOf(from), goalId: null, commitment: 'class' })
const daysWith = (routines: Routine[], marks: Record<string, DayMark['mode']> = {}) =>
  readDays(Object.fromEntries(Object.entries(marks).map(([d, mode]) => [d, { mode, countsAs: null, relaxed: true }])), { ...NO_DAY_SETTINGS, workCommute: 30, schoolCommute: 40, places: [HALL, GYM] }, routines)
const look = (routines: Routine[], date: string, classes: Activity[] = [], marks: Record<string, DayMark['mode']> = {}, stored: Activity[] = []) => {
  const days = daysWith(routines, marks)
  const { activities, unplaced } = fullPlan(routines, days, [...classes, ...stored], date, date, BEFORE)
  const shape = shapeOf(date, days, activities)
  return { days, activities, unplaced, shape, start: (title: string) => activities.find((a) => a.title === title)?.plannedStart, travel: shape.blocks.filter((b) => b.why === 'travel').map((b) => `${b.title} ${b.from / 60}-${b.to / 60}`) }
}
const jazz = make('Jazz', 2, '20:30', 90, { placeId: 'hall' }), gym = make('Gym', 4, '20:00', 120, { placeId: 'gym' }), company = make('Company', 6, '17:00', 90, { placeId: 'hall' })

describe('the way to a place', () => {
  it('is kept free before and after, the same both ways, on any kind of day', () => {
    expect(look([jazz], TUE, [], { [TUE]: 'vacation' }).travel).toEqual(['Travel to Hall 20-20.5', 'Travel from Hall 22-22.5'])
    expect(look([company], SAT).travel).toEqual(['Travel to Hall 16.5-17', 'Travel from Hall 18.5-19'])
    expect(look([jazz], TUE, [], { [TUE]: 'work' }).travel).toEqual(['Travel to work 7.5-8', 'Travel from work 16-16.5', 'Travel to Hall 20-20.5', 'Travel from Hall 22-22.5'])
  })
  it('is not free time, and a class is never in the way of its own journey', () => {
    const { shape, activities, days } = look([company], SAT)
    expect(freeGaps(shape, SAT, activities)).toEqual([{ from: '07:00', to: '12:30' }, { from: '13:30', to: '16:30' }, { from: '19:00', to: '22:00' }])
    expect(conflictsOf(activities, days).size).toBe(0)
  })
  it('follows the real classes of a school day, without two blocks for the same time', () => {
    expect(look([gym], THU, [lesson('09:00', '18:00')], { [THU]: 'school' }).travel).toEqual([`Travel to school ${500 / 60}-9`, `Travel from school 18-${1120 / 60}`, `Travel to Gym ${1160 / 60}-20`, `Travel from Gym 22-${1360 / 60}`])
    expect(look([gym], THU, [lesson('13:00', '19:00')], { [THU]: 'school' }).travel).toEqual([`Travel to school ${740 / 60}-13`, 'Travel 19-20', `Travel from Gym 22-${1360 / 60}`])
  })
  it('makes one journey for two sessions at the same place, and none for a session without a time', () => {
    expect(look([company, make('Rehearsal', 6, '19:00', 60, { placeId: 'hall' })], SAT).travel).toEqual(['Travel to Hall 16.5-17', 'Between two at Hall 18.5-19', 'Travel from Hall 20-20.5'])
    expect(look([make('Company', 6, null, 90, { placeId: 'hall' })], SAT).travel).toEqual([])
  })
})

describe('suggestions around it', () => {
  const stretch = (weekday: number, start: string, latest: string, more = {}) => make('Stretch', weekday, start, 30, { latest, ...more })
  it('never start in a class nor on the way', () => {
    expect(look([company, stretch(6, '16:15', '20:00')], SAT).start('Stretch')).toBe('19:00')
    expect(look([jazz, stretch(2, '19:45', '21:00')], TUE, [], { [TUE]: 'work' })).toMatchObject({ unplaced: expect.objectContaining({ size: 1 }) as unknown })
    expect(look([gym, stretch(4, '17:00', '20:30')], THU, [lesson('09:00', '18:00')], { [THU]: 'school' }).start('Stretch')).toBe('18:40')
    expect(look([gym, stretch(4, '17:00', '20:30')], THU, [lesson('13:00', '19:00')], { [THU]: 'school' }).start('Stretch')).toBeNull()
  })
  it('leave room for their own way there and back', () => {
    expect(look([stretch(6, '12:00', '20:00', { placeId: 'hall' })], SAT).start('Stretch')).toBe('14:00') // the meal ends at 13:30
    const free = freeSlots(look([jazz], TUE).activities[0]!, { activities: [], routines: [jazz], days: daysWith([jazz], { [TUE]: 'work' }) }, TUE, '06:00')
    expect(free[0]).toEqual({ date: TUE, start: '20:00' }) // the closest to its usual time that still ends by 21:30
  })
})

describe('what is in the way of what', () => {
  it('says when something is planned during the journey, also on a day without a kind', () => {
    const call = planActivity({ title: 'Call', category: 'personal', note: '', plannedDate: TUE, plannedStart: '20:10', plannedMinutes: 15, goalId: null })
    const { activities, days } = look([jazz], TUE, [], {}, [call])
    expect([...conflictsOf(activities, days).values()]).toMatchObject([{ why: 'travel', title: 'Travel to Hall' }])
  })
  it('asks when a school class now ends too late to be there', () => {
    const { activities, days } = look([gym], THU, [lesson('13:00', '19:45')], { [THU]: 'school' })
    expect(activities.find((a) => a.title === 'Gym')).toMatchObject({ plannedStart: '20:00' })
    expect(conflictsOf(activities, days).get(activities.find((a) => a.title === 'Gym')!.id)).toMatchObject({ why: 'travel' })
  })
  it('accepts a school class that ends just early enough to go straight there', () => {
    const asked = (end: string) => { const { activities, days } = look([gym], THU, [lesson('13:00', end)], { [THU]: 'school' }); return conflictsOf(activities, days).has(activities.find((a) => a.title === 'Gym')!.id) }
    expect(['19:00', '19:20', '19:25'].map(asked)).toEqual([false, false, true]) // 40 minutes before 20:00
  })
  it('refuses a place without a name or with an impossible time', () => {
    for (const place of [{ ...HALL, name: ' ' }, { ...HALL, minutes: 999 }, { ...HALL, minutes: 1.5 }]) expect(() => cleanDaySettings({ ...NO_DAY_SETTINGS, places: [place] })).toThrow()
  })
})

describe('another time of the same day', () => {
  const walk = make('Walk', 6, '15:00', 60)
  it('says what is in the way before anything moves, also on the way to a place', () => {
    const { activities, days } = look([company, walk], SAT)
    const [one, other] = ['Walk', 'Company'].map((title) => activities.find((a) => a.title === title)!)
    expect(blockAtTime(one!, '15:15', activities, days)).toBeNull()
    expect(blockAtTime(one!, '15:45', activities, days)).toMatchObject({ why: 'travel', title: 'Travel to Hall' })
    expect(blockAtTime(one!, '17:30', activities, days)).toMatchObject({ why: 'event', title: 'Company' })
    expect(blockAtTime(other!, '16:15', activities, days)).toMatchObject({ why: 'event', title: expect.stringContaining('Walk') as unknown }) // its journey would begin during the walk
  })
  it('says when something would land on it', () => {
    const { activities, days } = look([make('Walk', 4, '19:00', 30)], THU, [lesson('09:00', '18:00')], { [THU]: 'school' })
    expect(blockAtTime(activities.find((a) => a.title === 'Walk')!, '17:45', activities, days)).toMatchObject({ why: 'class', title: 'Law' })
  })
})
