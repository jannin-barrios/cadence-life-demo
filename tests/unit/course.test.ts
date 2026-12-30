import { describe, expect, it } from 'vitest'
import { complete, planActivity, reschedule, skip, type Activity } from '../../src/domain/activity'
import { createAnnualGoal, type AnnualGoal } from '../../src/domain/annualGoal'
import { courseDates, createCourse, currentOf, editCourse, pauseCourse, resumeCourse, roadmapOf, startCourse, withCourses, type CourseInput } from '../../src/domain/course'
import { fullPlan, NO_DAY_SETTINGS, readDays, type DayMarks } from '../../src/domain/days'
import { blockInTheWay, shapeOf } from '../../src/domain/days'
import { isLinked, linksOf, towards } from '../../src/domain/links'
import { createMilestone, reach } from '../../src/domain/milestone'
import { createRoutine } from '../../src/domain/routine'
import { routineInput } from './samples'

// Everything here is invented. The Wednesdays of January 2027 are the 6th, 13th, 20th and 27th, and those of February the 3rd, 10th, 17th and 24th.
const input: CourseInput = { title: 'Glazes', kind: 'course', units: [], helps: null, note: '', group: '', next: '', startOn: '2027-01-06', targetOn: '2027-01-29', sessions: 3, goalId: null }
const goalWith = (...courses: Partial<CourseInput>[]): AnnualGoal => createAnnualGoal({ title: 'Ceramics', category: 'learning', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null, milestones: [createMilestone({ title: 'Show a pot' }), ...courses.map((c) => createCourse({ ...input, ...c }))] })
const first = (goal: AnnualGoal) => goal.milestones[1]!.id
const two = () => goalWith({}, { title: 'Kilns', startOn: '2027-02-03', targetOn: '2027-02-26' })
const settings = { ...NO_DAY_SETTINGS, weeks: [{ from: '2027-01-01', days: ['work', 'work', 'work', 'work', 'work', null, null] as never }] }
const lesson = (goal: AnnualGoal) => createRoutine({ ...routineInput, title: 'Study', category: 'learning', tracking: 'course', weekdays: [3], start: '12:00', minutes: 60, modes: ['work'], annualGoalIds: [goal.id] })

function read(goal: AnnualGoal, today: string, change: (all: Activity[]) => Activity[] = () => [], marks: DayMarks = {}) {
  const [routine, days] = [lesson(goal), readDays(marks, settings)]
  const [from, to] = ['2027-01-01', '2027-04-30']
  const stored = change(fullPlan([routine], days, [], from, to).activities)
  const map = roadmapOf(goal, [routine], stored, days, today)
  const { activities, courses } = withCourses(fullPlan([routine], days, stored, from, to).activities, stored, [map], today)
  return { map, activities, courses, routine, on: (month: string) => activities.filter((a) => a.plannedDate.startsWith(month) && a.status !== 'rescheduled').sort((a, b) => a.plannedDate.localeCompare(b.plannedDate)).map((a) => `${a.plannedDate.slice(8)}${a.optional ? '?' : ''}`), days: map.courses.map((c) => `${c.state} ${c.start} ${c.finish}`) }
}
const did = (...dates: string[]) => (all: Activity[]) => all.filter((a) => dates.includes(a.plannedDate)).map((a) => complete(a, `${a.plannedDate}T13:00:00Z`))

