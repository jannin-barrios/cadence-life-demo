import { describe, expect, it } from 'vitest'
import { complete, excuse, planActivity, waitingForYou, type Activity, type ActivityInput } from '../../src/domain/activity'
import { consistencyOf, tally } from '../../src/domain/consistency'
import { conflictsOf, isWorthAsking, markDays, previewDays, settle, withMarks, withSettings } from '../../src/domain/dayChange'
import { datesBetween, weekOf } from '../../src/domain/dates'
import { excusedByMode, freeGaps, NO_DAY_SETTINGS, planOf, readDays, routinesOn, sessionsOf, shapeOf, withUsualWeek, type DayMark, type DaySettings } from '../../src/domain/days'
import { createGoal, weeklyTarget, type Goal } from '../../src/domain/goal'
import { createRoutine, MODES, untouched, type Mode, type RoutineInput } from '../../src/domain/routine'
import { freeSlots } from '../../src/domain/slots'
import { routineInput } from './samples'

const NOW = '2027-01-05T06:42:10Z'
const TODAY = '2027-01-05' // a Tuesday
const WEEK = weekOf(TODAY)
const [MON, , WED, THU, FRI, SAT] = WEEK as [string, string, string, string, string, string, string]
const mark = (mode: DayMark['mode'], more: Partial<DayMark> = {}): DayMark => ({ mode, countsAs: null, relaxed: true, ...more })
const add = (title: string, plannedDate: string, plannedStart: string | null, plannedMinutes: number | null, more: Partial<ActivityInput> = {}) =>
  planActivity({ title, category: 'personal', note: '', plannedDate, plannedStart, plannedMinutes, goalId: null, ...more })
const lesson = (title: string, date: string, start: string, minutes: number) => add(title, date, start, minutes, { category: 'learning', commitment: 'class' })
const daily = (more: Partial<RoutineInput> = {}) => createRoutine({ ...routineInput, title: 'Run', weekdays: [1, 2, 3, 4, 5, 6, 7], start: '07:00', minutes: 30, modes: [...MODES], startsOn: '2026-12-01', ...more })
const settings = (more: Partial<DaySettings> = {}): DaySettings => ({ ...NO_DAY_SETTINGS, ...more })
const blocks = (date: string, days = readDays({}, settings()), activities: Activity[] = []) => shapeOf(date, days, activities).blocks.map((b) => `${b.why} ${b.from / 60}-${b.to / 60}`)

describe('the hours of a day', () => {
  it('keeps work from 08:00 to 16:00, with the way there and back', () => {
    expect(blocks(WED, readDays({ [WED]: mark('work') }, settings({ workCommute: 30 })))).toEqual(['travel 7.5-8', 'work 8-16', 'meal 12.5-13.5', 'travel 16-16.5'])
  })
  it('reads school from its classes only, with several on one day and the gap between them', () => {
    const days = readDays({ [WED]: mark('school') }, settings({ schoolCommute: 60, classBreak: 15, mealStart: null, mealEnd: null }))
    const classes = [lesson('Design', WED, '14:00', 60), lesson('History', WED, '09:00', 90)]
    const shape = shapeOf(WED, days, classes)
    expect(shape.isKnown).toBe(true)
    expect(blocks(WED, days, classes)).toEqual(['travel 8-9', 'class 9-10.5', 'break 10.5-10.75', 'break 13.75-14', 'class 14-15', 'travel 15-16'])
    expect(freeGaps(shape, WED, classes)).toEqual([{ from: '07:00', to: '08:00' }, { from: '10:45', to: '13:45' }, { from: '16:00', to: '22:00' }])
  })
  it('says that a school day without classes is unknown, and never uses the hours of work', () => {
    const days = readDays({ [WED]: mark('school') }, settings())
    const shape = shapeOf(WED, days, [lesson('On another day', THU, '09:00', 60)])
    expect(shape.isKnown).toBe(false)
    expect(shape.blocks.some((b) => b.why === 'work')).toBe(false)
    expect(freeGaps(shape, WED, [])).toEqual([])
  })
  it('does not count a class that was cancelled', () => {
    const days = readDays({ [WED]: mark('school') }, settings())
    expect(shapeOf(WED, days, [{ ...lesson('History', WED, '09:00', 90), status: 'skipped' }]).isKnown).toBe(false)
  })
  it('has no busy hours on vacation', () => expect(blocks(WED, readDays({ [WED]: mark('vacation') }, settings()))).toEqual([]))
  it('gives the same hours on the day the clocks change', () => {
    expect(blocks('2027-03-28', readDays({ '2027-03-28': mark('work') }, settings()))).toEqual(['work 8-16', 'meal 12.5-13.5'])
  })
})

