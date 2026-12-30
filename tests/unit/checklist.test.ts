import { describe, expect, it } from 'vitest'
import { complete, planActivity, reopen, skip, type Activity } from '../../src/domain/activity'
import { checklistOf, isForLater, isPending, leftOver, type Item, type Sources } from '../../src/domain/checklist'
import { checkDay } from '../../src/domain/dayCheck'
import { createAnnualGoal } from '../../src/domain/annualGoal'
import { deadlinesOf, missDeadline, reachDeadline } from '../../src/domain/deadline'
import { logFood, planMeal } from '../../src/domain/food/meals'
import { createMilestone } from '../../src/domain/milestone'
import { createTransaction } from '../../src/domain/money'
import { createBook } from '../../src/domain/reading'
import { readingDates } from '../../src/domain/readingPlan'
import { createScheduled, link, pay, postpone, unpaid } from '../../src/domain/scheduled'

const TODAY = '2027-01-27' // a Wednesday
const NOW = '2027-01-27T19:30:00Z' // 20:30 in Paris
const nothing: Sources = { day: TODAY, today: TODAY, now: '20:30', activities: [], tasks: [], dues: [], paid: [], transactions: [], plannedMeals: [], foodLog: [], checks: [], water: null, deadlines: [], courses: [], readings: [] }
const list = (more: Partial<Sources>) => checklistOf({ ...nothing, ...more })
const pending = (items: Item[]) => items.filter(isPending).map((it) => it.id)
const one = (items: Item[], id: string) => items.find((it) => it.id === id || it.id.endsWith(` ${id}`))!
const plan = (title: string, start: string | null, minutes: number | null, more: Partial<Activity> = {}) =>
  ({ ...planActivity({ title, category: 'movement', note: '', plannedDate: TODAY, plannedStart: start, plannedMinutes: minutes, goalId: null }), ...more })
const spend = (amount: number, date = TODAY) => createTransaction({ kind: 'expense', amount, currency: 'EUR', category: 'fun', description: 'Museum', date }, NOW)
const NO_FOOD_OR_SPENDING = (['breakfast', 'lunch', 'dinner', 'spending'] as const).map((what) => checkDay(TODAY, what, NOW, TODAY))

describe('food', () => {
  const pasta = planMeal({ date: TODAY, slot: 'lunch', name: 'Pasta', parts: [] })
  const eaten = (slot: 'breakfast' | 'lunch' | 'snack', mealId: string | null = null) => logFood({ date: TODAY, slot, mealId, name: 'Toast', note: '', kcal: null, protein: null, photoId: null }, NOW)

  it('asks for the three meals and never for a snack', () => {
    expect(pending(list({}))).toEqual([`${TODAY} breakfast`, `${TODAY} lunch`, `${TODAY} dinner`, `${TODAY} spending`])
  })
  it('is settled by what you ate, and not by what was planned', () => {
    const items = list({ plannedMeals: [pasta], foodLog: [eaten('breakfast'), eaten('snack')] })
    expect(one(items, 'breakfast').isSettled).toBe(true)
    expect(one(items, 'lunch')).toMatchObject({ isSettled: false, planned: [pasta], eaten: [] })
    expect(one(list({ plannedMeals: [pasta], foodLog: [eaten('lunch', pasta.id)] }), 'lunch')).toMatchObject({ isSettled: true, planned: [] })
  })
  it('is settled by saying that you did not eat it, and nothing is written in the food log', () => {
    const items = list({ checks: [checkDay(TODAY, 'lunch', NOW, TODAY)] })
    expect(one(items, 'lunch')).toMatchObject({ isSettled: true, eaten: [] })
    expect(one(items, 'dinner').isSettled).toBe(false)
  })
  it('waits for its hour today, and a day that is over asks for everything', () => {
    const early = list({ now: '09:00' })
    expect(pending(early)).toEqual([`${TODAY} breakfast`])
    expect(early.filter(isForLater)).toHaveLength(3)
    expect(leftOver(checklistOf({ ...nothing, day: '2027-01-26', now: '09:00' }))).toBe(4)
  })
})

