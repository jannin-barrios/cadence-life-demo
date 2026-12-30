import { describe, expect, it } from 'vitest'
import { complete, planActivity, recordFacts, reschedule, skip, type Activity } from '../../src/domain/activity'
import { fromBackup, toBackup } from '../../src/domain/backup'
import { addDays } from '../../src/domain/dates'
import { createRoutine, suggestActivities, untouched, type Routine } from '../../src/domain/routine'
import type { ActivityLog } from '../../src/domain/tracking'
import { GUIDES } from '../../src/domain/workout/library'
import { fitnessOf, formatPace, paceFor, racesOf, readTime } from '../../src/domain/workout/pace'
import { adapt, cautionsFor, expectedKm, isLedByTeacher, prescriptionFor, progressOf, trendOf, withWorkouts } from '../../src/domain/workout/progress'
import { canDropWalks, isWorkout, mainSeconds, minutesOf, mostStep, newAt, prescribe, setItem, TEMPLATES, withoutWalks, type TemplateKey, type Workout } from '../../src/domain/workout/workout'
import { demoData } from '../../src/demo/seed'
import { routineInput } from './samples'

const NOW = '2027-06-30T10:00:00Z'
const routine = (template: TemplateKey, more: Partial<Routine> = {}): Routine =>
  ({ ...createRoutine({ ...routineInput, title: TEMPLATES[template].name, exercise: TEMPLATES[template].kind === 'run' ? 'running' : 'strength', modes: ['work', 'school', 'vacation'], workout: { template, pacesFrom: null } }), ...more })
const easy = routine('easy-run')
const on = (date: string, r: Routine = easy): Activity => ({ ...planActivity({ title: r.title, category: 'movement', note: '', plannedDate: date, plannedStart: '06:30', plannedMinutes: 30, goalId: null }), routineId: r.id, routineDate: date, tracking: 'run' })
const did = (date: string, log: ActivityLog = {}, more: Partial<Activity> = {}, r = easy, minutes: number | null = 30): Activity =>
  ({ ...recordFacts(on(date, r), { minutes, partial: false, completedOn: date, log }, NOW), ...more })
const step = (list: Activity[], before = '2027-01-26', template: TemplateKey = 'easy-run', routines = [easy]) => progressOf(template, list, routines, before).step