describe('the usual week', () => {
  const usual: (Mode | null)[] = ['work', 'work', 'work', 'school', 'school', null, null]
  it('starts on its day, and never changes the days before', () => {
    const first = withUsualWeek(settings(), usual, WED)
    const days = readDays({}, withUsualWeek(first, usual.map(() => 'vacation'), '2027-01-14'))
    expect([MON, WED, THU, SAT, '2027-01-13', '2027-01-14'].map(days.modeOn)).toEqual([undefined, 'work', 'school', undefined, 'work', 'vacation'])
  })
  it('lets one day, a range or no mode win over it, and goes back', () => {
    const days = readDays({}, withUsualWeek(settings(), usual, MON))
    const away = withMarks(days, markDays(days, WED, FRI, 'vacation', TODAY))
    expect([WED, THU, FRI].map(away.modeOn)).toEqual(['vacation', 'vacation', 'vacation'])
    const none = withMarks(away, markDays(away, THU, THU, 'none', TODAY))
    expect(none.modeOn(THU)).toBeUndefined()
    expect(withMarks(none, markDays(none, WED, FRI, null, TODAY)).marks).toEqual({})
  })
  it('refuses a range that is backwards or too long', () => {
    expect(() => markDays(readDays({}, settings()), FRI, WED, 'work', TODAY)).toThrow()
    expect(() => markDays(readDays({}, settings()), WED, '2029-01-01', 'work', TODAY)).toThrow()
  })
})

describe('flexible routines', () => {
  const flexible = daily({ latest: '20:00' })
  const startOn = (days: ReturnType<typeof readDays>, stored: Activity[] = [], routine = flexible) => routinesOn([routine], days, stored, WED, WED)[0]?.plannedStart
  it('stays in its place when that is free, and goes after work when it is not', () => {
    expect(startOn(readDays({ [WED]: mark('work') }, settings()))).toBe('07:00')
    expect(startOn(readDays({ [WED]: mark('work') }, settings({ workCommute: 45 })))).toBe('16:45')
  })
  it('uses the gap between two classes, and avoids what is planned', () => {
    const days = readDays({ [WED]: mark('school') }, settings({ schoolCommute: 60 }))
    const classes = [lesson('History', WED, '08:00', 90), lesson('Design', WED, '15:00', 60)]
    expect(startOn(days, classes)).toBe('09:45') // after a break
    expect(startOn(days, [...classes, add('Dentist', WED, '09:45', 60, { commitment: 'confirmed' })])).toBe('10:45')
  })
  it('follows the classes when their hours change', () => {
    const days = readDays({ [WED]: mark('school') }, settings({ schoolCommute: 60 }))
    expect(startOn(days, [lesson('History', WED, '12:00', 60)])).toBe('07:00')
    expect(startOn(days, [lesson('History', WED, '08:00', 60)])).toBe('10:00')
  })
  it('has no time when school is unknown or nothing fits, and an exact time never moves', () => {
    expect(startOn(readDays({ [WED]: mark('school') }, settings()))).toBeNull()
    expect(startOn(readDays({ [WED]: mark('work') }, settings({ workCommute: 60 })), [], daily({ latest: '08:00' }))).toBeNull()
    expect(startOn(readDays({ [WED]: mark('work') }, settings({ workCommute: 60 })), [], daily())).toBe('07:00')
  })
  it('is still recognised as the routine after it found another moment', () => {
    const moved = routinesOn([flexible], readDays({ [WED]: mark('work') }, settings({ workCommute: 45 })), [], WED, WED)
    expect(untouched(flexible, moved, TODAY)).toHaveLength(1)
    expect(untouched(flexible, [{ ...moved[0]!, note: 'With Sam' }], TODAY)).toHaveLength(0)
  })
})

