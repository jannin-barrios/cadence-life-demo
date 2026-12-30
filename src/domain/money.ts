import { dateInParis, monthRange, type IsoDate } from './dates'
import type { Stamped } from './stamp'

/**
 * Amounts are whole numbers of the smallest unit people really use: cents for euros, pesos for pesos.
 * €12.50 is 1250. Decimals such as 0.1 + 0.2 are not exact in a computer, and whole numbers are.
 */
export const CURRENCIES = { EUR: { name: 'Euros', decimals: 2 }, COP: { name: 'Colombian pesos', decimals: 0 } } as const
export type Currency = keyof typeof CURRENCIES
export const CURRENCY_CODES = Object.keys(CURRENCIES) as Currency[]

export type TransactionKind = 'expense' | 'income'

/** Where the money was. A meal card can only buy food, so it is never mixed with money you can spend on anything. */
export const ACCOUNTS = { main: 'Main money', meal_card: 'Meal card' } as const
export type Account = keyof typeof ACCOUNTS

export const CARD_TOP_UP = 'card top-up'
/** Change these lists freely: any category name is accepted. */
export const MONEY_CATEGORIES: Record<TransactionKind, readonly string[]> = {
  expense: ['groceries', 'eating out', 'housing', 'transport', 'subscriptions', 'health', 'fun', 'shopping', 'learning', 'travel', 'other'],
  income: ['salary', 'family', 'freelance', 'gift', CARD_TOP_UP, 'other'],
}

/** Money that already moved. A plan or an expected salary is not a transaction. */
export type Transaction = Stamped & {
  id: string
  kind: TransactionKind // says the direction, so the amount is always positive
  amount: number
  currency: Currency
  category: string
  description: string
  date: IsoDate
  recordedAt: string // the exact moment you wrote it down, used to order a day

  // Set when this expense pays a scheduled payment: which one, and the due date it was for.
  scheduledId: string | null
  scheduledFor: IsoDate | null

  account: Account
  note: string
  /** The first day of a later month that this income is for. null = the month it arrived in. The date never changes for it. */
  forMonth: IsoDate | null
  tripId: string | null // the visit to the shop it paid for, if any. What a trip cost is never written anywhere else.
  pocketId: string | null // the savings pocket it was paid from. That money was put aside before, so it does not leave this month again
  /** What one expense was for, when it was for more than one thing. They add up to `amount`, which is still paid once. [] = only its category. */
  parts: Part[]
}
export type Part = { category: string; amount: number }

type Optional = 'account' | 'tripId' | 'note' | 'forMonth' | 'pocketId' | 'parts'
export type TransactionInput = Omit<Transaction, 'id' | 'stamp' | 'recordedAt' | 'scheduledId' | 'scheduledFor' | Optional> & Partial<Pick<Transaction, Optional>>
const noSchedule = { scheduledId: null, scheduledFor: null } as const

export const MAX_AMOUNT = 100_000_000_000

export const createTransaction = (input: TransactionInput, now: string): Transaction => ({
  account: 'main', tripId: null, pocketId: null, note: '', ...cleanTransaction(input, now), id: crypto.randomUUID(), recordedAt: now, ...noSchedule,
})
export const editTransaction = (transaction: Transaction, input: TransactionInput, now: string): Transaction => ({
  account: transaction.account, tripId: transaction.tripId, pocketId: transaction.pocketId, note: transaction.note, ...cleanTransaction({ parts: transaction.parts, account: transaction.account, ...input, forMonth: input.forMonth === undefined ? transaction.forMonth : input.forMonth }, now), id: transaction.id, stamp: transaction.stamp, recordedAt: transaction.recordedAt,
  ...(input.currency !== transaction.currency && (input.pocketId ?? transaction.pocketId) === transaction.pocketId ? { pocketId: null } : {}), // a pocket has one currency
  ...(keepsPaying(transaction, input) ? { scheduledId: transaction.scheduledId, scheduledFor: transaction.scheduledFor } : noSchedule),
})
/** Income cannot pay a bill, and pesos cannot pay one in euros. So either change opens it again. */
export const keepsPaying = (transaction: Transaction, { kind, currency }: Pick<TransactionInput, 'kind' | 'currency'>) => kind === transaction.kind && currency === transaction.currency
/** A visit to the shop is counted in euros, and only an expense pays for it. */
export const canPayForShopping = ({ kind, currency }: Pick<TransactionInput, 'kind' | 'currency'>) => kind === 'expense' && currency === 'EUR'
/** Savings pay for things. The meal card has its own money. */
export const canUsePocket = ({ kind, account = 'main' }: Pick<TransactionInput, 'kind' | 'account'>) => kind === 'expense' && account === 'main'
/** The expense stays. The scheduled payment it paid is open again. */
export const unlink = (transaction: Transaction): Transaction => ({ ...transaction, ...noSchedule })

