import { describe, expect, it } from 'vitest'
import {
  allocate, allocatedTo, budgetOf, canUndo, categoriesOf, closeMonth, createCategory, editCategory, endCategory, likeLastMonth, NO_BUDGET, proposeClosing, reallocate, reopen, firstBudget,
  type BudgetCategory, type BudgetPlan, type CategoryInput, type Facts,
} from '../../src/domain/budget'
import { cardByCategory, createTransaction, editTransaction, foodSpending, partsOf, summariseMoney, type Transaction, type TransactionInput } from '../../src/domain/money'
import { createMove, createPocket, type PocketMove, type Savings } from '../../src/domain/savings'
import { createScheduled, unpaid, type ScheduledPayment } from '../../src/domain/scheduled'

const [JAN, FEB, NOW, TODAY] = ['2027-01-01', '2027-02-01', '2027-02-03T10:00:00Z', '2027-01-20']
const money = (more: Partial<TransactionInput> = {}): Transaction => createTransaction({ kind: 'expense', amount: 1000, currency: 'EUR', category: 'groceries', description: '', date: '2027-01-10', ...more }, NOW)
const salary = (amount: number, more: Partial<TransactionInput> = {}) => money({ kind: 'income', category: 'salary', amount, date: '2027-01-02', ...more })
const pocket = createPocket({ name: 'Emergency', target: null, note: '' }, 'EUR')
const trip = createPocket({ name: 'Trip', target: 50000, note: '' }, 'EUR')
const putAside = (amount: number, more: Partial<Pick<PocketMove, 'pocketId' | 'kind' | 'date'>> = {}) => createMove({ pocketId: pocket.id, kind: 'in', amount, date: '2027-01-15', note: '', ...more }, NOW)
const bill = (amount: number | null, category = 'housing', firstDue = '2027-01-28'): ScheduledPayment => createScheduled({ name: 'Bill', amount, currency: 'EUR', category, paidFrom: '', frequency: 'once', firstDue, endsOn: null, remindDays: null })
const facts = (transactions: Transaction[], payments: ScheduledPayment[] = [], moves: PocketMove[] = []): Facts => ({
  transactions, open: unpaid(payments, transactions, TODAY, '2027-01-31'), savings: { pockets: [pocket, trip], moves, spent: transactions.filter((t) => t.pocketId !== null) } satisfies Savings,
})
/** A plan with these categories, each one with its money in January. */
function planWith(...items: [name: string, amount: number, covers: string[], more?: Partial<CategoryInput>][]): BudgetPlan & { of: (name: string) => BudgetCategory } {
  const plan: BudgetPlan = { categories: [], moves: [] }
  for (const [name, amount, covers, more] of items) {
    const category = createCategory({ name, currency: 'EUR', kind: 'spending', covers, pocketId: null, rollover: 'release', ...more }, plan, JAN)
    plan.categories.push(category)
    const move = allocate(category, amount, JAN, plan, NOW)
    if (move) plan.moves.push(move)
  }
  return { ...plan, of: (name) => plan.categories.find((c) => c.name === name)! }
}
const line = (plan: BudgetPlan, f: Facts, name: string, month = JAN) => budgetOf(month, 'EUR', plan, f).lines.find((l) => l.category.name === name)!

