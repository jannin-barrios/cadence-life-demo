import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { complete, excuse, planActivity, skip, summariseDay } from '../../src/domain/activity'
import { annualProgress, createAnnualGoal, settleGoals } from '../../src/domain/annualGoal'
import { createTransaction, editTransaction, type TransactionInput } from '../../src/domain/money'
import { createScheduled, editScheduled, monthOutlook, pay, unpaid } from '../../src/domain/scheduled'
import { createRoutine, suggestActivities } from '../../src/domain/routine'
import { routineInput } from './samples'

/** Each test here first failed on the version before the fix. */
const NOW = '2027-03-10T10:00:00.000Z'
const TODAY = '2027-03-10'
const spend = (more: Partial<TransactionInput> = {}): TransactionInput => ({ kind: 'expense', amount: 5000, currency: 'EUR', category: 'groceries', description: '', date: TODAY, ...more })

describe('euros and pesos', () => {
  const bill = createScheduled({ name: 'Studio', amount: 5000, currency: 'EUR', category: 'learning', paidFrom: '', frequency: 'monthly', firstDue: '2027-03-01', endsOn: null, remindDays: null })
  const paid = pay({ payment: bill, date: '2027-03-01' }, spend(), NOW)
  it('frees the bill when the expense that paid it changes currency', () => {
    const pesos = editTransaction(paid, spend({ currency: 'COP' }), NOW)
    expect(pesos).toMatchObject({ scheduledId: null, scheduledFor: null })
    expect(unpaid([bill], [pesos], TODAY, '2027-03-31')).toHaveLength(1)
    expect(editTransaction(paid, spend({ amount: 4900 }), NOW).scheduledId).toBe(bill.id) // another amount still pays it
  })
  it('takes an expense in pesos out of a shopping trip, which is counted in euros', () => {
    const shopping = createTransaction(spend({ tripId: 'trip' }), NOW)
    expect(editTransaction(shopping, spend({ currency: 'COP' }), NOW).tripId).toBeNull()
    expect(editTransaction(shopping, spend({ amount: 1 }), NOW).tripId).toBe('trip')
  })
  it('does not turn a bill that was paid in euros into one in pesos', () => {
    const { id: _, pausedOn: __, skippedDates: ___, ...input } = bill
    expect(() => editScheduled(bill, { ...input, currency: 'COP' }, bill.firstDue, [paid])).toThrow('already paid in EUR')
    expect(editScheduled(bill, { ...input, currency: 'COP' }, bill.firstDue, []).currency).toBe('COP')
  })
  it('gives each currency its own total, and parts that add up to it without the meal card', () => {
    const month = [spend(), spend({ amount: 700, category: 'fun' }), spend({ amount: 1200, account: 'meal_card' }), spend({ amount: 90_000, currency: 'COP' })].map((t) => createTransaction(t, NOW))
    const outlook = monthOutlook(month, [], TODAY)
    expect(outlook.map((o) => [o.currency, o.spent])).toEqual([['EUR', 5700], ['COP', 90_000]])
    for (const o of outlook) expect(o.spending.reduce((sum, part) => sum + part.amount, 0)).toBe(o.spent)
  })
})

it('keeps what was done for a goal, unless you say that the link was a mistake', () => {
  const goal = createAnnualGoal({ title: 'Run 50 times', category: 'movement', note: '', year: 2027, measure: 'sessions', target: 50, milestones: [], achievedOn: null })
  const run = createRoutine({ ...routineInput, weekdays: [1, 3], startsOn: '2027-03-01', annualGoalIds: [goal.id] })
  const [done, ...open] = suggestActivities([run], {}, [], '2027-03-01', TODAY)
  const sessions = [complete(done!, NOW), ...open]
  const kept = settleGoals([run], [goal.id], sessions)
  expect(kept).toHaveLength(1) // only what was done, never what was planned
  const count = (saved: typeof sessions, routines = [{ ...run, annualGoalIds: [] as string[] }]) => annualProgress(goal, routines, saved)!.done
  expect([count(sessions), count(kept), count(kept, [])]).toEqual([0, 1, 1])
  expect(count(kept, [run])).toBe(1) // linked again, it still counts once
  expect(count(settleGoals([run], [goal.id], kept, [goal.id]))).toBe(0)
})

it('counts in the day only what the day really asked for', () => {
  const plan = (title: string) => planActivity({ title, category: 'personal', note: '', plannedDate: TODAY, plannedStart: null, plannedMinutes: 30, goalId: null })
  const optional = { ...plan('Optional'), optional: true }
  expect(summariseDay([plan('A'), complete(plan('B'), NOW), skip(plan('C')), optional, excuse(plan('D'))])).toMatchObject({ planned: 3, plannedDone: 1, plannedMinutes: 90 })
  expect(summariseDay([complete(optional, NOW)])).toMatchObject({ planned: 1, plannedDone: 1 }) // what you did always counts
})

it('asks for no camera, microphone or location, and lets no server be contacted', () => {
  const headers = readFileSync('netlify.toml', 'utf8')
  for (const line of ['Permissions-Policy = "camera=(), microphone=(), geolocation=()"', `Content-Security-Policy = "connect-src 'none'; frame-ancestors 'none'"`, 'X-Frame-Options = "DENY"', 'X-Content-Type-Options = "nosniff"', 'Referrer-Policy = "no-referrer"']) expect(headers).toContain(line)
})
