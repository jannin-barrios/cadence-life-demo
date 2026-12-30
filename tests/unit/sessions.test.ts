import { describe, expect, it } from 'vitest'
import { complete, logExtra, planActivity, recordFacts, reschedule, skip, type Activity } from '../../src/domain/activity'
import { annualProgress, createAnnualGoal } from '../../src/domain/annualGoal'
import { addDays } from '../../src/domain/dates'
import { exerciseOf, type Movement } from '../../src/domain/exercise'
import { createGoal, sessionProgress, takesLinks, type Goal, type SessionRule } from '../../src/domain/goal'
import { createRoutine, suggestActivities } from '../../src/domain/routine'
import { weekOfGoal, type WeekData } from '../../src/ui/weekOfGoal'
import { routineInput } from './samples'

/** "At least three sessions a week", with invented sessions. The week goes from Monday 4 to Sunday 10 January 2027. */
const [MON, SUN] = ['2027-01-04', '2027-01-10'] as const
const NOW = '2027-01-10T20:00:00Z'
const ALL = ['running', 'gymnastics', 'dance', 'strength', 'acrobatics', 'skiing'] as const
const rule = (more: Partial<SessionRule> = {}): SessionRule => ({ target: 3, exercises: [...ALL], shortest: 20, countsPartial: false, ...more })
type SessionGoal = Goal & { sessions: SessionRule }
const goalWith = (more: Partial<SessionRule> = {}, category: Goal['category'] = 'movement') =>
  createGoal({ title: 'Move', category, weeklyMinutes: null, sessions: rule(more), sessionMinutes: null, startsOn: '2027-01-01', endsOn: null, modes: ['work'] }) as SessionGoal
const goal = goalWith()
const plan = (title: string, exercise: Movement | null, day = '2027-01-05') => planActivity({ title, category: 'movement', exercise, note: '', plannedDate: day, plannedStart: null, plannedMinutes: 60, goalId: null })
const done = (title: string, exercise: Movement | null, { day = '2027-01-05', minutes = 60 as number | null, partial = false } = {}) => recordFacts(plan(title, exercise, day), { minutes, partial, completedOn: day, log: {} }, NOW)
const progress = (activities: Activity[], of: SessionGoal = goal, routines = [] as ReturnType<typeof createRoutine>[]) => sessionProgress(of, activities, routines, MON, SUN)
const names = (activities: Activity[], of = goal) => progress(activities, of).counted.map((a) => a.title)

describe('what counts as a session', () => {
  it('counts every kind you chose, and nothing else', () => {
    const activities = [...ALL.map((kind) => done(kind, kind)), done('Stretch', 'recovery'), done('Bike to work', 'commute'), done('Lengths', 'swimming')]
    expect(names(activities)).toEqual([...ALL])
    expect(progress(activities).leftOut).toEqual([])
  })
  it('counts only what happened', () => {
    const activities = [plan('Later', 'running'), skip(plan('Skipped', 'dance')), ...reschedule(plan('Moved', 'dance'), '2027-01-08', null), done('Real', 'running')]
    expect(progress(activities)).toMatchObject({ counted: [{ title: 'Real' }], planned: 2 }) // the moved one is planned once
  })
  it('never replaces sessions with minutes: one very long day is one session', () => {
    expect(names([done('Ski', 'skiing', { minutes: 400 })])).toHaveLength(1)
  })
  it('does not count recovery even when it is linked to the goal', () => {
    expect(names([{ ...done('Stretch', 'recovery'), goalId: goal.id }])).toEqual([])
  })
  it('puts a session in the week in which it happened, not in the one it was planned for', () => {
    const late = recordFacts(plan('Late', 'running', '2027-01-03'), { minutes: 30, partial: false, completedOn: MON, log: {} }, NOW)
    const early = recordFacts(plan('Early', 'running', '2027-01-06'), { minutes: 30, partial: false, completedOn: '2027-01-02', log: {} }, NOW)
    expect(names([late, early])).toEqual(['Late'])
    expect(names([done('Before', 'running', { day: '2027-01-03' }), done('Monday', 'running', { day: MON }), done('Sunday', 'running', { day: SUN })])).toEqual(['Monday', 'Sunday'])
  })
})

describe('part of a session, or too little', () => {
  const some = [done('Short', 'running', { minutes: 5 }), done('Enough', 'running', { minutes: 20 }), done('Part', 'dance', { minutes: 45, partial: true }), done('Part, not timed', 'dance', { minutes: null, partial: true }), done('Tiny part', 'dance', { minutes: 5, partial: true }), done('Not timed', 'dance', { minutes: null })]
  it('never counts a part unless you say so, and says why something is left out', () => {
    expect(names(some)).toEqual(['Enough', 'Not timed'])
    expect(progress(some).leftOut.map(({ activity, why }) => [activity.title, why])).toEqual([['Short', 'short'], ['Part', 'partial'], ['Part, not timed', 'partial'], ['Tiny part', 'partial']])
  })
  it('counts a part from the minimum on when you allow it, and never one of unknown length', () => {
    const open = goalWith({ countsPartial: true })
    expect(names(some, open)).toEqual(['Enough', 'Part', 'Not timed'])
    expect(progress(some, open).leftOut.map(({ why }) => why)).toEqual(['short', 'untimed part', 'short'])
  })
  it('needs a minimum before it counts parts', () => {
    expect(() => goalWith({ countsPartial: true, shortest: null })).toThrow('how many minutes')
  })
})