it('uses the version of each kind of day', () => {
  const run = daily({ variants: { vacation: { title: 'Short run', start: '10:00', minutes: 15 } } })
  const days = readDays({ [WED]: mark('vacation'), [THU]: mark('work') }, settings())
  expect(routinesOn([run], days, [], WED, THU).map((a) => [a.title, a.plannedStart, a.plannedMinutes])).toEqual([['Short run', '10:00', 15], ['Run', '07:00', 30]])
  expect(createRoutine({ ...routineInput, modes: ['work'], variants: { work: { title: 'Easy run', minutes: 30 }, vacation: { minutes: 5 } } }).variants).toEqual({}) // nothing different, or not its day
})

describe('vacation', () => {
  const run = daily()
  const days = readDays({ [MON]: mark('vacation') }, settings())
  it('never piles up what has no record, and still counts what you did', () => {
    const plan = planOf([run], days, [], MON, TODAY)
    expect(plan[0]!.optional).toBe(true)
    expect(waitingForYou(plan, TODAY)).toEqual([])
    expect(consistencyOf([run.id], plan, MON, TODAY).expected).toBe(0)
    expect(tally(plan, MON, TODAY, TODAY)).toMatchObject({ optional: 1, noRecord: 0 })
    const done = planOf([run], days, [complete(plan[0]!, NOW)], MON, TODAY)
    expect(consistencyOf([run.id], done, MON, TODAY)).toMatchObject({ done: 1, expected: 1 })
  })
  it('counts days from before this rule as they were counted then', () => {
    const older = readDays({ [MON]: mark('vacation', { relaxed: false }) }, settings())
    expect(consistencyOf([run.id], planOf([run], older, [], MON, TODAY), MON, TODAY).expected).toBe(1)
  })
})