describe('what is left in a category', () => {
  it('takes away what was spent and what still has to be paid, and nothing else', () => {
    const plan = planWith(['Home', 90000, ['housing']], ['Food', 20000, ['groceries', 'eating out']])
    const f = facts([salary(200000), money({ amount: 3000 }), money({ amount: 1200, category: 'eating out' })], [bill(70000)])
    expect(line(plan, f, 'Food')).toMatchObject({ allocated: 20000, actual: 4200, committed: 0, remaining: 15800 })
    expect(line(plan, f, 'Home')).toMatchObject({ actual: 0, committed: 70000, remaining: 20000 })
    expect(budgetOf(JAN, 'EUR', plan, f)).toMatchObject({ received: 200000, spent: 4200, committed: 70000, allocated: 110000, unallocated: 90000, spendable: 125800 })
  })
  it('counts a payment once, when it is paid', () => {
    const rent = bill(70000)
    const paid = { ...money({ amount: 71000, category: 'housing', date: '2027-01-19' }), scheduledId: rent.id, scheduledFor: rent.firstDue }
    expect(line(planWith(['Home', 90000, ['housing']]), facts([paid], [rent]), 'Home')).toMatchObject({ actual: 71000, committed: 0, remaining: 19000 })
  })
  it('says when a payment has no amount, and never takes it as zero in silence', () => {
    const f = facts([], [bill(null)])
    expect(line(planWith(['Home', 90000, ['housing']]), f, 'Home')).toMatchObject({ committed: 0, unknown: 1 })
    expect(budgetOf(JAN, 'EUR', planWith(['Home', 90000, ['housing']]), f).unknown).toBe(1)
  })
  it('never treats planned income as money you have', () => {
    const job = createScheduled({ name: 'Job', kind: 'income', fundsNextMonth: false, amount: 150000, currency: 'EUR', category: 'salary', paidFrom: '', frequency: 'once', firstDue: '2027-01-30', endsOn: null, remindDays: null })
    expect(budgetOf(JAN, 'EUR', planWith(['Food', 20000, ['groceries']]), facts([], [job]))).toMatchObject({ received: 0, planned: 150000, unallocated: -20000, spendable: 0 })
  })
  it('keeps the meal card apart: food, but not money of the bank', () => {
    const f = facts([salary(100000), money({ amount: 2000, account: 'meal_card' }), money({ kind: 'income', category: 'card top-up', amount: 15000, account: 'meal_card' })])
    const plan = planWith(['Food', 20000, ['groceries']])
    expect(line(plan, f, 'Food')).toMatchObject({ actual: 0, remaining: 20000, byCard: 2000 })
    expect(budgetOf(JAN, 'EUR', plan, f)).toMatchObject({ received: 100000, spendable: 100000, unallocated: 80000 })
    expect(foodSpending(f.transactions)).toEqual({ total: 2000, byCard: 2000 })
    expect(cardByCategory(f.transactions)).toEqual([['groceries', 2000]])
  })
  it('keeps pesos and euros in separate budgets', () => {
    const plan = planWith(['Food', 20000, ['groceries']])
    const pesos = createCategory({ name: 'Food', currency: 'COP', kind: 'spending', covers: ['groceries'], pocketId: null, rollover: 'release' }, plan, JAN)
    const both = { ...plan, categories: [...plan.categories, pesos] }
    const f = facts([money({ amount: 1000 }), money({ amount: 50000, currency: 'COP' })])
    expect(line(both, f, 'Food').actual).toBe(1000)
    expect(budgetOf(JAN, 'COP', both, f).lines[0]).toMatchObject({ actual: 50000 })
    expect(() => reallocate({ month: JAN, currency: 'EUR', fromId: plan.of('Food').id, toId: pesos.id, amount: 100 }, both, NOW)).toThrow('separate budgets')
  })
})

describe('savings', () => {
  it('are a transfer: put aside is not spent, and leaves the money that you can spend', () => {
    const plan = planWith(['Emergency', 10000, [], { kind: 'savings', pocketId: pocket.id }])
    const f = facts([salary(100000)], [], [putAside(6000)])
    expect(line(plan, f, 'Emergency')).toMatchObject({ allocated: 10000, actual: 6000, remaining: 4000 })
    expect(budgetOf(JAN, 'EUR', plan, f)).toMatchObject({ spent: 0, setAside: 6000, unallocated: 90000, spendable: 94000 })
  })
  it('that pay for something do not leave a second budget', () => {
    const plan = planWith(['Travel', 5000, ['travel']])
    const f = facts([salary(100000), money({ amount: 30000, category: 'travel', pocketId: trip.id })], [], [putAside(40000, { pocketId: trip.id, date: '2026-12-10' })])
    expect(line(plan, f, 'Travel')).toMatchObject({ actual: 0, fromSavings: 30000, remaining: 5000 })
    expect(budgetOf(JAN, 'EUR', plan, f)).toMatchObject({ spent: 0, spendable: 100000 })
  })
})