describe('the plan of a course', () => {
  it('asks for its sessions, leaves the fourth week free and gives each course its two days', () => {
    const { on, days, map } = read(two(), '2027-01-04')
    expect(on('2027-01')).toEqual(['06', '13', '20'])
    expect(on('2027-02')).toEqual(['03', '10', '17'])
    expect(days).toEqual(['planned 2027-01-06 2027-01-29', 'planned 2027-02-03 2027-02-26'])
    expect(courseDates([map], '2027-01-04').map((d) => `${d.kind} ${d.date} ${d.state}`)).toEqual(['start 2027-01-06 open', 'finish 2027-01-29 open', 'start 2027-02-03 open', 'finish 2027-02-26 open'])
  })
  it('begins on the next day that really has a session, never on one that is taken', () => {
    const vacation = { '2027-01-06': { mode: 'vacation', countsAs: null, relaxed: false } } as DayMarks
    expect(read(two(), '2027-01-04', undefined, vacation).days[0]).toBe('planned 2027-01-13 2027-02-03')
    expect(read(two(), '2027-01-04', undefined, vacation).days[1]).toBe('planned 2027-02-10 2027-03-03') // it waits for the first one
  })
  it('offers a spare session, optional and no longer, only when one did not happen', () => {
    expect(read(two(), '2027-01-26', did('2027-01-06', '2027-01-13', '2027-01-20')).on('2027-01')).toEqual(['06', '13', '20'])
    const missed = read(two(), '2027-01-26', did('2027-01-06', '2027-01-20'))
    expect(missed.on('2027-01')).toEqual(['06', '13', '20', '27?'])
    expect(missed.activities.find((a) => a.plannedDate === '2027-01-27')).toMatchObject({ plannedMinutes: 60, optional: true })
    expect(read(two(), '2027-01-11', (all) => [...did('2027-01-06')(all), ...all.filter((a) => a.plannedDate === '2027-01-13').map(skip)]).on('2027-01')).toEqual(['06', '13', '20', '27?'])
    expect(read(two(), '2027-01-12', (all) => [...did('2027-01-06')(all), ...all.filter((a) => a.plannedDate === '2027-01-13').flatMap((a) => reschedule(a, '2027-01-14', '12:00'))]).on('2027-01')).toEqual(['06', '14', '20']) // it moved, so nothing is missing
  })
  it('counts completed sessions only, each for one course, and finishes nothing by itself', () => {
    const { map, days } = read(two(), '2027-01-28', did('2027-01-06', '2027-01-13', '2027-01-20'))
    expect(map.courses.map((c) => c.done.length)).toEqual([3, 0])
    expect(days[0]).toBe('active 2027-01-06 2027-01-29')
    const part = read(two(), '2027-01-28', (all) => did('2027-01-06')(all).map((a) => ({ ...a, partial: true })))
    expect(part.map.courses[0]!.done).toHaveLength(0)
  })
  it('when one takes longer, the next ones wait and never share a month', () => {
    const { days, map } = read(two(), '2027-02-08', did('2027-01-06'))
    expect(days).toEqual(['active 2027-01-06 2027-01-29', 'planned 2027-02-10 2027-03-03'])
    expect(map.courses[1]!.isMoved).toBe(true)
    const goal = two()
    expect(read(editCourse(goal, first(goal), { ...input, targetOn: '2027-02-12' }), '2027-01-20', did('2027-01-06')).days[1]).toBe('planned 2027-02-17 2027-03-10')
  })
  it('shows a target that passed without calling it late, and a finished one on its own day', () => {
    const goal = two()
    const { map } = read(goal, '2027-02-01', did('2027-01-06'))
    expect(courseDates([map], '2027-02-01').map((d) => d.state)).toEqual(['reached', 'passed', 'open', 'open'])
    const done = { ...goal, milestones: goal.milestones.map((m, i) => (i === 1 ? reach(m, '2027-01-20', 'My notes', 'x', '2027-01-21') : m)) }
    const after = read(done, '2027-01-21', did('2027-01-06', '2027-01-13', '2027-01-20'))
    expect(after.days).toEqual(['completed 2027-01-06 2027-01-20', 'planned 2027-02-03 2027-02-26'])
    expect(after.on('2027-01')).toEqual(['06', '13', '20'])
  })
  it('keeps the routine as it is without courses, and after the last one', () => {
    expect(read(goalWith(), '2027-01-04').on('2027-01')).toEqual(['06', '13', '20', '27'])
  })
})

describe('starting, pausing and going on', () => {
  it('has one open course at a time', () => {
    const goal = two()
    const { map } = read(goal, '2027-01-08', did('2027-01-06'))
    expect(() => startCourse(map, goal.milestones[2]!.id, '2027-01-08')).toThrow('“Glazes” is still open')
    expect(currentOf(map)!.milestone.title).toBe('Glazes')
  })
  it('a pause keeps what you did, empties the plan, and goes on with what is left', () => {
    const goal = two()
    const { map } = read(goal, '2027-01-14', did('2027-01-06', '2027-01-13'))
    const paused = pauseCourse(goal, map.courses[0]!, '2027-01-14')
    const waiting = read(paused, '2027-01-14', did('2027-01-06', '2027-01-13'))
    expect(waiting.on('2027-01')).toEqual(['06', '13'])
    expect(waiting.map.courses[0]).toMatchObject({ state: 'paused', finish: null })
    expect(waiting.map.courses[0]!.done).toHaveLength(2)
    const later = read(paused, '2027-03-01', did('2027-01-06', '2027-01-13'))
    const back = resumeCourse(later.map, later.map.courses[0]!, '2027-03-01')
    const again = read(back, '2027-03-01', did('2027-01-06', '2027-01-13'))
    expect(again.days).toEqual(['active 2027-01-06 2027-03-08', 'planned 2027-03-10 2027-03-31'])
  })
  it('gives its sessions the weekly goal of the course, and of no other', () => {
    const goal = goalWith({ goalId: 'cert' }, { title: 'Kilns', startOn: '2027-02-03', targetOn: '2027-02-26' })
    const { activities } = read(goal, '2027-01-04')
    expect(activities.map((a) => a.goalId).slice(0, 6)).toEqual(['cert', 'cert', 'cert', null, null, null])
  })
  it('takes only real links, and an end after its beginning', () => {
    expect(() => createCourse({ ...input, units: [{ title: 'Ash', url: 'javascript:alert(1)', doneOn: null }] })).toThrow('https://')
    expect(() => createCourse({ ...input, targetOn: '2027-01-01' })).toThrow('before it begins')
  })
})

