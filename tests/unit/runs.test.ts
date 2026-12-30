import { describe, expect, it } from 'vitest'
import { editActivity, hasFacts, logExtra, logMinutes, planActivity, recordFacts, trackingOf, type Activity } from '../../src/domain/activity'
import { doubtAbout } from '../../src/domain/workout/doubt'

/** What you write down about a run, with invented ones. */
const NOW = '2027-06-30T10:00:00Z'
const DAY = '2027-06-20'
const input = { title: 'Park jog', category: 'movement', exercise: 'running', note: '', plannedDate: DAY, plannedStart: null, plannedMinutes: 35, goalId: null } as const
const run = (km: number, date = DAY, more: Partial<Activity> = {}): Activity => ({ ...recordFacts(logExtra({ ...input, plannedDate: date }, NOW), { minutes: null, partial: false, completedOn: date, log: { distance: km } }, NOW), ...more })

describe('a run without a routine', () => {
  it('is asked how far it was, and other exercise is not', () => {
    expect(trackingOf(logExtra(input, NOW))).toBe('run')
    expect(trackingOf(planActivity({ ...input, exercise: 'swimming' }))).toBe('run')
    expect(trackingOf(planActivity({ ...input, exercise: 'dance' }))).toBe('simple')
    expect(trackingOf({ ...planActivity(input), routineId: 'r' })).toBe('simple') // a routine already says what is worth writing
  })
  it('has one day, the one on which it happened, however you change it', () => {
    const edited = editActivity(run(5), { ...input, plannedDate: '2027-06-18', plannedMinutes: null })
    expect(edited).toMatchObject({ plannedDate: '2027-06-18', completedOn: '2027-06-18', log: { distance: 5 } })
    expect(recordFacts(run(5), { minutes: 35, partial: false, completedOn: '2027-06-17', log: {} }, NOW)).toMatchObject({ plannedDate: '2027-06-17', completedOn: '2027-06-17' })
  })
  it('leaves a planned one with both days', () => {
    const done = recordFacts(planActivity(input), { minutes: 35, partial: false, completedOn: '2027-06-19', log: {} }, NOW)
    expect(done).toMatchObject({ plannedDate: DAY, completedOn: '2027-06-19' })
    expect(editActivity(done, { ...input, plannedDate: '2027-06-21' }).completedOn).toBe('2027-06-19')
  })
})

describe('a slip', () => {
  const facts = (a: Activity, distance: number, minutes: number) => recordFacts(a, { minutes, partial: false, completedOn: DAY, log: { distance } }, NOW)
  it('refuses a pace that nobody has run, and only when running', () => {
    expect(() => facts(planActivity(input), 52, 40)).toThrow('not possible')
    expect(() => logMinutes(run(10), 12)).toThrow('not possible')
    expect(facts(planActivity(input), 5.2, 40).log.distance).toBe(5.2)
    expect(facts(planActivity({ ...input, exercise: 'cycling' }), 52, 90).log.distance).toBe(52)
  })
  it('asks about a run much longer than the others, also without minutes', () => {
    const before = [run(4.2, '2027-06-01'), run(6, '2027-06-08')]
    expect(doubtAbout(run(52), null, before, [])).toContain('52 km is much longer')
    expect(doubtAbout(run(52), null, [], [])).toContain('much longer')
    expect(doubtAbout(run(11), null, before, [])).toBeNull()
    expect(doubtAbout(run(18), null, [run(15, '2027-06-01')], [])).toBeNull()
    expect(doubtAbout(run(52, DAY, { exercise: 'cycling' }), null, before, [])).toBeNull()
  })
  it('does not ask again about what you already accepted', () => {
    const long = run(30)
    expect(doubtAbout({ ...long, log: { distance: 30, effort: 6 } }, long, [long], [])).toBeNull()
    expect(doubtAbout({ ...long, log: { distance: 300 } }, long, [long], [])).toContain('300 km')
  })
  it('asks about the same run written twice, and never compares it with itself', () => {
    const race = run(10, DAY, { title: 'City 10K', log: { distance: 10, race: 3510 } })
    expect(doubtAbout({ ...run(10), log: { distance: 10, race: 3510 } }, null, [race], [])).toContain('You already have City 10K on that day, with 10 km')
    expect(doubtAbout(run(10.2), null, [race], [])).toContain('City 10K')
    expect(doubtAbout(run(4), null, [race], [])).toBeNull()
    expect(doubtAbout(run(10, '2027-06-21'), null, [race], [])).toBeNull()
    expect(doubtAbout({ ...race, log: { distance: 10, race: 3420 } }, race, [race], [])).toBeNull()
    expect(doubtAbout({ ...run(21.1), log: { distance: 21.1, race: 7800 } }, null, [], [])).toBeNull() // an official result is no slip
  })
})

it('knows when opening something again would erase what you wrote', () => {
  expect([hasFacts(planActivity(input)), hasFacts(run(5)), hasFacts(logExtra(input, NOW)), hasFacts({ partial: true, actualMinutes: null, log: {} })]).toEqual([false, true, true, true])
})
