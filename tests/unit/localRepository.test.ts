import { expect, it } from 'vitest'
import { createLocalRepository } from '../../src/data/localRepository'
import { ConflictError } from '../../src/data/Repository'
import { editActivity, planActivity, reschedule, type Activity, type ActivityInput } from '../../src/domain/activity'
import { NO_FOOD } from '../../src/domain/food/data'
import { createGoal } from '../../src/domain/goal'
import { createTransaction } from '../../src/domain/money'
import { createRoutine, suggestActivities } from '../../src/domain/routine'
import { createScheduled, pay } from '../../src/domain/scheduled'
import { routineInput } from './samples'

const input: ActivityInput = {
  title: 'Easy run', category: 'movement', note: '', plannedDate: '2027-01-05', plannedStart: null, plannedMinutes: 30, goalId: null,
}
function memoryStore() {
  const values = new Map<string, string>()
  return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v) }
}
const open = (store = memoryStore(), activities: Activity[] = []) =>
  createLocalRepository(store, 'test', () => ({ activities, routines: [], goals: [], annualGoals: [], transactions: [], scheduledPayments: [], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null, modes: {}, daySettings: null, ...NO_FOOD }))

it('still has everything after the page is reopened', async () => {
  const store = memoryStore()
  const activity = planActivity(input)
  await open(store).save({ activities: [activity] })
  const school = { mode: 'school', countsAs: null, relaxed: true } as const
  await open(store).save({ marks: { set: { '2027-01-04': school, '2027-01-05': school, '2027-01-06': school }, clear: {} } })
  expect(await open(store).listActivities('2027-01-05', '2027-01-05')).toMatchObject([activity])
  expect(await open(store).listMarks('2027-01-05', '2027-12-31')).toMatchObject({ '2027-01-05': school, '2027-01-06': school })
})
it('updates the original and adds the copy when rescheduling', async () => {
  const repository = open()
  const activity = planActivity(input)
  await repository.save({ activities: [activity] })
  await repository.save({ activities: reschedule((await repository.listActivities('2027-01-05', '2027-01-05'))[0]!, '2027-01-08', null) })
  const week = await repository.listActivities('2027-01-04', '2027-01-10')
  expect(week.map((a) => [a.plannedDate, a.status])).toEqual([['2027-01-05', 'rescheduled'], ['2027-01-08', 'open']])
})
it('still finds a routine activity on the day it was meant for, after you edit its date', async () => {
  const repository = open()
  const routine = createRoutine({ ...routineInput, weekdays: [2], start: null, minutes: 30, startsOn: '2027-01-01', endsOn: null, modes: ['work'], everyWeeks: 1, annualGoalIds: [] })
  const [suggested] = suggestActivities([routine], {}, [], '2027-01-05', '2027-01-05')
  await repository.save({ activities: [editActivity(suggested!, { ...input, plannedDate: '2027-02-20' })] })
  expect(await repository.listActivities('2027-01-05', '2027-01-05')).toHaveLength(1)
})
it('uses the seed once, so deleting everything stays deleted', async () => {
  const store = memoryStore()
  const activity = planActivity(input)
  await open(store, [activity]).save({ remove: { activities: [activity] } })
  expect(await open(store, [activity]).listActivities('2027-01-01', '2027-12-31')).toEqual([])
})
it('keeps the links between seeded records', async () => {
  const seed = () => {
    const goal = createGoal({ title: 'Italian', category: 'learning', weeklyMinutes: 60, sessionMinutes: null, startsOn: '2027-01-01', endsOn: null, modes: ['work'] })
    return { activities: [planActivity({ ...input, goalId: goal.id })], routines: [], goals: [goal], annualGoals: [], transactions: [], scheduledPayments: [], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null, modes: {}, daySettings: null, ...NO_FOOD }
  }
  const repository = createLocalRepository(memoryStore(), 'test', seed)
  const { activities, goals } = await repository.readAll()
  expect(activities[0]!.goalId).toBe(goals[0]!.id)
})
it('opens activities that were saved by an older version', async () => {
  const { routineId: _, routineDate: __, goalId: ___, ...old } = planActivity(input)
  const store = memoryStore()
  store.setItem('test:activities:v1', JSON.stringify([old]))
  expect((await open(store).readAll()).activities[0]).toMatchObject({ routineId: null, routineDate: null, goalId: null })
})
it('pays a due date once, and keeps the expense when the scheduled payment is removed', async () => {
  const repository = open()
  const payment = createScheduled({ name: 'Studio', amount: 4500, currency: 'EUR', category: 'learning', paidFrom: '', frequency: 'monthly', firstDue: '2027-01-05', endsOn: null, remindDays: null })
  const expense = () => pay({ payment, date: '2027-01-05' }, { kind: 'expense', amount: 4500, currency: 'EUR', category: 'learning', description: 'Studio', date: '2027-01-05' }, '2027-01-05T10:00:00Z')
  await repository.save({ scheduledPayments: [payment] })
  await repository.save({ transactions: [expense()] })
  await expect(repository.save({ transactions: [expense()] })).rejects.toThrow('already marked as paid')
  expect(await repository.listPaid()).toHaveLength(1)
  await repository.save({ remove: { scheduledPayments: [payment] } })
  expect(await repository.listPaid()).toEqual([])
  expect(await repository.listTransactions('2027-01-01', '2027-01-31')).toHaveLength(1)
})
it('opens money and routines that were saved by an older version', async () => {
  const store = memoryStore()
  const { scheduledId: _, scheduledFor: __, ...money } = createTransaction({ kind: 'expense', amount: 100, currency: 'EUR', category: 'fun', description: '', date: '2027-01-05' }, '2027-01-05T10:00:00Z')
  store.setItem('test:transactions:v1', JSON.stringify([money]))
  store.setItem('test:routines:v1', JSON.stringify([{ id: 'r', weekdays: [1] }]))
  const all = await open(store).readAll()
  expect(all.transactions[0]).toMatchObject({ scheduledId: null, scheduledFor: null })
  expect(all.routines[0]).toMatchObject({ everyWeeks: 1, annualGoalIds: [] })
})
it('keeps the ids of a seed together, whichever screen is opened first', async () => {
  const store = memoryStore()
  const seed = () => {
    const trip = { id: crypto.randomUUID(), date: '2027-01-05', store: '' }
    const paid = createTransaction({ kind: 'expense', amount: 100, currency: 'EUR', category: 'groceries', description: '', date: '2027-01-05', tripId: trip.id }, '2027-01-05T10:00:00Z')
    return { activities: [], routines: [], goals: [], annualGoals: [], transactions: [paid], scheduledPayments: [], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null, modes: {}, daySettings: null, ...NO_FOOD, shoppingTrips: [trip] }
  }
  await createLocalRepository(store, 'test', seed).listTransactions('2027-01-01', '2027-01-31') // Home, before Food was ever opened
  const all = await createLocalRepository(store, 'test', seed).readAll()
  expect(all.transactions[0]!.tripId).toBe(all.shoppingTrips[0]!.id)
})
it('removes a shopping trip without losing what it cost or what was bought', async () => {
  const repository = open()
  const trip = { id: crypto.randomUUID(), date: '2027-01-05', store: '' }
  const item = { id: crypto.randomUUID(), foodId: null, name: 'Soap', quantity: null, estimate: null, price: 300, boughtAt: '2027-01-05T10:00:00Z', tripId: trip.id }
  await repository.save({ shoppingTrips: [trip], shoppingItems: [item] })
  await repository.save({ transactions: [createTransaction({ kind: 'expense', amount: 300, currency: 'EUR', category: 'groceries', description: '', date: '2027-01-05', tripId: trip.id }, '2027-01-05T10:00:00Z')] })
  await repository.save({ remove: { shoppingTrips: [trip] } })
  expect((await repository.food.load()).shoppingItems).toMatchObject([{ ...item, tripId: null }])
  expect((await repository.listTransactions('2027-01-05', '2027-01-05'))[0]).toMatchObject({ amount: 300, tripId: null })
})
it('never replaces, removes or brings back a record that changed after it was read', async () => {
  const store = memoryStore()
  const [mine, other] = [open(store), open(store)]
  const save = async (repository: typeof mine, a: Activity) => repository.save({ activities: [a] })
  await save(mine, planActivity(input))
  const [read] = (await mine.readAll()).activities
  await save(other, { ...read!, title: 'Newer' })
  await expect(save(mine, { ...read!, note: 'Old' })).rejects.toThrow(ConflictError)
  await expect(mine.save({ remove: { activities: [read!] } })).rejects.toThrow(ConflictError)
  const [newer] = (await mine.readAll()).activities
  expect(newer).toMatchObject({ title: 'Newer', note: '' })
  await save(mine, { ...newer!, note: 'Now' })
  await save(mine, { ...newer!, note: 'Now' }) // the same again changes nothing
  await mine.save({ remove: { activities: (await mine.readAll()).activities } })
  await expect(save(other, { ...newer!, note: 'Back' })).rejects.toThrow(ConflictError)
  expect((await other.readAll()).activities).toEqual([])
})
