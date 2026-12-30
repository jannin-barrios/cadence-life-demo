import { addMonths, monthRange, type IsoDate } from './dates'
import { CURRENCY_CODES, formatMoney, isAmount, partsOf, type Currency, type Transaction } from './money'
import { assertHeld, createMove, createPocket, type Pocket, type PocketMove, type Savings } from './savings'
import { idFrom } from './sameOne'
import { monthOutlook, type Due } from './scheduled'
import type { Stamped } from './stamp'

/**
 * A budget says what your money is for. It is never money itself: nothing here is income, an expense or a bank balance.
 * What was received, spent, put aside and still has to be paid is read from the records that already say it.
 */
export type BudgetCategory = Stamped & {
  id: string
  name: string
  currency: Currency
  kind: 'spending' | 'savings'
  /** The kinds of expense that count here. One kind counts in one place only. */
  covers: string[]
  /** For savings: the pocket whose contributions count. For spending: where the rest of a month goes when `rollover` is 'save'. */
  pocketId: string | null
  /** What you would like to do with what is left when a month ends. Nothing happens until you confirm it. */
  rollover: Rollover
  position: number
  endsOn: IsoDate | null // the first month it is no longer part of. Earlier months keep it
}
export const ROLLOVERS = {
  release: 'Goes back to money without a purpose',
  keep: 'Stays here for the next month',
  save: 'Goes to savings',
} as const
export type Rollover = keyof typeof ROLLOVERS

/**
 * One decision. What a category has in a month is the sum of these, so a change never hides the one before it.
 * `allocate`: between two categories, or between one and the money without a purpose (null).
 * `carry`: what an earlier month left, brought into this one when you closed it.
 */
export type BudgetMove = Stamped & {
  id: string
  month: IsoDate // its first day
  currency: Currency
  kind: 'allocate' | 'carry'
  fromId: string | null
  toId: string | null
  amount: number
  recordedAt: string
}
export type BudgetPlan = { categories: BudgetCategory[]; moves: BudgetMove[] }
export const NO_BUDGET: BudgetPlan = { categories: [], moves: [] }

export type CategoryInput = Omit<BudgetCategory, 'id' | 'stamp' | 'position' | 'endsOn'>
function cleanCategory(input: CategoryInput, others: BudgetCategory[]): CategoryInput {
  const name = input.name.trim()
  if (name === '') throw new Error('Give the category a name.')
  if (others.some((c) => c.currency === input.currency && c.name.toLowerCase() === name.toLowerCase())) throw new Error(`There is already a category called ${name}.`)
  if (input.kind === 'savings') return { ...input, name, covers: [], rollover: input.rollover === 'save' ? 'release' : input.rollover }
  const covers = [...new Set(input.covers.map((c) => c.trim().toLowerCase()).filter((c) => c !== ''))]
  if (covers.length === 0) throw new Error('Choose at least one kind of spending that counts here.')
  const taken = others.find((c) => c.currency === input.currency && c.covers.some((k) => covers.includes(k)))
  if (taken) throw new Error(`${capital(taken.covers.find((k) => covers.includes(k))!)} already counts in ${taken.name}.`)
  if (input.rollover === 'save' && input.pocketId === null) throw new Error('Choose the pocket that gets what is left.')
  return { ...input, name, covers, pocketId: input.rollover === 'save' ? input.pocketId : null }
}
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const isUsed = (c: BudgetCategory, month: IsoDate) => c.endsOn === null || c.endsOn > month
/** The ones of a month, in your order. */
export const categoriesOf = ({ categories }: BudgetPlan, month: IsoDate, currency?: Currency) =>
  categories.filter((c) => isUsed(c, month) && (currency === undefined || c.currency === currency)).sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))

export const createCategory = (input: CategoryInput, plan: BudgetPlan, month: IsoDate): BudgetCategory =>
  ({ ...cleanCategory(input, categoriesOf(plan, month)), id: crypto.randomUUID(), position: Math.max(-1, ...plan.categories.map((c) => c.position)) + 1, endsOn: null })
export function editCategory(category: BudgetCategory, input: CategoryInput, plan: BudgetPlan, month: IsoDate): BudgetCategory {
  if ((input.currency !== category.currency || input.kind !== category.kind) && plan.moves.some((m) => m.fromId === category.id || m.toId === category.id)) throw new Error('It already has money of this currency. Add another category instead.')
  return { ...category, ...cleanCategory(input, categoriesOf(plan, month).filter((c) => c.id !== category.id)) }
}