describe('a project, and what it prepares', () => {
  it('keeps several courses with their links, and prepares a milestone without marking it', () => {
    const goal = two()
    const show = goal.milestones[0]!
    const units = [{ title: 'Ash', url: 'https://example.com/ash', doneOn: '2027-01-13' }, { title: '  ', url: '', doneOn: null }]
    const next = editCourse(goal, first(goal), { ...input, kind: 'project', units, helps: show.id, note: ' Six tiles ', group: 'Glazing' })
    expect(next.milestones[1]).toMatchObject({ note: 'Six tiles', group: 'Glazing', doneOn: null, course: { kind: 'project', units: [units[0]] } })
    const { map, routine } = read(next, '2027-01-14', did('2027-01-06', '2027-01-13'))
    expect(map.courses[0]!.helps?.id).toBe(show.id)
    expect(map.courses.map((c) => c.state)).toEqual(['active', 'planned']) // a unit that is done completes nothing else
    expect(linksOf(next, show, { goals: [], library: null, routines: [routine] }, '2027-01-14').series.map((s) => s.id)).toEqual([routine.id])
    expect(() => createCourse({ ...input, units: [{ title: '', url: 'https://example.com', doneOn: null }] })).toThrow('which course')
  })
  it('lets the next one begin on its day when you put a long course aside', () => {
    const goal = two()
    const { map } = read(goal, '2027-02-02', did('2027-01-06', '2027-01-13', '2027-01-20'))
    const aside = pauseCourse(goal, map.courses[0]!, '2027-02-02')
    const waiting = read(aside, '2027-02-02', did('2027-01-06', '2027-01-13', '2027-01-20'))
    const both = read(startCourse(waiting.map, aside.milestones[2]!.id, '2027-02-03'), '2027-02-03', did('2027-01-06', '2027-01-13', '2027-01-20'))
    expect(both.map.courses.map((c) => c.state)).toEqual(['paused', 'active'])
    expect(both.on('2027-02')).toEqual(['03', '10', '17'])
  })
})

describe('what a milestone has in the calendar', () => {
  const none = { goals: [], library: null }
  it('finds the routines that feed it, its own day, or nothing', () => {
    const publish = createMilestone({ title: 'Show it' })
    const goal = createAnnualGoal({ title: 'Pots', category: 'work', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null, milestones: [publish] })
    const run = createRoutine({ ...routineInput, exercise: 'running', annualGoalIds: [goal.id] })
    const of = (m: Parameters<typeof linksOf>[1], routines = [run]) => linksOf(goal, m, { ...none, routines }, '2027-01-04')
    expect(isLinked(of(publish))).toBe(false) // helping the goal says nothing about this step
    expect(of({ ...publish, targetOn: '2027-03-31' }).date).toBe('2027-03-31')
    expect(of({ ...publish, via: [run.id] }).series.map((s) => s.id)).toEqual([run.id])
    expect(of({ ...publish, rule: { kind: 'distance', exercise: 'running', km: 5 }, byItself: true }).series).toHaveLength(1)
    expect(of({ ...publish, rule: { kind: 'sessions', exercises: ['dance'], count: 5 }, byItself: true }).series).toHaveLength(0)
    expect(of({ ...publish, via: [run.id] }, [{ ...run, pauses: [{ from: '2027-01-01', to: null }] }]).series).toHaveLength(0)
    expect(towards(run.id, [{ ...goal, milestones: [{ ...publish, via: [run.id] }] }])).toHaveLength(1)
  })
})

it('the lunch break of a working day is yours, and the hours around it are not', () => {
  const at = (plannedStart: string) => blockInTheWay(planActivity({ title: 'Study', category: 'learning', note: '', plannedDate: '2027-01-06', plannedStart, plannedMinutes: 60, goalId: null }), shapeOf('2027-01-06', readDays({}, settings), []))?.why
  expect(at('12:30')).toBeUndefined()
  expect(at('12:00')).toBe('work')
})