describe('a sick day', () => {
  const run = daily({ category: 'movement', exercise: 'running' })
  const stretch = daily({ title: 'Stretch', category: 'movement', exercise: 'recovery', start: '19:00' })
  const pages = daily({ title: 'Pages', category: 'learning', start: '18:00' })
  const office = daily({ title: 'Inbox', category: 'work', modes: ['work'], start: '09:00' })
  const all = [run, stretch, pages, office]
  const work = withUsualWeek(settings(), ['work', 'work', 'work', 'work', 'work', null, null], '2026-12-28')
  const before = readDays({}, work)
  const sick = (from: string, to = from) => { const change = markDays(before, from, to, 'sick', TODAY); return { change, after: withMarks(before, change) } }
  const look = (from: string, to = from, stored: Activity[] = [], routines = all) => previewDays(before, sick(from, to).after, datesBetween(from, to), { routines, stored, today: TODAY, now: '06:00' })

  it('sets exercise aside, leaves the rest optional, and has no hours of work', () => {
    const { after } = sick(WED)
    expect(planOf(all, after, [], WED, WED).map((a) => [a.title, a.optional])).toEqual([['Stretch', true], ['Pages', true]])
    expect(excusedByMode(all, after, [], WED, WED).map((a) => a.title)).toEqual(['Run', 'Inbox'])
    expect(blocks(WED, after)).toEqual(['meal 12.5-13.5'])
    expect(sessionsOf([run], after, WEEK)).toEqual({ now: 6, usual: 7 })
  })
  it('asks about a paid class, and suggests to skip it without deciding for you', () => {
    const paid = daily({ title: 'Jazz', category: 'movement', exercise: 'dance', commitment: 'paid', weekdays: [3], start: '20:00' })
    const climb = { ...add('Climb', WED, '18:00', 60, { category: 'movement' }), exercise: 'other' as const }
    const dinner = add('Dinner', WED, '21:00', 60)
    const preview = look(WED, WED, [climb, dinner], [paid])
    expect(preview.isSick).toBe(true)
    expect(preview.affected.map((g) => [g.sessions[0]!.title, g.why, g.usual, g.isFirm])).toEqual([['Jazz', 'leaves', 'skip', true], ['Climb', 'off', 'skip', false]])
    expect(settle(preview, {}, false).map((a) => [a.title, a.status, a.excused])).toEqual([['Jazz', 'skipped', true], ['Climb', 'skipped', true]])
    expect(settle(preview, { [preview.affected[0]!.key]: { choice: 'keep' } }, false)[0]).toMatchObject({ title: 'Jazz', status: 'open' })
  })
  it('can be said the day after: nothing you did changes, and the rest is excused if you agree', () => {
    const done = complete(planOf([pages], before, [], MON, MON)[0]!, NOW)
    const { past } = look(MON, MON, [done])!
    expect(past!.excusable.map((a) => a.title)).toEqual(['Run', 'Stretch', 'Inbox'])
    expect(past).toMatchObject({ done: 1, expected: 4, expectedIfExcused: 1 })
  })
  it('asks a weekly goal for less, also when it is said later', () => {
    const goal = createGoal({ title: 'Portuguese', category: 'learning', weeklyMinutes: 150, sessions: null, sessionMinutes: null, startsOn: '2026-12-01', endsOn: null, modes: ['work', 'school'] }) as Goal & { weeklyMinutes: number }
    expect(weeklyTarget(goal, WEEK, before).minutes).toBe(150)
    expect(weeklyTarget(goal, WEEK, sick(WED).after)).toEqual({ minutes: 130, days: 6, usual: 7 })
    expect(weeklyTarget(goal, WEEK, sick(MON).after).minutes).toBe(130)
    expect(weeklyTarget(goal, WEEK, sick(WEEK[0]!, WEEK[6]!).after).minutes).toBe(0)
  })
  it('never receives a session that moves', () => {
    const missed = add('Call the bank', TODAY, '18:00', 30)
    const slots = freeSlots(missed, { activities: [missed], routines: [], days: sick(WED, FRI).after }, TODAY, '08:00')
    expect(slots.map((s) => s.date).filter((d) => d >= WED && d <= FRI)).toEqual([])
    expect(slots.length).toBeGreaterThan(0)
  })
})