describe('what a session asks for', () => {
  it('starts with the first session of the NHS plan: one minute of running and a minute and a half of walking', () => {
    expect(prescribe('easy-run', 0).run).toMatchObject({ warmUp: 5, run: 60, walk: 90, times: 7, coolDown: 5, effort: [3, 4], pace: null })
  })
  it('keeps every easy run and both circuits inside the half hour or twenty minutes they have', () => {
    for (let s = 0; s <= mostStep('easy-run'); s++) expect(minutesOf(prescribe('easy-run', s))).toBeLessThanOrEqual(31)
    expect(minutesOf(prescribe('balance-turns', 0))).toBeLessThanOrEqual(30)
    for (let s = 0; s <= mostStep('core-lines'); s++) { // stronger, not longer
      expect(minutesOf(prescribe('core-lines', s))).toBeLessThanOrEqual(20)
      expect(minutesOf(prescribe('balance-turns', s))).toBeLessThanOrEqual(32)
    }
  })
  it('makes strength grow in repetitions first, then in form, and leaves warming up and turns as they are', () => {
    const at = (s: number, exercise: string) => prescribe('balance-turns', s).items.find((i) => i.exercise === exercise)!
    expect([0, 1, 2, 3, 4].map((s) => [at(s, 'split-squat').reps, at(s, 'split-squat').version])).toEqual([[8, 'usual'], [10, 'usual'], [6, 'harder'], [8, 'harder'], [10, 'harder']])
    for (let s = 0; s <= mostStep('balance-turns'); s++) expect(at(s, 'quarter-turns')).toMatchObject({ reps: 3, version: 'usual' })
  })
  it('has an easier form for a tired day at every step, and it never moves you on', () => {
    const tired = prescribe('core-lines', 4, 'lighter')
    expect(tired.step).toBe(4)
    expect(tired.items.find((i) => i.exercise === 'dead-bug')).toMatchObject({ version: 'easier', sets: 2, reps: 6 })
    const core = routine('core-lines')
    const ticked = (w: Workout): Workout => ({ ...w, items: w.items.map((i) => ({ ...i, done: true })) })
    const day = (date: string, workout = prescribe('core-lines', 1)) => did(date, { effort: 6 }, { workout: ticked(workout) }, core)
    expect(step([day('2027-01-05'), day('2027-01-12')], '2027-01-19', 'core-lines', [core])).toBe(2)
    expect(step([day('2027-01-05'), day('2027-01-12', prescribe('core-lines', 1, 'lighter'))], '2027-01-19', 'core-lines', [core])).toBe(1)
    const forgot = did('2027-01-12', { effort: 6 }, { workout: setItem(ticked(prescribe('core-lines', 1)), 4, { done: false }) }, core)
    expect(step([day('2027-01-05'), forgot], '2027-01-19', 'core-lines', [core])).toBe(1) // a tick is what says that you controlled it
    const easierPlank = setItem(prescribe('core-lines', 1), 2, { version: 'easier' })
    expect(step([day('2027-01-05'), day('2027-01-12', easierPlank)], '2027-01-19', 'core-lines', [core])).toBe(1)
  })
  it('trains the abdominals in every way they work, at every step, and not with stretching or plain planks', () => {
    const jobs = { curl: ['reverse-crunch', 'leg-lower', 'slow-curl', 'tuck-up'], deep: ['brace', 'dead-bug', 'hollow', 'hollow-long'], turn: ['side-plank-turn'], resist: ['shoulder-taps', 'plank-drag'] }
    for (let s = 0; s <= mostStep('core-lines'); s++) for (const size of ['usual', 'lighter'] as const) {
      const names = prescribe('core-lines', s, size).items.map((i) => i.exercise as string)
      for (const job of Object.values(jobs)) expect(names.some((n) => job.includes(n))).toBe(true)
      expect(names.filter((n) => ['plank', 'side-plank', 'cat-cow', 'hip-stretch', 'calf-stretch'].includes(n))).toEqual([])
    }
  })
  it('makes the core harder by its exercises and their form, never by more and more repetitions', () => {
    for (let s = 0; s <= mostStep('core-lines'); s++) for (const { exercise, reps, seconds } of prescribe('core-lines', s).items) {
      expect(reps ?? 0, exercise).toBeLessThanOrEqual(10)
      expect(seconds ?? 0, exercise).toBeLessThanOrEqual(25)
      if (s > 0) expect(newAt('core-lines', s)).toMatch(/harder form|instead of/)
    }
    expect(newAt('core-lines', 4)).toContain('Tuck-up instead of slow curl-up')
  })
  it('never makes a long run more than a sixth longer from one step to the next, after the first ones', () => {
    for (let s = 1; s <= mostStep('long-run'); s++) {
      const [before, now] = [mainSeconds(prescribe('long-run', s - 1).run!), mainSeconds(prescribe('long-run', s).run!)]
      expect(now).toBeGreaterThan(before)
      expect(now - before).toBeLessThanOrEqual(10 * 60)
    }
  })
  it('says how to do every exercise, with an easier and a harder form', () => {
    for (const guide of Object.values(GUIDES)) {
      expect(guide.steps.length).toBeGreaterThanOrEqual(3)
      expect([guide.easier, guide.harder, guide.watch, guide.trains].every((t) => t.length > 4)).toBe(true)
    }
  })
  it('has a lighter version that is always shorter', () => {
    for (const template of Object.keys(TEMPLATES) as TemplateKey[]) for (let s = 0; s <= mostStep(template); s++) expect(minutesOf(prescribe(template, s, 'lighter'))).toBeLessThan(minutesOf(prescribe(template, s)))
  })
  it('lets the walks go only when you already run six minutes at a time, and keeps the minutes', () => {
    expect(canDropWalks(prescribe('long-run', 1))).toBe(false)
    const long = prescribe('long-run', 5)
    expect(canDropWalks(long)).toBe(true)
    expect(minutesOf(withoutWalks(long))).toBe(minutesOf(long))
  })
})