describe('nothing is counted twice', () => {
  it('counts one record once, even if it arrives twice', () => {
    const jazz = done('Jazz', 'dance')
    expect(names([jazz, { ...jazz }, jazz])).toEqual(['Jazz'])
  })
  it('gives the same session of a routine one identity on both devices', () => {
    const routine = createRoutine({ ...routineInput, exercise: 'running', modes: ['work'], weekdays: [2] })
    const [phone] = suggestActivities([routine], {}, [], MON, SUN)
    const [mac] = suggestActivities([routine], {}, [], MON, SUN)
    expect(names([complete(phone!, NOW), complete(mac!, NOW)])).toHaveLength(1)
  })
  it('lets one dance class help the weekly goal, a dance goal and a goal of the year, with one record', () => {
    const year = createAnnualGoal({ title: 'Dance', category: 'movement', note: '', year: 2027, measure: 'sessions', target: 40, milestones: [], achievedOn: null })
    const routine = createRoutine({ ...routineInput, title: 'Jazz', exercise: 'dance', weekdays: [2], modes: ['work'], annualGoalIds: [year.id] })
    const activities = [complete(suggestActivities([routine], {}, [], MON, SUN)[0]!, NOW)]
    expect(progress(activities).counted).toHaveLength(1)
    expect(progress(activities, goalWith({ target: 2, exercises: ['dance'] })).counted).toHaveLength(1)
    expect(annualProgress(year, [routine], activities)!.done).toBe(1)
    expect(activities).toHaveLength(1)
  })
})

describe('the kind of exercise', () => {
  it('is never guessed from a name, and says what is missing', () => {
    expect(progress([done('Jazz dance class', null)])).toMatchObject({ counted: [], leftOut: [{ why: 'no kind' }] })
  })
  it('comes from the routine for sessions from before it was said, and the session itself wins', () => {
    const routine = createRoutine({ ...routineInput, exercise: 'dance' })
    const old = { ...done('Old', null), routineId: routine.id }
    expect(exerciseOf(old, [routine])).toBe('dance')
    expect(exerciseOf({ ...old, exercise: 'recovery' }, [routine])).toBe('recovery')
    expect(progress([old], goal, [routine]).counted).toHaveLength(1)
  })
  it('goes away when something is not movement', () => {
    expect(logExtra({ title: 'Read', category: 'learning', exercise: 'running', note: '', plannedDate: MON, plannedStart: null, plannedMinutes: 20, goalId: null }, NOW).exercise).toBeNull()
  })
})

describe('the goal', () => {
  it('needs no kinds of day, because the form does not ask for them', () => {
    expect(createGoal({ ...goal, modes: [] }).modes).toEqual(['work', 'school', 'vacation'])
  })
  it('asks for the same on vacation: its target has no kind of day', () => {
    expect(goal).toMatchObject({ weeklyMinutes: null, sessions: { target: 3 }, modes: ['work', 'school', 'vacation'] })
  })
  it('says the same in a week of vacation as in a week of work, on every screen', () => {
    const week = Array.from({ length: 7 }, (_, i) => addDays(MON, i))
    const activities = [done('Ski', 'skiing'), done('Run', 'running', { day: '2027-01-07' }), done('Part', 'dance', { minutes: 40, partial: true })]
    const inWeekOf = (mode: 'work' | 'vacation') => weekOfGoal(goal, { activities, routines: [], days: Object.fromEntries(week.map((d) => [d, { mode, countsAs: null, relaxed: false }])) } as unknown as WeekData, week)
    expect(inWeekOf('vacation')).toMatchObject({ text: '2 / 3 sessions', target: 3, sessions: ['Ski', 'Run'], leftOut: ['Part: done in part'] })
    expect(inWeekOf('vacation')).toEqual(inWeekOf('work'))
  })
  it('counts what you link when it has no kinds, so any area can have one', () => {
    const study = goalWith({ exercises: [], shortest: null }, 'learning')
    const session = logExtra({ title: 'Verbs', category: 'learning', note: '', plannedDate: MON, plannedStart: null, plannedMinutes: 20, goalId: study.id }, NOW)
    expect(progress([session, { ...session, id: crypto.randomUUID(), goalId: null }], study).counted).toHaveLength(1)
    expect([takesLinks(study), takesLinks(goal)]).toEqual([true, false])
    expect(goalWith({}, 'learning').sessions.exercises).toEqual([]) // kinds of exercise are only for movement
  })
  it('counts time or sessions, never both, and needs a real target', () => {
    expect(() => createGoal({ ...goal, weeklyMinutes: 90 })).toThrow('not both')
    expect(() => createGoal({ ...goal, sessions: null })).toThrow('how much time')
    for (const target of [0, 2.5, 51]) expect(() => goalWith({ target })).toThrow('how many sessions')
  })
})