describe('the preview', () => {
  const days = readDays({}, settings())
  const context = { today: TODAY, now: '09:00' }
  const look = (mode: DayMark['mode'] | null, routines: RoutineInput[], stored: Activity[] = [], from = WED, to = from, before = days) => {
    const all = routines.map(createRoutine)
    const change = markDays(before, from, to, mode, TODAY)
    return { all, change, after: withMarks(before, change), preview: previewDays(before, withMarks(before, change), datesBetween(from, to), { ...context, routines: all, stored }) }
  }
  const run = { ...routineInput, title: 'Run', weekdays: [1, 2, 3, 4, 5, 6, 7], start: '18:30', modes: ['work', 'school'] as Mode[], startsOn: '2026-12-01' }

  it('lists what leaves, and keeps what is important unless you say otherwise', () => {
    const { preview } = look('vacation', [run, { ...run, title: 'Therapy', commitment: 'paid', start: '17:00' }, { ...run, title: 'Swim', priority: 'high', start: '12:00' }])
    expect(preview.affected.map((g) => [g.sessions[0]!.title, g.why, g.isFirm, g.usual])).toEqual([['Therapy', 'leaves', true, 'keep'], ['Swim', 'leaves', true, 'keep'], ['Run', 'leaves', false, 'skip']])
    expect(preview.counts.map((c) => [c.title, c.before, c.after])).toEqual([['Run', 1, 0], ['Therapy', 1, 0], ['Swim', 1, 0]])
    expect(settle(preview, {}, false).map((a) => a.title)).toEqual(['Therapy', 'Swim']) // stored as they are, so they stay on the day
  })
  it('finds what runs into work, and offers a free moment that really is free', () => {
    const dentist = add('Dentist', WED, '10:00', 60, { commitment: 'confirmed' })
    const { preview, after } = look('work', [], [dentist, add('Call', WED, '18:00', 30)])
    expect(preview.affected).toHaveLength(1)
    expect(preview.affected[0]).toMatchObject({ why: 'conflict', isFirm: true, usual: 'keep', block: { why: 'work' } })
    const key = preview.affected[0]!.key
    expect(settle(preview, {}, false)).toEqual([]) // nothing moves by itself
    expect(settle(preview, { [key]: { choice: 'skip' } }, false)[0]).toMatchObject({ id: dentist.id, status: 'skipped', excused: true })
    const moved = settle(preview, { [key]: { choice: 'move', slot: preview.affected[0]!.slots[0]! } }, false).at(-1)!
    expect(conflictsOf([moved], after).size).toBe(0)
    expect(moved.commitment).toBe('confirmed')
  })
  it('names what stays, what is replaced and the school days that are unknown', () => {
    const marked = readDays({ [WED]: mark('work') }, settings())
    const { preview } = look('school', [], [add('Dentist', WED, '10:00', 60, { commitment: 'confirmed' })], WED, WED, marked)
    expect(preview).toMatchObject({ replaced: [WED], unknownSchool: [WED] })
    expect(preview.staying.map((a) => a.title)).toEqual(['Dentist'])
  })
  it('asks about work on a day off, and says nothing when nothing changes', () => {
    expect(look('vacation', [], [add('Report', WED, '10:00', 60, { category: 'work' })]).preview.affected[0]).toMatchObject({ why: 'off', usual: 'keep' })
    expect(isWorthAsking(look('work', []).preview)).toBe(false)
  })
  it('gives each session of a range its own free moment', () => {
    const { preview } = look('work', [{ ...run, start: '10:00' }], [], WED, FRI)
    const [group] = preview.affected
    expect(group!.sessions).toHaveLength(3)
    const moments = group!.moves.filter((slot) => slot !== null).map((slot) => `${slot.date} ${slot.start}`)
    expect(new Set(moments).size).toBe(moments.length)
  })
  it('checks the usual week in the same way', () => {
    const after = withSettings(days, withUsualWeek(settings(), ['work', 'work', 'work', 'school', 'school', 'vacation', 'vacation'], TODAY))
    const preview = previewDays(days, after, datesBetween(TODAY, '2027-01-11'), { ...context, routines: [createRoutine(run)], stored: [] })
    expect(preview.counts).toEqual([{ title: 'Run', before: 7, after: 5 }])
    expect(preview.unknownSchool).toEqual([THU, FRI])
  })
})

describe('days that are over', () => {
  const run = daily({ modes: ['work'] })
  const swim = daily({ title: 'Swim', start: '18:00' })
  const days = readDays({ [MON]: mark('work') }, settings())
  const stored = [complete(planOf([swim], days, [], MON, MON)[0]!, NOW)]
  const change = markDays(days, MON, MON, 'vacation', TODAY)
  const after = withMarks(days, change)
  const numbers = (d: typeof days, list = stored) => { const { done, expected } = consistencyOf([run.id, swim.id], planOf([run, swim], d, list, MON, MON), MON, TODAY); return { done, expected } }

  it('keep their numbers when their kind changes', () => {
    expect(after.modeOn(MON)).toBe('vacation')
    expect(numbers(after)).toEqual(numbers(days))
    const again = withMarks(after, markDays(after, MON, MON, 'school', TODAY)) // also after a second change
    expect(numbers(again)).toEqual(numbers(days))
  })
  it('excuse what has no record only when you ask, and show the effect first', () => {
    const preview = previewDays(days, after, [MON], { routines: [run, swim], stored, today: TODAY, now: '09:00' })
    expect(preview.past).toMatchObject({ done: 1, expected: 2, expectedIfExcused: 1 })
    expect(preview.affected).toEqual([])
    expect(settle(preview, {}, false)).toEqual([])
    const settled = settle(preview, {}, true)
    expect(settled.map((a) => [a.title, a.status, a.excused])).toEqual([['Run', 'skipped', true]])
    expect(numbers(after, [...stored, ...settled])).toEqual({ done: 1, expected: 1 })
  })
})