describe('what comes next', () => {
  it('moves one small step after two sessions that went well', () => {
    expect(step([did('2027-01-05', { effort: 3 })])).toBe(0)
    expect(step([did('2027-01-05', { effort: 3 }), did('2027-01-12', { effort: 4 })])).toBe(1)
  })
  it('does nothing with a missed, skipped or planned session: no harder, and nothing to make up', () => {
    const done = [did('2027-01-05', { effort: 3 }), did('2027-01-19', { effort: 3 })]
    expect(progressOf('easy-run', [...done, skip(on('2027-01-12')), on('2027-01-22')], [easy], '2027-01-26')).toEqual(progressOf('easy-run', done, [easy], '2027-01-26'))
  })
  it('stays the same without an effort, after a part, or when it was hard', () => {
    const good = did('2027-01-05', { effort: 3 })
    for (const second of [did('2027-01-12'), did('2027-01-12', { effort: 3 }, { partial: true }), did('2027-01-12', { effort: 7 }), did('2027-01-12', { effort: 3, pain: 'mild' }), complete(on('2027-01-12'), NOW)]) expect(step([good, second])).toBe(0)
  })
  it('goes a step back after pain that made you stop, or exhaustion', () => {
    const at2 = (log: ActivityLog) => did('2027-01-12', log, { workout: prescribe('easy-run', 2) })
    expect(step([at2({ effort: 3, pain: 'strong' })])).toBe(1)
    expect(step([at2({ effort: 9 })])).toBe(1)
  })
  it('goes on from the version you chose yourself', () => {
    const chosen = (date: string) => did(date, { effort: 3 }, { workout: prescribe('easy-run', 3) })
    expect(step([chosen('2027-01-05')], '2027-01-12')).toBe(3)
    expect(step([chosen('2027-01-05'), chosen('2027-01-12')])).toBe(4)
  })
  it('is a step easier after more than two weeks away, and more after a month', () => {
    const last = did('2027-01-05', { effort: 3 }, { workout: prescribe('easy-run', 4) })
    expect(step([last], '2027-01-19')).toBe(4)
    expect(step([last], '2027-01-21')).toBe(3)
    expect(step([last], '2027-02-08')).toBe(2)
  })
  it('never goes past the longest one', () => {
    const top = mostStep('easy-run')
    expect(step([did('2027-01-05', { effort: 3 }, { workout: prescribe('easy-run', top) }), did('2027-01-12', { effort: 3 }, { workout: prescribe('easy-run', top) })])).toBe(top)
  })
  it('shows an old session as it was then, whatever came later', () => {
    const [first, second] = [did('2027-01-05', { effort: 3 }), did('2027-01-12', { effort: 3 })]
    expect(prescriptionFor(first, [first, second], [easy])!.workout.step).toBe(0)
  })
})

describe('the rest of your week', () => {
  const ski = routine('easy-run', { title: 'Skiing', exercise: 'skiing', workout: null })
  it('is lighter after skiing that really happened, and only mentions skiing that is still planned', () => {
    const skied = did('2027-02-07', {}, {}, ski, 150)
    expect(prescriptionFor(on('2027-02-09'), [skied], [easy, ski])!.workout.size).toBe('lighter')
    const planned = on('2027-02-07', ski)
    const answer = prescriptionFor(on('2027-02-09'), [planned], [easy, ski])!
    expect(answer.workout.size).toBe('usual')
    expect(answer.cautions[0]).toMatchObject({ makesLighter: false })
  })
  it('mentions a long dance session of the same day without changing the run', () => {
    const dance = { ...on('2027-01-09'), id: 'dance', title: 'Dance rehearsal', plannedStart: '17:00', plannedMinutes: 120, routineId: null }
    expect(cautionsFor('2027-01-09', [], [easy], [dance])).toEqual([{ makesLighter: false, text: 'Dance rehearsal at 17:00 is on the same day. Keep something for it.' }])
  })
  it('does not offer more after pain', () => {
    expect(prescriptionFor(on('2027-01-12'), [did('2027-01-05', { effort: 3, pain: 'mild' })], [easy])!.canDoMore).toBe(false)
    expect(prescriptionFor(on('2027-01-12'), [did('2027-01-05', { effort: 3 })], [easy])!.canDoMore).toBe(true)
  })
  it('gives you every choice by hand', () => {
    const before = did('2027-01-05', { effort: 3 }, { workout: prescribe('easy-run', 2) })
    const next = on('2027-01-12')
    const p = prescriptionFor(next, [before], [easy])!
    expect(adapt('more', next, p, [before], [easy]).step).toBe(3)
    expect(adapt('less', next, p, [before], [easy])).toMatchObject({ step: 2, size: 'lighter' })
    expect(adapt('repeat', next, p, [before], [easy])).toEqual(before.workout)
  })
  it('leaves a lesson to its teacher', () => {
    const jazz = { ...on('2027-01-12', routine('easy-run', { workout: null })), tracking: 'class' as const }
    expect(isLedByTeacher(jazz, [])).toBe(true)
    expect(prescriptionFor(jazz, [], [])).toBeNull()
  })
})