describe('spending', () => {
  it('is settled only when you say so, with expenses or without any', () => {
    expect(one(list({ transactions: [spend(1200)] }), 'spending')).toMatchObject({ isSettled: false, expenses: [{ amount: 1200 }] })
    expect(one(list({}), 'spending')).toMatchObject({ isSettled: false, expenses: [] })
    const check = checkDay(TODAY, 'spending', NOW, TODAY)
    expect(check).not.toHaveProperty('amount')
    expect(one(list({ checks: [check] }), 'spending')).toMatchObject({ isSettled: true, expenses: [] })
    // An expense that you remember later is simply one more. The day stays reviewed.
    expect(one(list({ checks: [check], transactions: [spend(300)] }), 'spending')).toMatchObject({ isSettled: true, expenses: [{ amount: 300 }] })
  })
  it('belongs to its own day, and no day can be reviewed before it comes', () => {
    expect(one(list({ checks: [checkDay('2027-01-26', 'spending', NOW, TODAY)] }), 'spending').isSettled).toBe(false)
    expect(() => checkDay('2027-01-28', 'spending', NOW, TODAY)).toThrow('not come yet')
  })
})

describe('money', () => {
  const rent = createScheduled({ name: 'Studio', amount: 45000, currency: 'EUR', category: 'housing', paidFrom: '', frequency: 'monthly', firstDue: '2027-01-25', endsOn: null, remindDays: 3 })
  const salary = createScheduled({ name: 'Salary', kind: 'income', amount: 130000, currency: 'EUR', category: 'salary', paidFrom: '', frequency: 'monthly', firstDue: TODAY, endsOn: null, remindDays: null })
  const open = (paid: Parameters<typeof unpaid>[1] = [], payments = [rent, salary]) => unpaid(payments, paid, TODAY, '2027-03-31')

  it('keeps asking for what is late or due, and never takes the day for a proof', () => {
    expect(list({ dues: open() }).filter((it) => it.group === 'money').map((it) => [it.id.split(' ').at(-1), it.isSettled])).toEqual([['2027-01-25', false], [TODAY, false]])
  })
  it('is settled by the real transaction, with the amount that really came', () => {
    const [, due] = open()
    const came = pay(due!, { kind: 'income', amount: 128500, currency: 'EUR', category: 'salary', description: 'Salary', date: TODAY }, NOW)
    const items = list({ dues: open([came]), paid: [came] })
    expect(items.filter((it) => it.group === 'money')).toMatchObject([{ kind: 'due', due: { payment: { name: 'Studio' } } }, { kind: 'paid', isSettled: true, transaction: { amount: 128500 } }])
  })
  it('uses an expense that was already there, so there is still one', () => {
    const [due] = open()
    const known = { ...spend(45000), category: 'housing' }
    const linked = link(known, due!)
    expect(linked.id).toBe(known.id)
    expect(list({ dues: open([linked]), paid: [linked], transactions: [linked] }).filter((it) => it.kind === 'due').map((it) => it.kind === 'due' && it.due.payment.name)).toEqual(['Salary'])
  })
  it('leaves today when it waits for another day, and comes back on it', () => {
    const waiting = postpone(open()[0]!, '2027-01-30', TODAY)
    const on = (day: string) => checklistOf({ ...nothing, day, today: day, dues: unpaid([waiting], [], day, '2027-03-31') }).filter((it) => it.kind === 'due').length
    expect([on(TODAY), on('2027-01-30')]).toEqual([0, 1])
  })
})

describe('activities', () => {
  it('asks for what was planned until you say how it went, and gives it back after an undo', () => {
    const run = plan('Easy run', '07:00', 30)
    expect(pending(list({ activities: [run], checks: NO_FOOD_OR_SPENDING }))).toEqual([run.id])
    const done = complete(run, NOW)
    expect(one(list({ activities: [done] }), run.id).isSettled).toBe(true)
    expect(one(list({ activities: [skip(run)] }), run.id).isSettled).toBe(true)
    const again = list({ activities: [reopen(done)] })
    expect(again.filter((it) => it.id === run.id)).toHaveLength(1)
    expect(one(again, run.id).isSettled).toBe(false)
  })
  it('leaves out classes, suggested times and what moved to another day, and counts nothing optional', () => {
    const optional = plan('Stretching', '18:00', 15, { optional: true })
    const items = list({
      checks: NO_FOOD_OR_SPENDING,
      activities: [plan('Art history', '09:00', 90, { commitment: 'class' }), plan('Swim', '10:00', 30, { plannedLatest: '12:00' }), plan('Climb', '11:00', 30, { status: 'rescheduled' }), optional],
    })
    expect(items.filter((it) => it.group === 'day').map((it) => it.id)).toEqual([optional.id])
    expect(pending(items)).toEqual([])
  })
  it('keeps what comes later apart, and a reminder without an hour with the dates', () => {
    const climb = plan('Climb', '21:00', 45)
    const review = plan('Look back at the money of the month', null, null)
    const items = list({ activities: [climb, review], checks: NO_FOOD_OR_SPENDING })
    expect(items.filter(isForLater).map((it) => it.id)).toEqual([climb.id])
    // What is going on now is not over yet.
    expect(one(list({ activities: [climb], now: '21:30' }), climb.id).isLater).toBe(true)
    expect(one(list({ activities: [climb], now: '21:45' }), climb.id).isLater).toBe(false)
    expect(one(items, review.id).group).toBe('dates')
  })
  it('shows a task of the week once, on any of its days, and only while the week lasts', () => {
    const task = plan('Show one drawing to someone', null, null, { byWeek: true, plannedDate: '2027-01-25' })
    for (const day of ['2027-01-25', TODAY, '2027-01-31']) expect(checklistOf({ ...nothing, day, today: day, tasks: [task] }).filter((it) => it.id === task.id)).toMatchObject([{ group: 'week', isSettled: false }])
    expect(checklistOf({ ...nothing, day: '2027-02-01', today: '2027-02-01', tasks: [task] }).some((it) => it.id === task.id)).toBe(false)
    expect(checklistOf({ ...nothing, day: '2027-01-25', tasks: [task] }).some((it) => it.id === task.id)).toBe(false) // an earlier day does not ask again
    expect(one(list({ tasks: [complete(task, NOW)] }), task.id).isSettled).toBe(true)
  })
})

