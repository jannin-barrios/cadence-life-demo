import { expect, it } from 'vitest'
import { createLocalRepository } from '../../src/data/localRepository'
import { undoActivities, undoCheck, undoDue, undoEaten, undoMilestone, undoPaid } from '../../src/data/takeBack'
import { complete, planActivity, recordFacts, skip } from '../../src/domain/activity'
import { createAnnualGoal } from '../../src/domain/annualGoal'
import type { AllData } from '../../src/domain/backup'
import { checkDay } from '../../src/domain/dayCheck'
import { eatPlanned, planMeal } from '../../src/domain/food/meals'
import { createMilestone, reach } from '../../src/domain/milestone'
import { createTransaction } from '../../src/domain/money'
import { createScheduled, link, pay, postpone, skipDue, type Due, type ScheduledPayment } from '../../src/domain/scheduled'
import { NO_FOOD } from '../../src/domain/food/data'

const TODAY = '2027-01-27'
const NOW = '2027-01-27T19:30:00Z'
function open(data: Partial<AllData>) {
  const items = new Map<string, string>()
  return createLocalRepository({ getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), removeItem: (k: string) => void items.delete(k) } as unknown as Storage, 'test', () => ({
    activities: [], routines: [], goals: [], annualGoals: [], transactions: [], scheduledPayments: [], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null, modes: {}, daySettings: null, ...NO_FOOD, ...data,
  }))
}
const climb = planActivity({ title: 'Climb', category: 'movement', note: '', plannedDate: TODAY, plannedStart: null, plannedMinutes: 30, goalId: null })
const studio = createScheduled({ name: 'Studio', amount: null, currency: 'EUR', category: 'learning', paidFrom: '', frequency: 'monthly', firstDue: TODAY, endsOn: null, remindDays: 3 })
const due: Due = { payment: studio, date: TODAY, status: 'due' }
const spent = { kind: 'expense', amount: 4500, currency: 'EUR', category: 'learning', description: 'Studio', date: TODAY } as const

it('opens an activity again, and only if it is still what you answered', async () => {
  const repository = open({ activities: [climb] })
  const done = complete((await repository.listActivities(TODAY, TODAY))[0]!, NOW)
  await repository.save({ activities: [done] })
  await undoActivities(repository, [done])()
  expect(await repository.listActivities(TODAY, TODAY)).toMatchObject([{ id: climb.id, status: 'open', completedAt: null }])
  await repository.save({ activities: [skip((await repository.listActivities(TODAY, TODAY))[0]!)] })
  await undoActivities(repository, [done])() // an old Undo does not touch the newer answer
  expect(await repository.listActivities(TODAY, TODAY)).toMatchObject([{ status: 'skipped' }])
})

it('never erases what you wrote down after the answer', async () => {
  const repository = open({ activities: [climb] })
  const done = complete((await repository.listActivities(TODAY, TODAY))[0]!, NOW)
  await repository.save({ activities: [done] })
  const [stored] = await repository.listActivities(TODAY, TODAY)
  await repository.save({ activities: [recordFacts(stored!, { minutes: 40, partial: false, completedOn: TODAY, log: { effort: 5 } }, NOW)] })
  await expect(undoActivities(repository, [done])()).rejects.toThrow('since then')
  expect(await repository.listActivities(TODAY, TODAY)).toMatchObject([{ status: 'completed', actualMinutes: 40, log: { effort: 5 } }])
})

it('opens a milestone again and keeps the rest of the goal', async () => {
  const goal = { ...createAnnualGoal({ title: 'Trip', category: 'personal', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null, milestones: [createMilestone({ title: 'Book it' }), createMilestone({ title: 'Pack' })] }) }
  const repository = open({ annualGoals: [goal] })
  const [read] = await repository.listAnnualGoals()
  await repository.save({ annualGoals: [{ ...read!, milestones: read!.milestones.map((m) => (m.title === 'Book it' ? reach(m, TODAY, '', NOW, TODAY) : m)) }] })
  await undoMilestone(repository, goal.id, goal.milestones[0]!.id, () => NOW)()
  const [stored] = await repository.listAnnualGoals()
  expect(stored!.milestones.map((m) => [m.title, m.doneOn])).toEqual([['Book it', null], ['Pack', null]])
})

it('removes what a tap wrote about a day, and nothing else', async () => {
  const [check, expense] = [checkDay(TODAY, 'spending', NOW, TODAY), createTransaction(spent, NOW)]
  const repository = open({ dayChecks: [check, checkDay(TODAY, 'lunch', NOW, TODAY)], transactions: [expense] })
  await undoCheck(repository, check)()
  expect((await repository.listDayChecks(TODAY, TODAY)).map((c) => c.what)).toEqual(['lunch'])
  expect(await repository.listTransactions(TODAY, TODAY)).toHaveLength(1)
})

it('leaves the meal planned when it was not eaten after all', async () => {
  const pasta = planMeal({ date: TODAY, slot: 'lunch', name: 'Pasta', parts: [] })
  const entry = eatPlanned(pasta, new Map(), new Map(), NOW)
  const repository = open({ plannedMeals: [pasta], foodLog: [entry] })
  await undoEaten(repository, entry)()
  const food = await repository.food.load()
  expect([food.plannedMeals.length, food.foodLog.length]).toEqual([1, 0])
})

it('removes the transaction that a confirmation wrote, and the amount it taught', async () => {
  const paid = pay(due, spent, NOW)
  const repository = open({ scheduledPayments: [studio] })
  const learned = { ...(await repository.listScheduledPayments())[0]!, amount: 4500 }
  await repository.save({ transactions: [paid], scheduledPayments: [learned] })
  await undoPaid(repository, paid, null, learned)()
  await undoPaid(repository, paid, null, learned)() // twice changes nothing more
  expect(await repository.listTransactions(TODAY, TODAY)).toEqual([])
  expect((await repository.listScheduledPayments())[0]!.amount).toBeNull()
})

it('keeps a transaction that was already there, as it was', async () => {
  const known = createTransaction(spent, NOW)
  const repository = open({ scheduledPayments: [studio], transactions: [known] })
  const linked = link((await repository.listTransactions(TODAY, TODAY))[0]!, due)
  await repository.save({ transactions: [linked] })
  await undoPaid(repository, linked, known, null)()
  expect(await repository.listTransactions(TODAY, TODAY)).toMatchObject([{ id: known.id, amount: 4500, scheduledId: null, scheduledFor: null, forMonth: known.forMonth }])
})

it('brings a due date back to its day after you moved it or skipped it', async () => {
  const repository = open({ scheduledPayments: [studio] })
  for (const change of [(p: ScheduledPayment) => postpone({ ...due, payment: p }, '2027-02-02', TODAY), (p: ScheduledPayment) => skipDue(p, TODAY)]) {
    await repository.save({ scheduledPayments: [change((await repository.listScheduledPayments())[0]!)] })
    await undoDue(repository, due)()
    expect((await repository.listScheduledPayments())[0]).toMatchObject({ postponed: {}, skippedDates: [] })
  }
})