describe('target paces', () => {
  const paced = routine('easy-run', { workout: { template: 'easy-run', pacesFrom: '2027-02-01' } })
  const race = (date: string, km: number, seconds: number): Activity => ({ ...did(date, { distance: km, race: seconds }), title: 'City 10K', routineId: null, exercise: 'running' })
  const calm = (date: string, mainDistance: number, mainMinutes = 20, more: ActivityLog = {}) => did(date, { effort: 3, mainDistance, mainMinutes, ...more }, { workout: withoutWalks(prescribe('easy-run', 6)) }, paced)

  it('has none in January, whatever is known', () => {
    expect(prescriptionFor(on('2027-01-26', paced), [race('2026-12-01', 10, 3600)], [paced])!.workout.run!.pace).toBeNull()
  })
  it('says what is missing instead of inventing one', () => {
    const answer = prescriptionFor(on('2027-02-02', paced), [], [paced])!
    expect(answer.workout.run!.pace).toBeNull()
    expect(answer.missingPace).toContain('3 more runs')
  })
  it('reads a race with the formulas of Daniels and Gilbert: 50 minutes for 10 km is about 40', () => {
    expect(fitnessOf({ km: 10, seconds: 3000 })).toBeCloseTo(40, 0)
  })
  it('keeps easy, long and faster running apart, and all easy running far from the race pace', () => {
    const list = [race('2027-01-10', 10, 3600)]
    const [easyPace, long, faster] = (['easy', 'long', 'faster'] as const).map((kind) => paceFor(kind, false, '2027-02-02', list, [paced]).range!)
    expect(easyPace!.from).toBeGreaterThan(360 + 45)
    expect(long!.from).toBeGreaterThan(easyPace!.from)
    expect(faster!.to).toBeLessThan(easyPace!.from)
    expect(easyPace!.why).toContain('10 km in 1:00:00')
  })
  it('uses the middle of your comfortable runs, and leaves out hard or painful ones', () => {
    const list = [calm('2027-01-12', 2.5), calm('2027-01-19', 2.5), calm('2027-01-26', 2.6), calm('2027-01-28', 4, 20, { effort: 8 }), calm('2027-01-29', 1, 20, { pain: 'mild' })]
    const { range } = paceFor('easy', false, '2027-02-02', list, [paced])
    expect(range).toMatchObject({ from: 465, to: 505, about: 'running' }) // 8:00 per km in the middle
    expect(range!.why).toContain('8:00')
  })
  it('lets your training decide when a race promises more', () => {
    const list = [race('2027-01-10', 10, 2700), calm('2027-01-12', 2.5), calm('2027-01-19', 2.5), calm('2027-01-26', 2.5)]
    expect(paceFor('easy', false, '2027-02-02', list, [paced]).range!.from).toBe(465)
  })
  it('does not trust a race from more than six months ago on its own, and says so', () => {
    const answer = paceFor('easy', false, '2027-02-02', [race('2026-05-10', 10, 3000)], [paced])
    expect(answer.range).toBeNull()
    expect(answer.missing).toContain('10 May 2026')
  })
  it('never compares an average that includes walks with one that does not', () => {
    const list = ['2027-01-12', '2027-01-19', '2027-01-26'].map((d) => calm(d, 2.5))
    expect(paceFor('easy', true, '2027-02-02', list, [paced]).range).toBeNull()
  })
  it('knows the walks of a run that was marked done without opening it', () => {
    const log = { distance: 3, mainDistance: 2, mainMinutes: 17.5, effort: 3 }
    const list = ['2027-01-12', '2027-01-19', '2027-01-26'].map((d) => did(d, log, {}, paced))
    const known = withWorkouts([...list, skip(on('2027-01-20', paced))], [paced])
    expect(known.map((a) => a.workout?.step ?? null)).toEqual([0, 0, 1, null])
    expect(paceFor('easy', true, '2027-02-02', known, [paced]).range).toMatchObject({ about: 'main', from: 510 })
    expect(paceFor('easy', false, '2027-02-02', known, [paced]).range).toBeNull()
    expect(progressOf('easy-run', known, [paced], '2027-02-02')).toMatchObject({ step: 1, good: 1 }) // the same as without it
    expect(progressOf('easy-run', list, [paced], '2027-02-02')).toMatchObject({ step: 1, good: 1 })
  })
  it('works again with new results, and a missed run changes nothing', () => {
    const january = [calm('2027-01-12', 2.5), calm('2027-01-19', 2.5), calm('2027-01-26', 2.5)]
    const later = [...january, ...['2027-02-02', '2027-02-09', '2027-02-16'].map((d) => calm(d, 2.8))]
    const at = (list: Activity[]) => paceFor('easy', false, '2027-02-20', list, [paced]).range!.from
    expect(at(later)).toBeLessThan(at(january))
    expect(at([...later, skip(on('2027-02-18', paced))])).toBe(at(later))
  })
  it('expects a distance only when the pace is known', () => {
    expect(expectedKm(prescribe('easy-run', 6))).toBeNull()
    expect(expectedKm(prescribe('easy-run', 6, 'usual', { from: 400, to: 480, about: 'running', why: '' }))).toEqual({ km: [2.5, 3], of: 'while you run' })
  })
  it('reads times and keeps races in order', () => {
    expect([readTime('52:30'), readTime('1:58:20'), readTime('52'), readTime('5:75')]).toEqual([3150, 7100, null, null])
    expect(formatPace(465)).toBe('7:45')
    expect(racesOf([race('2026-05-10', 10, 3000), race('2027-01-10', 5, 1500)], []).map((r) => r.km)).toEqual([5, 10])
  })
})