const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0)
export const allocatedTo = (id: string, moves: BudgetMove[], month: IsoDate) =>
  sum(moves.filter((m) => m.month === month).map((m) => (m.toId === id ? m.amount : 0) - (m.fromId === id ? m.amount : 0)))

/**
 * Leaves a budget from a month on. Its earlier months stay as they were, and what it still had goes back, in writing.
 * One that never had anything is simply removed.
 */
export function endCategory(category: BudgetCategory, plan: BudgetPlan, month: IsoDate, now: string): { save: BudgetCategory[]; moves: BudgetMove[]; remove: BudgetCategory[] } {
  const mine = plan.moves.filter((m) => m.fromId === category.id || m.toId === category.id)
  if (mine.length === 0) return { save: [], moves: [], remove: [category] }
  const months = [...new Set(mine.map((m) => m.month).filter((m) => m >= month))]
  const back = months.map((m) => ({ m, amount: allocatedTo(category.id, plan.moves, m) })).filter(({ amount }) => amount > 0)
  return { save: [{ ...category, endsOn: month }], remove: [], moves: back.map(({ m, amount }) => reallocate({ month: m, currency: category.currency, fromId: category.id, toId: null, amount }, plan, now, idFrom('budget end', category.id, m))) }
}

/** Gives money another purpose. Nothing is received or spent by it. */
export function reallocate(input: Pick<BudgetMove, 'month' | 'currency' | 'fromId' | 'toId' | 'amount'>, plan: BudgetPlan, now: string, id: string = crypto.randomUUID()): BudgetMove {
  if (!isAmount(input.amount)) throw new Error('Write an amount above zero.')
  if (input.fromId === input.toId) throw new Error('Choose two different places.')
  for (const id of [input.fromId, input.toId]) if (id !== null && plan.categories.find((c) => c.id === id)?.currency !== input.currency) throw new Error('Euros and pesos have separate budgets.')
  const month = monthRange(input.month).from
  if (input.fromId !== null) {
    const has = allocatedTo(input.fromId, plan.moves, month)
    if (input.amount > has) throw new Error(`${plan.categories.find((c) => c.id === input.fromId)!.name} has only ${formatMoney(has, input.currency)} this month.`)
  }
  return { ...input, month, kind: 'allocate', id, recordedAt: now }
}
/** Sets what a category has in a month. The difference comes from, or goes back to, the money without a purpose. null = nothing changes. */
export function allocate(category: BudgetCategory, amount: number, month: IsoDate, plan: BudgetPlan, now: string): BudgetMove | null {
  const { from } = monthRange(month)
  const change = amount - allocatedTo(category.id, plan.moves, from)
  if (change === 0) return null
  // It is a difference with what you saw, so it is only right once: from the same movements comes the same id.
  const seen = plan.moves.filter((m) => m.month === from && (m.fromId === category.id || m.toId === category.id)).map((m) => m.id).sort()
  return reallocate({ month, currency: category.currency, fromId: change < 0 ? category.id : null, toId: change < 0 ? null : category.id, amount: Math.abs(change) }, plan, now, idFrom('budget set', from, category.id, ...seen))
}
/** Whether a decision can be taken back: what it gave may already be somewhere else. */
export const canUndo = (move: BudgetMove, plan: BudgetPlan) =>
  move.kind === 'allocate' && (move.toId === null || allocatedTo(move.toId, plan.moves, move.month) >= move.amount) && [move.fromId, move.toId].every((id) => id === null || plan.categories.some((c) => c.id === id && isUsed(c, move.month)))

/** The amounts of the month before, for the categories that have none yet. You see them before they are saved. */
export function likeLastMonth(month: IsoDate, currency: Currency, plan: BudgetPlan, now: string): BudgetMove[] {
  const before = addMonths(month, -1)
  return categoriesOf(plan, month, currency).flatMap((c) => {
    // What was carried into it was not its usual amount.
    const usual = sum(plan.moves.filter((m) => m.month === before && m.kind === 'allocate').map((m) => (m.toId === c.id ? m.amount : 0) - (m.fromId === c.id ? m.amount : 0)))
    return usual > 0 && !plan.moves.some((m) => m.month === month && m.kind === 'allocate' && (m.toId === c.id || m.fromId === c.id)) ? [reallocate({ month, currency, fromId: null, toId: c.id, amount: usual }, plan, now, idFrom('budget copy', month, currency, c.id))] : []
  })
}

