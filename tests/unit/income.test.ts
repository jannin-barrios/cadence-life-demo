import { describe, expect, it } from 'vitest'
import { fromBackup, toBackup } from '../../src/domain/backup'
import { createTransaction, editTransaction, foodSpending, placesOf, type TransactionInput } from '../../src/domain/money'
import { createScheduled, dueDates, editScheduled, link, monthOutlook, nextDue, pay, unpaid, type ScheduledInput } from '../../src/domain/scheduled'
import { NO_FOOD } from '../../src/domain/food/data'

/** Every name and amount here is invented. */
const plan = (more: Partial<ScheduledInput>) => createScheduled({ name: 'Plan', amount: 1000, currency: 'EUR', category: 'other', paidFrom: '', frequency: 'monthly', firstDue: '2027-01-01', endsOn: null, remindDays: null, ...more })
const job = plan({ kind: 'income', fundsNextMonth: true, name: 'Job', amount: 90_000, category: 'salary', firstDue: '2026-12-31' })
const help = plan({ kind: 'income', fundsNextMonth: true, name: 'Help', amount: 20_000, category: 'family', firstDue: '2026-12-30' })
const flat = plan({ name: 'Flat', amount: 70_000, category: 'housing' })
const phone = plan({ name: 'Phone', amount: null, category: 'subscriptions', firstDue: '2027-01-08' })
const plans = [job, help, flat, phone]
const income = (date: string, amount: number): TransactionInput => ({ kind: 'income', amount, currency: 'EUR', category: 'salary', description: '', date })
const NOW = '2027-01-05T10:00:00Z'
const got = (payment: typeof job, due: string, date = due) => pay({ payment, date: due }, income(date, payment.amount!), NOW)