describe('changing what money is for', () => {
  it('moves it between categories without any income or expense', () => {
    const plan = planWith(['Food', 20000, ['groceries']], ['Fun', 5000, ['fun']])
    const f = facts([salary(100000)])
    const before = budgetOf(JAN, 'EUR', plan, f)
    const moved = { ...plan, moves: [...plan.moves, reallocate({ month: JAN, currency: 'EUR', fromId: plan.of('Food').id, toId: plan.of('Fun').id, amount: 4000 }, plan, NOW)] }
    const after = budgetOf(JAN, 'EUR', moved, f)
    expect(after.lines.map((l) => l.allocated)).toEqual([16000, 9000])
    for (const same of ['received', 'spent', 'allocated', 'unallocated', 'spendable'] as const) expect(after[same]).toBe(before[same])
  })
  it('cannot give more than a category has, and keeps every earlier decision', () => {
    const plan = planWith(['Food', 20000, ['groceries']])
    const food = plan.of('Food')
    expect(() => reallocate({ month: JAN, currency: 'EUR', fromId: food.id, toId: null, amount: 20001 }, plan, NOW)).toThrow('has only €200.00')
    const less = { ...plan, moves: [...plan.moves, allocate(food, 15000, JAN, plan, NOW)!] }
    expect(less.moves).toHaveLength(2)
    expect(allocatedTo(food.id, less.moves, JAN)).toBe(15000)
    expect(allocate(food, 15000, JAN, less, NOW)).toBeNull()
    expect(canUndo(less.moves[1]!, less)).toBe(true)
    expect(canUndo(less.moves[0]!, less)).toBe(false) // it would leave less than nothing
  })
  it('lets one kind of spending count in one place only', () => {
    const plan = planWith(['Food', 20000, ['groceries']])
    const input: CategoryInput = { name: 'Market', currency: 'EUR', kind: 'spending', covers: ['Groceries '], pocketId: null, rollover: 'release' }
    expect(() => createCategory(input, plan, JAN)).toThrow('already counts in Food')
    expect(() => createCategory({ ...input, name: 'food', covers: ['x'] }, plan, JAN)).toThrow('already a category')
    expect(editCategory(plan.of('Food'), { ...input, name: 'Market' }, plan, JAN)).toMatchObject({ name: 'Market', covers: ['groceries'] })
    expect(() => editCategory(plan.of('Food'), { ...input, currency: 'COP' }, plan, JAN)).toThrow('already has money')
  })
  it('ends a category without touching the months before', () => {
    const plan = planWith(['Food', 20000, ['groceries']], ['Fun', 5000, ['fun']])
    const inFebruary = { ...plan, moves: [...plan.moves, allocate(plan.of('Fun'), 3000, FEB, plan, NOW)!] }
    const { save, moves, remove } = endCategory(plan.of('Fun'), inFebruary, FEB, NOW)
    expect(remove).toEqual([])
    const after = { categories: [plan.of('Food'), ...save], moves: [...inFebruary.moves, ...moves] }
    expect(categoriesOf(after, JAN)).toHaveLength(2)
    expect(categoriesOf(after, FEB)).toHaveLength(1)
    expect(budgetOf(FEB, 'EUR', after, facts([])).allocated).toBe(0)
    expect(budgetOf(JAN, 'EUR', after, facts([])).allocated).toBe(25000)
    expect(endCategory(plan.of('Food'), { ...plan, moves: [] }, JAN, NOW).remove).toHaveLength(1)
  })
  it('offers the amounts of last month only where there are none, and without what was carried', () => {
    const plan = planWith(['Food', 20000, ['groceries']], ['Fun', 5000, ['fun']])
    const later = { ...plan, moves: [...plan.moves, allocate(plan.of('Fun'), 1000, FEB, plan, NOW)!] }
    expect(likeLastMonth(FEB, 'EUR', later, NOW)).toMatchObject([{ month: FEB, toId: plan.of('Food').id, amount: 20000 }])
  })
  it('starts with categories that never overlap', () => {
    const { budgetCategories: starters } = firstBudget(NO_BUDGET, [], [], JAN, NOW)
    const kinds = starters.flatMap((c) => c.covers)
    expect(new Set(kinds).size).toBe(kinds.length)
    expect(starters.map((c) => c.position)).toEqual(starters.map((_, i) => i))
  })
  it('takes the first amounts from planned payments, and guesses none', () => {
    const open = unpaid([bill(110000), bill(2160, 'subscriptions'), bill(299, 'subscriptions'), bill(null, 'transport'), bill(5000, 'housing', '2027-02-01')], [], TODAY, '2027-02-28')
    const first = firstBudget(NO_BUDGET, [], open, JAN, NOW)
    const nameOf = (id: string | null) => first.budgetCategories.find((c) => c.id === id)!.name
    expect(first.budgetMoves.map((m) => [nameOf(m.toId), m.amount, m.month])).toEqual([['Housing / Rent', 110000, JAN], ['Subscriptions', 2459, JAN]])
    expect(first.pockets.map((p) => [p.name, p.target])).toEqual([['Emergency fund', null], ['Travel savings', null]])
  })
  it('uses what is already there and makes nothing twice', () => {
    const mine = planWith(['My flat', 90000, ['housing', 'rent']], ['transport', 0, ['bus']])
    const own = createPocket({ name: 'Travel Savings', target: null, note: '' }, 'EUR')
    const first = firstBudget(mine, [own], unpaid([bill(110000)], [], TODAY, '2027-01-31'), JAN, NOW)
    expect(first.budgetCategories.map((c) => c.name)).not.toContain('Housing / Rent')
    expect(first.budgetCategories.map((c) => c.name)).not.toContain('Transport')
    expect(first.pockets.map((p) => p.name)).toEqual(['Emergency fund'])
    expect(first.budgetMoves).toEqual([]) // the flat has its own amount
    const all = { categories: [...mine.categories, ...first.budgetCategories], moves: mine.moves }
    expect(firstBudget(all, [own, ...first.pockets], [], JAN, NOW)).toEqual({ pockets: [], budgetCategories: [], budgetMoves: [] })
  })
})