export type Line = {
  category: BudgetCategory
  allocated: number
  carried: number // the part of it that an earlier month left
  actual: number // spent from this month's money, or put aside
  committed: number // planned payments that are not paid yet
  unknown: number // how many of those have no amount
  remaining: number // allocated, minus actual, minus committed. Below zero = over
  byCard: number // bought with the meal card. Food, but not money of the bank, so it takes nothing from here
  fromSavings: number // paid from a pocket. That money left an earlier budget already
}
export type Budget = {
  currency: Currency
  month: IsoDate
  lines: Line[]
  received: number // income that really came and counts in this month
  planned: number // income that is expected. It is never part of anything below
  carriedIn: number
  spent: number // from this month's money
  setAside: number
  committed: number
  unknown: number
  allocated: number
  /** Money that arrived and has no purpose yet. Below zero = you gave out more than you have received. */
  unallocated: number
  /** What you could really spend now: received and carried in, minus spent, put aside and promised. Not a bank balance. */
  spendable: number
  /** Spent or promised in kinds that no category counts, and savings without one. They come out of the money without a purpose. */
  outside: { kind: string; actual: number; committed: number }[]
  outsideSavings: number
  isClosed: boolean // what it left was already brought into the next month
}

export type Facts = { transactions: Transaction[]; open: Due[]; savings: Savings }

/** One month in one currency. It always adds up: spendable = unallocated + everything that remains in the categories. */
export function budgetOf(month: IsoDate, currency: Currency, plan: BudgetPlan, { transactions, open, savings }: Facts, isNow = true): Budget {
  const { from, to } = monthRange(month)
  const outlook = monthOutlook(transactions, open, from, isNow, savings).find((o) => o.currency === currency)
  const moves = plan.moves.filter((m) => m.month === from && m.currency === currency)
  const spending = transactions.filter((t) => t.kind === 'expense' && t.currency === currency && t.date >= from && t.date <= to)
    .flatMap((t) => partsOf(t).map((part) => ({ ...part, t })))
  const promised = open.filter(({ payment, date }) => payment.kind === 'expense' && payment.currency === currency && date <= to && (isNow || date >= from))
  const known = (dues: Due[]) => sum(dues.map((d) => d.payment.amount ?? 0))
  const mine = savings.moves.filter((m) => m.date >= from && m.date <= to && savings.pockets.some((p) => p.id === m.pocketId && p.currency === currency))
  const putAside = (list: PocketMove[]) => sum(list.map((m) => (m.kind === 'in' ? m.amount : -m.amount)))

  const categories = categoriesOf(plan, from, currency)
  const lines = categories.map((category): Line => {
    const here = spending.filter((s) => category.covers.includes(s.category))
    const dues = promised.filter((d) => category.covers.includes(d.payment.category))
    const allocated = allocatedTo(category.id, moves, from)
    const actual = category.kind === 'savings' ? putAside(mine.filter((m) => m.pocketId === category.pocketId)) : sum(here.filter(({ t }) => t.account === 'main' && t.pocketId === null).map((s) => s.amount))
    const committed = known(dues)
    return {
      category, allocated, actual, committed, remaining: allocated - actual - committed,
      carried: sum(moves.filter((m) => m.kind === 'carry' && m.toId === category.id).map((m) => m.amount)),
      unknown: dues.filter((d) => d.payment.amount === null).length,
      byCard: sum(here.filter(({ t }) => t.account === 'meal_card').map((s) => s.amount)),
      fromSavings: sum(here.filter(({ t }) => t.pocketId !== null).map((s) => s.amount)),
    }
  })
  const covered = new Set(categories.flatMap((c) => c.covers))
  const free = spending.filter(({ t, category }) => t.account === 'main' && t.pocketId === null && !covered.has(category))
  const freeDues = promised.filter((d) => !covered.has(d.payment.category))
  const outside = [...new Set([...free.map((s) => s.category), ...freeDues.map((d) => d.payment.category)])]
    .map((kind) => ({ kind, actual: sum(free.filter((s) => s.category === kind).map((s) => s.amount)), committed: known(freeDues.filter((d) => d.payment.category === kind)) }))
    .sort((a, b) => b.actual + b.committed - a.actual - a.committed)
  const outsideSavings = putAside(mine.filter((m) => !categories.some((c) => c.kind === 'savings' && c.pocketId === m.pocketId)))
  const carriedIn = sum(moves.filter((m) => m.kind === 'carry').map((m) => m.amount))
  const allocated = sum(lines.map((l) => l.allocated))
  const received = outlook?.received ?? 0
  return {
    currency, month: from, lines, received, planned: outlook?.stillToReceive ?? 0, carriedIn, spent: (outlook?.spent ?? 0) - (outlook?.fromSavings ?? 0), setAside: outlook?.setAside ?? 0,
    committed: outlook?.stillToPay ?? 0, unknown: promised.filter((d) => d.payment.amount === null).length, allocated, outside, outsideSavings,
    unallocated: received + carriedIn - allocated - outsideSavings - sum(outside.map((o) => o.actual + o.committed)),
    spendable: (outlook?.left ?? 0) + carriedIn,
    isClosed: plan.moves.some((m) => m.kind === 'carry' && m.month === addMonths(from, 1) && m.currency === currency),
  }
}