describe('expected income', () => {
  it('comes on the last day of every month, also in February', () => {
    expect(dueDates(job, '2026-12-01', '2027-04-30')).toEqual(['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
    expect(dueDates(help, '2026-12-01', '2027-03-31')).toEqual(['2026-12-30', '2027-01-30', '2027-02-28', '2027-03-30'])
  })
  const outlook = (transactions: ReturnType<typeof got>[], month: string, today: string, to: string) => monthOutlook(transactions, unpaid(plans, transactions, today, to), month, month.slice(0, 7) === today.slice(0, 7))[0]
  it('is shown in the month it pays for, and never as received', () => {
    expect(outlook([], '2026-12-01', '2026-12-28', '2026-12-31')).toBeUndefined() // nothing of it belongs to December
    expect(outlook([], '2027-01-01', '2026-12-28', '2027-01-31')).toMatchObject({ received: 0, stillToReceive: 110_000, stillToPay: 70_000, withoutAmount: 1, left: -70_000 })
  })
  it('pays for January once it arrives in December, and is counted once', () => {
    const arrived = [got(job, '2026-12-31'), got(help, '2026-12-30')]
    expect(arrived.map((t) => [t.date, t.forMonth])).toEqual([['2026-12-31', '2027-01-01'], ['2026-12-30', '2027-01-01']])
    expect(outlook(arrived, '2026-12-01', '2026-12-31', '2026-12-31')).toMatchObject({ received: 0, keptForLater: 110_000, left: 0 })
    expect(outlook(arrived, '2027-01-01', '2027-01-01', '2027-01-31')).toMatchObject({ received: 110_000, arrivedBefore: 110_000, keptForLater: 0, stillToReceive: 0, stillToPay: 70_000, left: 40_000 })
  })
  it('counts help with the rent as income: the rent stays whole', () => {
    const month = outlook([got(help, '2026-12-30')], '2027-01-01', '2027-01-01', '2027-01-31')!
    expect([month.received, month.stillToPay]).toEqual([20_000, 70_000])
  })
  it('counts in the month it arrives when it is late', () => {
    expect(got(job, '2026-12-31', '2027-01-03')).toMatchObject({ date: '2027-01-03', forMonth: null })
    expect(outlook([], '2027-01-01', '2027-01-03', '2027-01-31')).toMatchObject({ stillToReceive: 110_000 }) // still expected for January
    expect(nextDue(job, [], '2027-01-03')).toMatchObject({ date: '2026-12-31', status: 'overdue' })
  })
  it('is confirmed only by income, and a payment only by an expense', () => {
    const expense = createTransaction({ ...income('2027-01-01', 500), kind: 'expense' }, NOW)
    expect(() => link(expense, { payment: job, date: '2026-12-31' })).toThrow('Choose income')
    expect(() => link(createTransaction(income('2027-01-01', 500), NOW), { payment: flat, date: '2027-01-01' })).toThrow('Choose an expense')
    expect(editTransaction(got(job, '2026-12-31'), { ...income('2026-12-31', 90_000), kind: 'expense' }, NOW)).toMatchObject({ scheduledId: null, forMonth: null })
  })
  it('keeps the month it is for when only the amount changes', () => {
    expect(editTransaction(got(job, '2026-12-31'), income('2026-12-31', 91_000), NOW)).toMatchObject({ amount: 91_000, forMonth: '2027-01-01', scheduledId: job.id })
  })
  it('cannot turn into a payment once it was received', () => {
    const { id: _, pausedOn: __, skippedDates: ___, ...input } = job
    expect(() => editScheduled(job, { ...input, kind: 'expense' }, job.firstDue, [got(job, '2026-12-31')])).toThrow('already recorded')
  })
  it('leaves what is unknown out of the sums, and says how many there are', () => {
    expect(() => plan({ amount: 0 })).toThrow('above zero')
    expect(monthOutlook([], unpaid([phone], [], '2027-01-01', '2027-01-31'), '2027-01-01')).toMatchObject([{ stillToPay: 0, withoutAmount: 1 }])
  })
})

it('adds up all food, and shows which part the meal card paid', () => {
  const spend = (amount: number, category: string, account: 'main' | 'meal_card' = 'main') => createTransaction({ kind: 'expense', amount, currency: 'EUR', category, account, description: '', date: '2027-01-04' }, NOW)
  const topUp = createTransaction({ ...income('2027-01-04', 9000), account: 'meal_card' }, NOW)
  expect(foodSpending([spend(1000, 'groceries'), spend(700, 'eating out', 'meal_card'), spend(300, 'fun'), topUp])).toEqual({ total: 1700, byCard: 700 })
})
it('remembers the last category of a place', () => {
  const at = (category: string, recordedAt: string) => ({ ...createTransaction({ kind: 'expense', amount: 1, currency: 'EUR', category, description: 'Corner shop', date: '2027-01-04' }, NOW), recordedAt })
  expect(placesOf([at('groceries', '2027-01-01T10:00:00Z'), at('shopping', '2027-01-03T10:00:00Z')], 'expense').get('Corner shop')).toBe('shopping')
})
it('goes into a backup and back, and reads one from before expected income', () => {
  const data = { activities: [], routines: [], goals: [], annualGoals: [], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null, modes: {}, daySettings: null, ...NO_FOOD, scheduledPayments: [job, phone], transactions: [{ ...got(job, '2026-12-31'), note: 'Hello' }] }
  const back = fromBackup(toBackup(data, NOW))
  expect(back.scheduledPayments).toMatchObject([{ kind: 'income', fundsNextMonth: true }, { amount: null }])
  expect(back.transactions[0]).toMatchObject({ forMonth: '2027-01-01', note: 'Hello', scheduledId: job.id })
  const old = JSON.parse(toBackup({ ...data, scheduledPayments: [flat], transactions: [] }, NOW)) as { version: number; scheduledPayments: Record<string, unknown>[] }
  old.version = 9
  for (const field of ['kind', 'fundsNextMonth']) delete old.scheduledPayments[0]![field]
  expect(fromBackup(JSON.stringify(old)).scheduledPayments[0]).toMatchObject({ kind: 'expense', fundsNextMonth: false, amount: 70_000 })
})