function cleanTransaction(input: TransactionInput, now: string): TransactionInput & { forMonth: IsoDate | null; parts: Part[] } {
  if (!isAmount(input.amount)) throw new Error('Write an amount above zero.')
  if (input.category === '') throw new Error('Choose a category.')
  if (input.date > dateInParis(now)) throw new Error('This date is in the future. Record money once it has really moved.')
  if (input.account === 'meal_card' && input.currency !== 'EUR') throw new Error('The meal card pays in euros.')
  const parts = canSplit(input) ? input.parts ?? [] : []
  if (parts.length > 0) assertParts(input, parts)
  const forMonth = input.kind === 'income' && input.forMonth && input.forMonth > input.date ? input.forMonth : null
  return {
    ...input, parts, category: parts[0]?.category ?? input.category, description: input.description.trim(), ...(canPayForShopping(input) ? {} : { tripId: null }), ...(canUsePocket(input) ? {} : { pocketId: null }),
    ...(input.note === undefined ? {} : { note: input.note.trim() }), forMonth,
  }
}

/** The meal card only buys food, so there is nothing to split. */
export const canSplit = canUsePocket
function assertParts({ amount, currency }: Pick<TransactionInput, 'amount' | 'currency'>, parts: Part[]) {
  if (parts.length < 2 || new Set(parts.map((p) => p.category)).size < parts.length || parts.some((p) => p.category === '')) throw new Error('Split it between different categories.')
  if (!parts.every((p) => isAmount(p.amount))) throw new Error('Each part needs an amount above zero.')
  const difference = amount - parts.reduce((sum, p) => sum + p.amount, 0)
  if (difference !== 0) throw new Error(`The parts are ${formatMoney(Math.abs(difference), currency)} ${difference > 0 ? 'less' : 'more'} than the expense.`)
}
/** What an expense was for, whole or in parts. Every sum by category uses it, so a split one is never counted twice. */
export const partsOf = ({ category, amount, parts }: Pick<Transaction, 'category' | 'amount' | 'parts'>): Part[] => (parts.length > 0 ? parts : [{ category, amount }])

export const isAmount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_AMOUNT

/**
 * Reads what a person typed. "12,50" and "12.50" are the same euros, and "25.000" is twenty-five thousand pesos.
 * "1.200" euros could be a thousands separator or a slip, so it asks instead of guessing.
 */
export function parseAmount(typed: string, currency: Currency): number {
  const text = typed.replace(/\s/g, '')
  if (currency === 'COP') {
    if (/^\d+$/.test(text) || /^\d{1,3}(\.\d{3})+$/.test(text) || /^\d{1,3}(,\d{3})+$/.test(text)) return checked(Number(text.replace(/[.,]/g, '')))
    throw new Error('Write pesos without decimals, such as 25000 or 25.000.')
  }
  const match = /^(\d+|\d{1,3}(?:,\d{3})+(?=\.)|\d{1,3}(?:\.\d{3})+(?=,))(?:[.,](\d{1,2}))?$/.exec(text)
  if (!match) throw new Error('Write euros such as 12, 12,50 or 1200.')
  // Cents are built from the digits, never by multiplying a decimal.
  return checked(Number(match[1]!.replace(/[.,]/g, '')) * 100 + Number((match[2] ?? '').padEnd(2, '0')))
}