/** The currencies with something to say in a month. */
export const budgetsOf = (month: IsoDate, plan: BudgetPlan, facts: Facts, isNow = true): Budget[] => CURRENCY_CODES.map((currency) => budgetOf(month, currency, plan, facts, isNow))
  .filter((b) => b.lines.length > 0 || b.received + b.planned + b.spent + b.committed + b.carriedIn > 0 || b.setAside !== 0 || b.unknown > 0)

/** What a finished month leaves, and where each part would go by your own rules. It is a proposal: you can change every amount. */
export type Closing = { leftover: number; parts: { category: BudgetCategory; how: 'keep' | 'save'; amount: number }[]; isShort: boolean }
export function proposeClosing(budget: Budget): Closing {
  let money = Math.max(0, budget.spendable)
  const leftover = money
  let isShort = false
  const parts = budget.lines.flatMap(({ category, remaining }) => {
    if (remaining <= 0 || category.rollover === 'release') return []
    // Another category may have spent it. Only money that is really there can go on.
    const amount = Math.min(remaining, money)
    if (amount < remaining) isShort = true
    money -= amount
    return [{ category, how: category.rollover, amount }]
  })
  return { leftover, parts, isShort }
}

const carry = (month: IsoDate, currency: Currency, toId: string | null, amount: number, now: string, owner: string): BudgetMove => ({ id: idFrom('budget carry', owner, month, currency, toId ?? ''), month, currency, kind: 'carry', fromId: null, toId, amount, recordedAt: now })
/**
 * Brings what a month left into the next one, once. Savings get a real movement, dated on the day you confirm it.
 * There is one closing for each month and currency, so two tabs cannot bring the same money twice.
 */
export function closeMonth(budget: Budget, parts: Closing['parts'], plan: BudgetPlan, today: IsoDate, now: string): { budgetMoves: BudgetMove[]; pocketMoves: PocketMove[] } {
  const { currency, month } = budget
  const next = addMonths(month, 1)
  if (budget.isClosed) throw new Error('This month was already closed.')
  if (today < next) throw new Error('This month has not ended yet.')
  if (parts.some((p) => !Number.isInteger(p.amount) || p.amount < 0)) throw new Error('Write amounts of zero or more.')
  const leftover = Math.max(0, budget.spendable)
  const used = sum(parts.map((p) => p.amount))
  if (used > leftover) throw new Error(`That is ${formatMoney(used - leftover, currency)} more than the month left.`)
  const to = new Map<string, number>() // one line for each place, also when two categories save in the same one
  let free = leftover - used
  const pocketMoves: PocketMove[] = []
  const owner = plan.categories.map((c) => c.id).sort()[0] ?? '' // ids are unique, so they begin with something of yours
  for (const { category, how, amount } of parts.filter((p) => p.amount > 0)) {
    const isStill = isUsed(category, next)
    if (how === 'keep') { if (isStill) to.set(category.id, (to.get(category.id) ?? 0) + amount); else free += amount; continue }
    pocketMoves.push({ ...createMove({ pocketId: category.pocketId!, kind: 'in', amount, date: today, note: `Left from ${category.name}` }, now), id: idFrom('budget saved', month, category.id) })
    const saver = categoriesOf(plan, next, currency).find((c) => c.kind === 'savings' && c.pocketId === category.pocketId)
    if (saver && monthRange(today).from === next) to.set(saver.id, (to.get(saver.id) ?? 0) + amount)
    else free += amount
  }
  // The line of the money without a purpose is always written, also with zero: it says that the month was closed.
  return { pocketMoves, budgetMoves: [carry(next, currency, null, free, now, owner), ...[...to].map(([id, amount]) => carry(next, currency, id, amount, now, owner))] }
}
/**
 * Opens it again: what it brought is taken out, and also what it put into savings, which was written in the same moment.
 * Otherwise closing it a second time would save the same money twice. It is refused when a pocket has already spent it.
 */