describe('one expense for several things', () => {
  const parts = [{ category: 'groceries', amount: 3500 }, { category: 'health', amount: 1500 }]
  it('counts each part once, and the whole once', () => {
    const split = money({ amount: 5000, parts })
    const plan = planWith(['Food', 10000, ['groceries']], ['Care', 5000, ['health']])
    const f = facts([salary(100000), split])
    expect(line(plan, f, 'Food').actual).toBe(3500)
    expect(line(plan, f, 'Care').actual).toBe(1500)
    expect(budgetOf(JAN, 'EUR', plan, f).spent).toBe(5000)
    expect(summariseMoney([split])[0]).toMatchObject({ expenses: 5000, spending: [{ category: 'groceries', amount: 3500 }, { category: 'health', amount: 1500 }] })
    expect(foodSpending([split]).total).toBe(3500)
  })
  it('refuses parts that do not add up, and lets go of them when it is no longer a normal expense', () => {
    expect(() => money({ amount: 5100, parts })).toThrow('€1.00 less than the expense')
    expect(() => money({ amount: 5000, parts: [parts[0]!, { category: 'groceries', amount: 1500 }] })).toThrow('different categories')
    const split = money({ amount: 5000, parts })
    const input = { kind: 'expense', amount: 5000, currency: 'EUR', category: 'fun', description: '', date: '2027-01-10' } as const
    expect(() => editTransaction(split, { ...input, amount: 6000 }, NOW)).toThrow('less than the expense')
    expect(partsOf(editTransaction(split, { ...input, amount: 6000, parts: [] }, NOW))).toEqual([{ category: 'fun', amount: 6000 }])
    expect(editTransaction(split, { ...input, kind: 'income', category: 'gift' }, NOW).parts).toEqual([])
    expect(money({ amount: 5000, parts, account: 'meal_card' }).parts).toEqual([])
  })
})