describe('dates', () => {
  const goal = createAnnualGoal({
    title: 'Speak Italian', category: 'learning', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null,
    milestones: [createMilestone({ title: 'Preparation reviewed', targetOn: TODAY }), createMilestone({ title: 'Exam', targetOn: '2027-06-01' })],
  })
  const m = goal.milestones[0]!
  it('is there on its day, and the milestone itself settles it', () => {
    const [deadline] = deadlinesOf([goal], TODAY)
    expect(pending(list({ deadlines: deadlinesOf([goal], TODAY), checks: NO_FOOD_OR_SPENDING }))).toEqual([m.id])
    const reached = reachDeadline(deadline!, TODAY, NOW, TODAY)
    expect(reached.milestones[0]).toMatchObject({ doneOn: TODAY, targetOn: TODAY })
    expect(one(list({ deadlines: deadlinesOf([reached], TODAY) }), m.id).isSettled).toBe(true)
    // "Not done" settles the question and reaches nothing.
    const missed = missDeadline(deadline!, NOW)
    expect(missed.milestones[0]!.doneOn).toBeNull()
    expect(one(list({ deadlines: deadlinesOf([missed], TODAY) }), m.id).isSettled).toBe(true)
  })
  it('does not follow you to the next day', () => {
    const later = '2027-01-28'
    expect(checklistOf({ ...nothing, day: later, today: later, deadlines: deadlinesOf([goal], later) }).some((it) => it.id === m.id)).toBe(false)
  })
  it('skipping the session behind it does not reach it', () => {
    const items = list({ deadlines: deadlinesOf([goal], TODAY), activities: [skip(plan('Italian practice', '19:00', 30, { annualGoalIds: [goal.id] }))] })
    expect(one(items, m.id).isSettled).toBe(false)
  })
  it('never asks you to finish a book, and never finishes one', () => {
    const book = createBook({ title: 'Two cups', author: '', language: 'en', genre: '', unit: 'pages', total: 200, startAt: 0, status: 'reading', startedOn: null, halfOn: null, targetOn: TODAY, finishedOn: null, rating: null, level: null, review: '', note: '', photoId: null }, [])
    const readings = readingDates({ books: [book], sessions: [] }, [{ book, half: null, finish: TODAY, by: 'plan' }])
    const items = list({ readings, checks: NO_FOOD_OR_SPENDING })
    expect(items.filter((it) => it.kind === 'book')).toMatchObject([{ isOptional: true, isSettled: false }])
    expect([pending(items), book.status]).toEqual([[], 'reading'])
  })
})

it('puts money first and what any day can do last, and asks nothing of a day that has not come', () => {
  const due = unpaid([createScheduled({ name: 'Phone', amount: 1299, currency: 'EUR', category: 'phone', paidFrom: '', frequency: 'monthly', firstDue: TODAY, endsOn: null, remindDays: null })], [], TODAY, TODAY)
  const items = list({ dues: due, activities: [plan('Run', '07:00', 30), plan('Call the bank', null, null)], tasks: [plan('Draw', null, null, { byWeek: true, plannedDate: '2027-01-25' })] })
  expect([...new Set(items.map((it) => it.group))]).toEqual(['money', 'day', 'food', 'dates', 'week'])
  expect(checklistOf({ ...nothing, day: '2027-01-28' })).toEqual([])
})
