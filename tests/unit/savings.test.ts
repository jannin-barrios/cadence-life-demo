import { expect, it } from 'vitest'
import { createLocalRepository } from '../../src/data/localRepository'
import { NO_FOOD } from '../../src/domain/food/data'
import { createTransaction, editTransaction, type TransactionInput } from '../../src/domain/money'
import { monthOutlook } from '../../src/domain/scheduled'
import { assertHeld, createMove, createPocket, stateOfPocket, type Savings } from '../../src/domain/savings'

const NOW = '2027-02-20T10:00:00Z'
const trip = createPocket({ name: 'Lisbon', target: 50000, note: '' }, 'EUR')
const move = (kind: 'in' | 'out', amount: number, date = '2027-02-10') => createMove({ pocketId: trip.id, kind, amount, date, note: '' }, NOW)
const pay = (amount: number, more: Partial<TransactionInput> = {}) => createTransaction({ kind: 'expense', amount, currency: 'EUR', category: 'travel', description: 'Train', date: '2027-02-15', ...more }, NOW)
const income = pay(200000, { kind: 'income', category: 'freelance' })
const left = (transactions: ReturnType<typeof pay>[], savings: Savings) => monthOutlook(transactions, [], '2027-02-01', true, savings).find((o) => o.currency === 'EUR')!

it('money put aside leaves the month once, not again when the pocket pays', () => {
  const moves = [move('in', 50000)]
  expect(left([income], { pockets: [trip], moves, spent: [] })).toMatchObject({ setAside: 50000, fromSavings: 0, left: 150000 })
  const train = pay(20000, { pocketId: trip.id })
  expect(left([income, train], { pockets: [trip], moves, spent: [train] })).toMatchObject({ setAside: 50000, fromSavings: 20000, left: 150000 })
  expect(left([income, pay(20000)], { pockets: [trip], moves, spent: [] }).left).toBe(130000)
})
it('taking money back gives it to the month', () => {
  expect(left([income], { pockets: [trip], moves: [move('in', 30000, '2027-01-10'), move('out', 10000)], spent: [] }).left).toBe(210000)
})
it('a pocket never gives more than it has', () => {
  const savings: Savings = { pockets: [trip], moves: [move('in', 10000)], spent: [pay(9000, { pocketId: trip.id })] }
  expect(stateOfPocket(trip, savings)).toEqual({ saved: 10000, spent: 9000, held: 1000, toGo: 40000 })
  expect(() => assertHeld(trip.id, savings)).not.toThrow()
  expect(() => assertHeld(trip.id, { ...savings, moves: [...savings.moves, move('out', 1001)] })).toThrow('more than Lisbon has')
})
it('refuses money of the future and empty amounts', () => {
  expect(() => move('in', 100, '2027-02-21')).toThrow('future')
  expect(() => move('in', 0)).toThrow('above zero')
})
it('only an expense from the main account, in the same currency, can come from a pocket', () => {
  const paid = pay(500, { pocketId: trip.id })
  expect(paid.pocketId).toBe(trip.id)
  expect(pay(500, { pocketId: trip.id, kind: 'income', category: 'freelance' }).pocketId).toBeNull()
  expect(editTransaction(paid, { ...paid, currency: 'COP' }, NOW).pocketId).toBeNull()
})
it('deleting a pocket takes its movements and keeps what was bought', async () => {
  const store = new Map<string, string>()
  const memory = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } as unknown as Storage
  const repository = createLocalRepository(memory, 'test', () => ({ activities: [], routines: [], goals: [], annualGoals: [], transactions: [], scheduledPayments: [], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null, modes: {}, daySettings: null, ...NO_FOOD }))
  await repository.save({ pockets: [trip], pocketMoves: [move('in', 10000)], transactions: [pay(500, { pocketId: trip.id })] })
  const before = await repository.savings()
  expect([before.moves.length, before.spent.length]).toEqual([1, 1])
  await repository.save({ remove: { pockets: before.pockets, pocketMoves: before.moves } })
  expect(await repository.savings()).toEqual({ pockets: [], moves: [], spent: [] })
  expect(await repository.listMonth('2027-02-01')).toMatchObject([{ amount: 500, pocketId: null }])
})