it('tells planned, done, skipped and excused apart', () => {
  const run = daily({ modes: ['work'] })
  const days = readDays({ [WED]: mark('vacation') }, withUsualWeek(settings(), ['work', 'work', 'work', null, null, null, null], MON))
  const plan = planOf([run], days, [], MON, WED)
  expect(plan.map((a) => a.plannedDate)).toEqual([MON, TODAY])
  expect(excusedByMode([run], days, plan, MON, WED).map((a) => a.plannedDate)).toEqual([WED])
  expect(tally([excuse(plan[0]!), complete(plan[1]!, NOW)], MON, WED, WED)).toMatchObject({ done: 1, excused: 1, skipped: 0 })
  expect(sessionsOf([run], days, WEEK)).toEqual({ now: 6, usual: 7 })
})

describe('classes that change', () => {
  const days = readDays({ [WED]: mark('school') }, settings())
  const yoga = add('Yoga', WED, '11:00', 60, { commitment: 'paid' })
  const before = lesson('Design', WED, '09:00', 60)
  const look = (changed: Activity) => previewDays(days, days, [WED], { routines: [], stored: [before, yoga], storedAfter: [changed, yoga], except: [changed.id], today: TODAY, now: '09:00' })
  it('finds what the new hours run into, without moving it', () => {
    const preview = look({ ...before, plannedStart: '11:30' })
    expect(preview.affected.map((g) => [g.sessions[0]!.title, g.usual, g.block?.title])).toEqual([['Yoga', 'keep', 'Design']])
    expect(settle(preview, {}, false)).toEqual([])
  })
  it('has nothing to ask when the new hours are free', () => expect(look({ ...before, plannedStart: '15:00' }).affected).toEqual([]))
  it('needs a start and a length', () => expect(() => add('Design', WED, null, 60, { commitment: 'class' })).toThrow())
})

it('offers no free moment on a school day that is unknown', () => {
  const plan = { activities: [], routines: [], days: readDays(Object.fromEntries(datesBetween(TODAY, '2027-01-11').map((date) => [date, mark(date === THU ? 'work' : 'school')])), settings()) }
  expect(freeSlots(add('Call', TODAY, '10:00', 30), plan, TODAY, '09:00').map((slot) => slot.date)).toEqual([THU])
})

describe('weekly goals', () => {
  const study = createGoal({ title: 'Study', category: 'learning', weeklyMinutes: 150, sessionMinutes: null, startsOn: MON, endsOn: null, modes: ['work', 'school'] })
  it('ask for the share of the days that the week has', () => {
    const days = readDays({ [THU]: mark('vacation'), [FRI]: mark('vacation') }, withUsualWeek(settings(), ['work', 'work', 'work', 'school', 'school', 'vacation', 'vacation'], MON))
    expect(weeklyTarget(study as Goal & { weeklyMinutes: number }, WEEK, days)).toEqual({ minutes: 90, days: 3, usual: 5 })
  })
  it('stay whole without kinds of day, and never ask for more', () => {
    expect(weeklyTarget(study as Goal & { weeklyMinutes: number }, WEEK, readDays({}, settings())).minutes).toBe(150)
    expect(weeklyTarget(study as Goal & { weeklyMinutes: number }, WEEK, readDays({ [SAT]: mark('work') }, withUsualWeek(settings(), ['work', 'vacation', 'vacation', 'vacation', 'vacation', 'vacation', 'vacation'], MON))).minutes).toBe(150)
  })
})
