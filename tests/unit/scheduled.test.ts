import { expect, it } from 'vitest'
import { createTransaction, summariseMoney, type Transaction } from '../../src/domain/money'
import {
  createScheduled, dueDates, editScheduled, endScheduled, link, monthOutlook, needsAttention, nextDue, pause, pay, postpone, putBack, resume, skipDue, unpaid, unskipDue,
  type ScheduledInput,
} from '../../src/domain/scheduled'

const input: ScheduledInput = {
  name: 'Studio', amount: 45000, currency: 'EUR', category: 'learning', paidFrom: '', frequency: 'monthly', firstDue: '2027-01-01', endsOn: null, remindDays: 3,
}
const studio = createScheduled(input)
const expense = (date: string, amount = 45000) => ({ kind: 'expense', amount, currency: 'EUR', category: 'learning', description: 'Studio', date }) as const
const paidOn = (date: string) => pay({ payment: studio, date }, expense(date), `${date}T10:00:00Z`)

it('keeps the 31st when a month has it', () => {
  const last = createScheduled({ ...input, firstDue: '2027-01-31' })
  expect(dueDates(last, '2027-01-01', '2027-04-30')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
})
it('knows every frequency and its last day', () => {
  const dates = (change: Partial<ScheduledInput>) => dueDates(createScheduled({ ...input, ...change }), '2027-01-01', '2028-01-31')
  expect(dates({ frequency: 'once' })).toEqual(['2027-01-01'])
  expect(dates({ frequency: 'quarterly' })).toEqual(['2027-01-01', '2027-04-01', '2027-07-01', '2027-10-01', '2028-01-01'])
  expect(dates({ frequency: 'yearly' })).toEqual(['2027-01-01', '2028-01-01'])
  expect(dates({ frequency: 'weekly', endsOn: '2027-01-15' })).toEqual(['2027-01-01', '2027-01-08', '2027-01-15'])
})
it('is upcoming, then due, then overdue, and paid only with a real expense', () => {
  const status = (today: string, paid: Transaction[] = []) => { const due = nextDue(studio, paid, today); return [due!.date, due!.status] }
  expect(status('2026-12-28')).toEqual(['2027-01-01', 'upcoming'])
  expect(status('2027-01-01')).toEqual(['2027-01-01', 'due'])
  expect(status('2027-01-04')).toEqual(['2027-01-01', 'overdue'])
  expect(status('2027-01-04', [paidOn('2027-01-01')])).toEqual(['2027-02-01', 'upcoming'])
})
it('shows every date that is late, oldest first', () => {
  expect(unpaid([studio], [paidOn('2027-02-01')], '2027-03-10', '2027-04-30').map((d) => [d.date, d.status])).toEqual([
    ['2027-01-01', 'overdue'], ['2027-03-01', 'overdue'], ['2027-04-01', 'upcoming'],
  ])
})
it('never counts a payment twice: planned before it is paid, spent after', () => {
  const income = createTransaction({ kind: 'income', amount: 200000, currency: 'EUR', category: 'salary', description: '', date: '2027-01-01' }, '2027-01-02T10:00:00Z')
  const outlook = (transactions: Transaction[]) => monthOutlook(transactions, unpaid([studio], transactions, '2027-01-02', '2027-01-31'), '2027-01-02')
  const none = { arrivedBefore: 0, keptForLater: 0, setAside: 0, fromSavings: 0, stillToReceive: 0, withoutAmount: 0 }
  expect(outlook([income])).toEqual([{ ...none, currency: 'EUR', received: 200000, spent: 0, stillToPay: 45000, left: 155000, spending: [] }])
  expect(outlook([income, paidOn('2027-01-01')])).toEqual([{ ...none, currency: 'EUR', received: 200000, spent: 45000, stillToPay: 0, left: 155000, spending: [{ category: paidOn('2027-01-01').category, amount: 45000 }] }])
})
it('can use an expense that was already recorded, and only one in the same currency', () => {
  const recorded = createTransaction(expense('2027-01-02', 46000), '2027-01-02T10:00:00Z')
  const linked = link(recorded, { payment: studio, date: '2027-01-01' })
  expect(linked).toMatchObject({ id: recorded.id, amount: 46000, scheduledFor: '2027-01-01' })
  expect(summariseMoney([linked])[0]!.expenses).toBe(46000)
  expect(() => link(linked, { payment: studio, date: '2027-02-01' })).toThrow('already pays')
  expect(() => link({ ...recorded, currency: 'COP' }, { payment: studio, date: '2027-01-01' })).toThrow('same currency')
})
it('expects nothing while paused, and does not turn those dates into debts afterwards', () => {
  const paused = pause(studio, '2027-01-20')
  expect(unpaid([paused], [], '2027-03-10', '2027-04-30').map((d) => d.date)).toEqual(['2027-01-01']) // late before the pause
  expect(unpaid([resume(paused, '2027-03-10')], [], '2027-03-10', '2027-04-30').map((d) => d.date)).toEqual(['2027-01-01', '2027-04-01'])
})
it('skips one date without touching the others', () => {
  expect(nextDue(skipDue(studio, '2027-01-01'), [], '2027-01-01')!.date).toBe('2027-02-01')
})
it('keeps its original day when you edit only the amount, and moves when you change the date', () => {
  const last = createScheduled({ ...input, firstDue: '2027-01-31' })
  const shown = '2027-02-28'
  expect(editScheduled(last, { ...input, amount: 1, firstDue: shown }, shown).firstDue).toBe('2027-01-31')
  expect(editScheduled(last, { ...input, firstDue: '2027-03-05' }, shown).firstDue).toBe('2027-03-05')
})
it('deletes one that never started, and ends the others', () => {
  expect(endScheduled(studio, '2026-12-28')).toBeNull()
  expect(endScheduled(studio, '2027-02-10')!.endsOn).toBe('2027-02-09')
})
it('stands out within the reminder you chose', () => {
  const stands = (today: string, remindDays: number | null) => needsAttention(nextDue({ ...studio, remindDays }, [], today)!, today)
  expect([stands('2026-12-28', 3), stands('2026-12-29', 3), stands('2026-12-31', null), stands('2027-01-02', null)]).toEqual([false, true, false, true])
})

it('waits for another day without becoming another payment', () => {
  const [due] = unpaid([studio], [], '2027-01-01', '2027-01-31')
  const waiting = postpone(due!, '2027-01-08', '2027-01-01')
  const [moved] = unpaid([waiting], [], '2027-01-04', '2027-01-31')
  expect(moved).toMatchObject({ date: '2027-01-08', forDate: '2027-01-01', status: 'upcoming' })
  expect(unpaid([waiting], [], '2027-01-04', '2027-01-07')).toEqual([]) // it is not due before
  expect(unpaid([waiting], [], '2027-01-10', '2027-01-31')[0]).toMatchObject({ date: '2027-01-08', status: 'overdue' }) // and nothing pays it by itself
  // Paid on the new day, it settles its own due date and no other.
  const paid = pay(moved!, expense('2027-01-08'), '2027-01-08T10:00:00Z')
  expect(paid).toMatchObject({ scheduledFor: '2027-01-01', date: '2027-01-08' })
  expect(unpaid([waiting], [paid], '2027-01-10', '2027-02-28').map((d) => d.date)).toEqual(['2027-02-01'])
  // Moved twice, it is still that one. It goes back to the day before.
  const again = postpone(moved!, '2027-01-12', '2027-01-08')
  expect(again.postponed).toEqual({ '2027-01-01': '2027-01-12' })
  expect(putBack(again, '2027-01-01', '2027-01-08').postponed).toEqual(waiting.postponed)
  expect(putBack(waiting, '2027-01-01', undefined).postponed).toEqual({})
  expect(() => postpone(due!, '2027-01-01', '2027-01-01')).toThrow('later day')
  expect(() => postpone(due!, '2027-01-03', '2027-01-05')).toThrow('later day')
})
it('counts a postponed payment in the month of its new day', () => {
  const [due] = unpaid([studio], [], '2027-01-01', '2027-01-31')
  const waiting = postpone(due!, '2027-02-03', '2027-01-01')
  const open = unpaid([waiting], [], '2027-01-05', '2027-02-28')
  expect(monthOutlook([], open, '2027-01-05')).toEqual([])
  expect(monthOutlook([], open, '2027-02-05')[0]).toMatchObject({ stillToPay: 90000 }) // this one and the one of February
})
it('gives a skipped date back', () => {
  expect(nextDue(unskipDue(skipDue(studio, '2027-01-01'), '2027-01-01'), [], '2027-01-01')!.date).toBe('2027-01-01')
})