describe('one record for the plan and what happened', () => {
  it('keeps the workout inside its activity, and a backup brings it back', () => {
    const ticked = { ...on('2027-01-05'), exercise: 'strength' as const, workout: setItem(prescribe('core-lines', 1), 0, { done: true }) }
    const data = { ...demoData('2027-01-05', '2027-01-05T09:00:00Z'), activities: [{ ...ticked, routineId: easy.id }], routines: [{ ...easy, annualGoalIds: [] }] }
    const back = fromBackup(toBackup(data, NOW))
    expect(back.activities[0]!.workout).toEqual(ticked.workout)
    expect(back.routines[0]!.workout).toEqual(easy.workout)
    const broken = { ...data, activities: [{ ...data.activities[0]!, workout: { ...ticked.workout, step: 99 } }] }
    expect(() => fromBackup(toBackup(broken, NOW))).toThrow('activities')
  })
  it('gives a moved session the same plan with nothing ticked', () => {
    const [, copy] = reschedule({ ...on('2027-01-05'), workout: setItem(prescribe('core-lines', 0), 0, { done: true }) }, '2027-01-07', null)
    expect(copy.workout!.items.every((i) => !i.done)).toBe(true)
  })
  it('does not lose a session you changed when its routine changes', () => {
    const [day] = suggestActivities([{ ...easy, weekdays: [2] }], {}, [], '2027-01-05', '2027-01-05')
    expect(untouched(easy, [day!], '2027-01-01')).toHaveLength(1)
    expect(untouched(easy, [{ ...day!, workout: prescribe('easy-run', 0) }], '2027-01-01')).toHaveLength(0)
  })
  it('accepts every template at every step', () => {
    for (const template of Object.keys(TEMPLATES) as TemplateKey[]) for (let s = 0; s <= mostStep(template); s++) expect(isWorkout(JSON.parse(JSON.stringify(prescribe(template, s))))).toBe(true)
  })
  it('compares paces only with enough runs of the same kind', () => {
    const runs = [70, 63, 20, 6].map((ago, i) => did(addDays('2027-06-30', -ago), { effort: 3, distance: 3 + i * 0.2 }))
    expect(trendOf(runs, [easy], '2027-06-30', 2027)).toMatchObject({ longest: { km: 3.6 }, easy: { before: 581, now: 515 } })
    expect(trendOf(runs.slice(1), [easy], '2027-06-30', 2027).easy).toBeNull()
  })
})