export function reopen(month: IsoDate, currency: Currency, plan: BudgetPlan, savings: Savings): { budgetMoves: BudgetMove[]; pocketMoves: PocketMove[] } {
  const budgetMoves = plan.moves.filter((m) => m.kind === 'carry' && m.month === addMonths(month, 1) && m.currency === currency)
  const at = budgetMoves[0] && Date.parse(budgetMoves[0].recordedAt)
  const own = new Set(savings.pockets.filter((p) => p.currency === currency).map((p) => p.id))
  const pocketMoves = savings.moves.filter((m) => m.kind === 'in' && own.has(m.pocketId) && Date.parse(m.recordedAt) === at)
  const left = { ...savings, moves: savings.moves.filter((m) => !pocketMoves.includes(m)) }
  for (const id of new Set(pocketMoves.map((m) => m.pocketId))) assertHeld(id, left)
  return { budgetMoves, pocketMoves }
}

/** A first budget, to change as you like. A saver gets a pocket with its name: an empty one, because a name is not money. */
export const STARTERS: { name: string; covers: string[]; rollover: Rollover; saves?: true }[] = [
  { name: 'Housing / Rent', covers: ['housing', 'rent'], rollover: 'release' },
  { name: 'Subscriptions', covers: ['subscriptions'], rollover: 'release' },
  { name: 'Transport', covers: ['transport'], rollover: 'release' },
  { name: 'Groceries / Food', covers: ['groceries', 'eating out'], rollover: 'release' },
  { name: 'Dance / Classes', covers: ['dance'], rollover: 'keep' },
  { name: 'Personal care', covers: ['personal care', 'health'], rollover: 'release' },
  { name: 'Leisure / Social', covers: ['fun'], rollover: 'release' },
  { name: 'Emergency fund', covers: [], rollover: 'release', saves: true },
  { name: 'Travel savings', covers: [], rollover: 'release', saves: true },
  { name: 'Other', covers: ['other', 'shopping', 'learning', 'travel'], rollover: 'release' },
]
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/**
 * The usual categories, and for this month the amounts that your planned payments already say. Nothing is guessed: a category without a known
 * payment stays without an amount, and a category or a pocket that you already have is used and not made again.
 */
export function firstBudget(plan: BudgetPlan, pockets: Pocket[], open: Due[], month: IsoDate, now: string): { pockets: Pocket[]; budgetCategories: BudgetCategory[]; budgetMoves: BudgetMove[] } {
  const [added, newPockets]: [BudgetCategory[], Pocket[]] = [[], []]
  for (const { name, covers, rollover, saves } of STARTERS) {
    const all = { ...plan, categories: [...plan.categories, ...added] }
    const existing = categoriesOf(all, month, 'EUR')
    const free = covers.filter((kind) => !existing.some((c) => c.covers.includes(kind)))
    if (existing.some((c) => same(c.name, name)) || (!saves && free.length === 0)) continue
    let pocketId: string | null = null
    if (saves) {
      const pocket = pockets.find((p) => p.currency === 'EUR' && same(p.name, name)) ?? createPocket({ name, target: null, note: '' }, 'EUR')
      if (existing.some((c) => c.pocketId === pocket.id)) continue
      if (!pockets.includes(pocket)) newPockets.push(pocket)
      pocketId = pocket.id
    }
    added.push(createCategory({ name, covers: free, rollover, currency: 'EUR', kind: saves ? 'savings' : 'spending', pocketId }, all, month))
  }
  const whole = { ...plan, categories: [...plan.categories, ...added] }
  return { pockets: newPockets, budgetCategories: added, budgetMoves: fromPayments(month, 'EUR', whole, open, now) }
}
/** What the planned payments of a month ask for, in each category that has no amount yet. It is a purpose for money: nothing is paid by it. */
export function fromPayments(month: IsoDate, currency: Currency, plan: BudgetPlan, open: Due[], now: string): BudgetMove[] {
  const { from, to } = monthRange(month)
  return categoriesOf(plan, from, currency).flatMap((c) => {
    const amount = sum(open.filter(({ payment: p, date }) => p.kind === 'expense' && p.currency === currency && c.covers.includes(p.category) && date >= from && date <= to).map((d) => d.payment.amount ?? 0))
    return amount > 0 && !plan.moves.some((m) => m.month === from && (m.toId === c.id || m.fromId === c.id)) ? [reallocate({ month: from, currency, fromId: null, toId: c.id, amount }, plan, now)] : []
  })
}
/** Kinds of expense that your categories know, besides the usual ones. */
export const ownKinds = ({ categories }: BudgetPlan) => [...new Set(categories.filter((c) => c.endsOn === null).flatMap((c) => c.covers))]