describe('the end of a month', () => {
  const plan = planWith(['Food', 20000, ['groceries']], ['Dance', 8000, ['dance'], { rollover: 'keep' }], ['Fun', 5000, ['fun'], { rollover: 'save', pocketId: pocket.id }])
  const f = facts([salary(50000), money({ amount: 12000 }), money({ amount: 2000, category: 'dance' }), money({ amount: 1000, category: 'fun' })])
  const january = budgetOf(JAN, 'EUR', plan, { ...f, open: [] }, false)
  const { parts, leftover } = proposeClosing(january)
  const closed = closeMonth(january, parts, plan, FEB, NOW)
  const next: BudgetPlan = { ...plan, moves: [...plan.moves, ...closed.budgetMoves] }
  it('changes nothing until you confirm it', () => {
    expect(january.isClosed).toBe(false)
    expect(budgetOf(FEB, 'EUR', plan, facts([]))).toMatchObject({ carriedIn: 0, allocated: 0, unallocated: 0 })
  })
  it('follows the rule of each category, and brings exactly what was left', () => {
    expect(leftover).toBe(35000)
    expect(parts.map((p) => [p.category.name, p.how, p.amount])).toEqual([['Dance', 'keep', 6000], ['Fun', 'save', 4000]])
    const february = budgetOf(FEB, 'EUR', next, { transactions: [], open: [], savings: { pockets: [pocket], moves: closed.pocketMoves, spent: [] } })
    expect(february).toMatchObject({ received: 0, carriedIn: 35000, setAside: 4000, spendable: 31000, unallocated: 25000 })
    expect(february.lines.map((l) => [l.category.name, l.allocated, l.carried])).toEqual([['Food', 0, 0], ['Dance', 6000, 6000], ['Fun', 0, 0]])
    expect(closed.pocketMoves).toMatchObject([{ kind: 'in', amount: 4000, date: FEB, note: 'Left from Fun' }])
  })
  it('leaves the finished month as it was, and closes only once', () => {
    const again = budgetOf(JAN, 'EUR', next, { ...f, open: [] }, false)
    expect({ ...again, isClosed: false }).toEqual(january)
    expect(again.isClosed).toBe(true)
    expect(() => closeMonth(again, parts, next, FEB, NOW)).toThrow('already closed')
    expect(() => closeMonth(january, parts, plan, '2027-01-31', NOW)).toThrow('not ended')
  })
  it('cannot bring more than there is, and says when somebody else spent it', () => {
    expect(() => closeMonth(january, [{ ...parts[0]!, amount: 36000 }], plan, FEB, NOW)).toThrow('€10.00 more than the month left')
    const spent = budgetOf(JAN, 'EUR', plan, { ...facts([salary(20000), money({ amount: 17000 })]), open: [] }, false)
    const short = proposeClosing(spent)
    expect(short).toMatchObject({ leftover: 3000, isShort: true })
    expect(short.parts.reduce((sum, p) => sum + p.amount, 0)).toBe(3000)
    const nothing = budgetOf(JAN, 'EUR', plan, { ...facts([money({ amount: 9000 })]), open: [] }, false)
    expect(closeMonth(nothing, proposeClosing(nothing).parts, plan, FEB, NOW)).toMatchObject({ budgetMoves: [{ amount: 0, toId: null }], pocketMoves: [] })
  })
  it('opens again as it was, so closing it twice never saves the same money twice', () => {
    const before = { id: '7b1f5a52-9999-4000-8000-000000000001', pocketId: pocket.id, kind: 'in' as const, amount: 500, date: JAN, note: '', recordedAt: '2027-01-05T10:00:00.000Z' }
    const saved = { pockets: [pocket], moves: [before, ...closed.pocketMoves], spent: [] }
    const { budgetMoves: lines, pocketMoves } = reopen(JAN, 'EUR', next, saved)
    expect(lines).toHaveLength(2)
    expect(pocketMoves).toEqual(closed.pocketMoves) // what you put aside yourself stays
    const used = { ...before, id: '7b1f5a52-9999-4000-8000-000000000002', kind: 'out' as const, amount: 4200 }
    expect(() => reopen(JAN, 'EUR', next, { ...saved, moves: [...saved.moves, used] })).toThrow('more than')
    const reopened = { ...next, moves: next.moves.filter((m) => !lines.includes(m)) }
    expect(reopened.moves).toEqual(plan.moves)
  })
})