function checked(amount: number): number {
  if (!isAmount(amount)) throw new Error(amount > 0 ? 'This amount is too large.' : 'Write an amount above zero.')
  return amount
}

/** The amount as you would type it, for filling in a form. */
export const amountToText = (amount: number, currency: Currency) => {
  const { decimals } = CURRENCIES[currency]
  return (amount / 10 ** decimals).toFixed(decimals)
}

export function formatMoney(amount: number, currency: Currency): string {
  const { decimals } = CURRENCIES[currency]
  return new Intl.NumberFormat('en-GB', {
    style: 'currency', currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  }).format(amount / 10 ** decimals)
}

export type MoneySummary = {
  currency: Currency
  income: number
  expenses: number
  spending: { category: string; amount: number }[] // largest first
}

/** Money you can spend on anything. The meal card has its own summary. */
export const mainMoney = (transactions: Transaction[]) => transactions.filter((t) => t.account === 'main')

/** The first day of the month that money counts in. Only income can be for another month than its own. */
export const monthOf = (t: Pick<Transaction, 'date' | 'forMonth'>): IsoDate => t.forMonth ?? monthRange(t.date).from

/** The meal card pays for nothing else. */
export const FOOD_CATEGORIES: readonly string[] = ['groceries', 'eating out']
/** All the food you paid in euros, whatever paid for it. A statistic: the card's part was never in your main money, so it is not taken from there. */
/** What the meal card paid, by category. Its food counts here and never as money of the bank. */
export function cardByCategory(transactions: Transaction[]): [category: string, amount: number][] {
  const by = new Map<string, number>()
  for (const t of transactions) if (t.kind === 'expense' && t.account === 'meal_card') by.set(t.category, (by.get(t.category) ?? 0) + t.amount)
  return [...by].sort(([, a], [, b]) => b - a)
}
export function foodSpending(transactions: Transaction[]): { total: number; byCard: number } {
  const paid = transactions.filter((t) => t.kind === 'expense' && t.currency === 'EUR')
  const byCard = total(paid.filter((t) => t.account === 'meal_card'))
  const rest = paid.filter((t) => t.account !== 'meal_card').flatMap(partsOf).filter((p) => FOOD_CATEGORIES.includes(p.category))
  return { total: byCard + rest.reduce((sum, p) => sum + p.amount, 0), byCard }
}

/** The places you wrote before, the latest first, with the category each one had. */
export function placesOf(transactions: Transaction[], kind: TransactionKind): Map<string, string> {
  const places = new Map<string, string>()
  for (const t of [...transactions].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))) if (t.kind === kind && t.description !== '' && !places.has(t.description)) places.set(t.description, t.category)
  return places
}

/** One summary per currency. Euros and pesos are never added together, because that needs an exchange rate. */
export function summariseMoney(transactions: Transaction[]): MoneySummary[] {
  return CURRENCY_CODES.flatMap((currency) => {
    const inCurrency = transactions.filter((t) => t.currency === currency)
    if (inCurrency.length === 0) return []
    const expenses = inCurrency.filter((t) => t.kind === 'expense')
    const byCategory = new Map<string, number>()
    for (const { category, amount } of expenses.flatMap(partsOf)) byCategory.set(category, (byCategory.get(category) ?? 0) + amount)
    return [{
      currency,
      income: total(inCurrency.filter((t) => t.kind === 'income')),
      expenses: total(expenses),
      spending: [...byCategory].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
    }]
  })
}

const total = (transactions: Transaction[]) => transactions.reduce((sum, t) => sum + t.amount, 0)

/** Newest day first and, within a day, the last one you recorded first. */
export function groupByDay(transactions: Transaction[]): { date: IsoDate; transactions: Transaction[] }[] {
  const days = new Map<IsoDate, Transaction[]>()
  for (const t of transactions) days.set(t.date, [...(days.get(t.date) ?? []), t])
  return [...days]
    .map(([date, ofDay]) => ({ date, transactions: ofDay.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)) }))
    .sort((a, b) => b.date.localeCompare(a.date))
}