it('always adds up, whatever happens in a month', () => {
  let seed = 7
  const random = (most: number) => { seed = (seed * 48271) % 2147483647; return seed % most }
  const kinds = ['groceries', 'fun', 'dance', 'travel', 'housing', 'other']
  for (let round = 0; round < 1500; round++) {
    const plan = planWith(['Food', random(30000), ['groceries']], ['Going out', random(9000), ['fun', 'dance'], { rollover: 'keep' }], ['Emergency', random(9000), [], { kind: 'savings', pocketId: pocket.id }], ['Travel', random(9000), ['travel'], { rollover: 'save', pocketId: trip.id }])
    const transactions = [salary(random(90000) + 1), ...Array.from({ length: random(9) }, () => {
      const [a, b] = [random(4000) + 1, random(4000) + 1]
      const [first, second] = [random(kinds.length), random(kinds.length)]
      const how = random(5)
      return how === 0 && first !== second ? money({ amount: a + b, category: kinds[first]!, parts: [{ category: kinds[first]!, amount: a }, { category: kinds[second]!, amount: b }] })
        : money({ amount: a, category: kinds[first]!, ...(how === 1 ? { account: 'meal_card', category: 'groceries' } : how === 2 ? { pocketId: trip.id } : {}) })
    })]
    const f = facts(transactions, Array.from({ length: random(4) }, () => bill(random(6) === 0 ? null : random(20000) + 1, kinds[random(kinds.length)]!)), Array.from({ length: random(4) }, () => putAside(random(5000) + 1, { pocketId: random(2) ? pocket.id : trip.id, kind: random(4) ? 'in' : 'out' })))
    const b = budgetOf(JAN, 'EUR', plan, f)
    const remaining = b.lines.reduce((sum, l) => sum + l.remaining, 0)
    expect(b.unallocated + remaining).toBe(b.spendable)
    expect(b.spendable).toBe(b.received - b.spent - b.setAside - b.committed)
    // Closing brings all of it, once: into the next month, or into savings that count there.
    const ended = budgetOf(JAN, 'EUR', plan, { ...f, open: [] }, false)
    const { budgetMoves, pocketMoves } = closeMonth(ended, proposeClosing(ended).parts, plan, FEB, NOW)
    const next = budgetOf(FEB, 'EUR', { ...plan, moves: [...plan.moves, ...budgetMoves] }, { transactions: [], open: [], savings: { pockets: [pocket, trip], moves: pocketMoves, spent: [] } })
    expect(next.carriedIn).toBe(Math.max(0, ended.spendable))
    expect(next.spendable + next.setAside).toBe(next.carriedIn)
    expect(next.unallocated + next.lines.reduce((sum, l) => sum + l.remaining, 0)).toBe(next.spendable)
  }
})
