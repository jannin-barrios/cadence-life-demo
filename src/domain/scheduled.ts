import { addDays, addMonths, daysUntil, monthRange, type IsoDate } from './dates'
import { CURRENCY_CODES, createTransaction, isAmount, mainMoney, monthOf, summariseMoney, type Currency, type MoneySummary, type Transaction, type TransactionInput, type TransactionKind } from './money'
import { NO_SAVINGS, savingsIn, type Savings } from './savings'
import type { Stamped } from './stamp'

export const FREQUENCIES = {
  once: 'Once', weekly: 'Every week', monthly: 'Every month', quarterly: 'Every 3 months', yearly: 'Every year',
} as const
export type Frequency = keyof typeof FREQUENCIES

/**
 * Money you expect to pay, such as rent on the 1st of each month, or to receive, such as a salary. It is a plan, never money that moved.
 * Its due dates are calculated. One is paid or received only when a real transaction points at it, so the same euro is never counted twice.
 */
export type ScheduledPayment = Stamped & {
  id: string
  name: string
  kind: TransactionKind
  amount: number | null // whole cents or pesos, like every amount. null = not known yet, which is not zero
  currency: Currency
  category: string
  /** Income of the end of a month that is meant for the next one. It keeps its own date and counts in the other month. */
  fundsNextMonth: boolean
  paidFrom: string // the account or pocket, in your own words. Cadence does not know its balance.
  frequency: Frequency
  firstDue: IsoDate // the later dates are counted from this one, so the 31st stays the 31st when a month has it
  endsOn: IsoDate | null
  pausedOn: IsoDate | null // nothing is due from this day until you resume it
  skippedDates: IsoDate[] // due dates you decided not to pay
  /** Due dates that wait for another day, and which one: { its own date: the new day }. It stays the same payment. */
  postponed: Record<IsoDate, IsoDate>
  remindDays: number | null // how many days before it stands out in the app. null = no reminder
}

type Optional = 'kind' | 'fundsNextMonth'
export type ScheduledInput = Omit<ScheduledPayment, 'id' | 'stamp' | 'pausedOn' | 'skippedDates' | 'postponed' | Optional> & Partial<Pick<ScheduledPayment, Optional>>

export const createScheduled = (input: ScheduledInput): ScheduledPayment => ({
  kind: 'expense', fundsNextMonth: false, ...cleanScheduled(input), id: crypto.randomUUID(), pausedOn: null, skippedDates: [], postponed: {},
})

/**
 * The form shows the next due date, not the first one. If neither it nor the frequency changed, the original first date stays,
 * because a payment on the 31st shows as the 28th in February and must return to the 31st in March.
 * Once something paid it, its currency is a fact: euros that were paid cannot turn into pesos.
 */
export function editScheduled(payment: ScheduledPayment, input: ScheduledInput, shownDue: IsoDate, paid: Transaction[] = []): ScheduledPayment {
  if (input.currency !== payment.currency && wasPaid(payment, paid)) throw new Error(`This was already paid in ${payment.currency}. End it, and schedule a new one in ${input.currency}.`)
  if (input.kind !== undefined && input.kind !== payment.kind && wasPaid(payment, paid)) throw new Error('This was already recorded, so it cannot change between payment and income. End it, and schedule a new one.')
  const sameDates = input.firstDue === shownDue && input.frequency === payment.frequency
  return { ...payment, ...cleanScheduled(input), firstDue: sameDates ? payment.firstDue : input.firstDue }
}

export const wasPaid = (payment: ScheduledPayment, paid: Transaction[]) => paid.some((t) => t.scheduledId === payment.id)

function cleanScheduled(input: ScheduledInput): ScheduledInput {
  const isIncome = input.kind === 'income'
  const name = input.name.trim()
  if (name === '') throw new Error('Give it a name.')
  if (input.amount !== null && !isAmount(input.amount)) throw new Error('Write an amount above zero.')
  if (input.category === '') throw new Error('Choose a category.')
  if (input.endsOn !== null && input.endsOn < input.firstDue) throw new Error('The last day is before the due date.')
  return { ...input, name, paidFrom: input.paidFrom.trim(), ...(input.kind === undefined ? {} : { fundsNextMonth: isIncome && input.fundsNextMonth === true }) }
}

/** Every date it is due between two days, paid or not. Skipped and paused dates are left out. */
export function dueDates(payment: ScheduledPayment, from: IsoDate, to: IsoDate): IsoDate[] {
  const dates: IsoDate[] = []
  for (let n = 0; ; n++) {
    const date = dueNumber(payment, n)
    if (date === null || date > to || (payment.endsOn !== null && date > payment.endsOn)) return dates
    if (payment.pausedOn !== null && date >= payment.pausedOn) return dates
    if (date >= from && !payment.skippedDates.includes(date)) dates.push(date)
  }
}

function dueNumber({ firstDue, frequency }: ScheduledPayment, n: number): IsoDate | null {
  switch (frequency) {
    case 'once': return n === 0 ? firstDue : null
    case 'weekly': return addDays(firstDue, 7 * n)
    case 'monthly': return addMonths(firstDue, n)
    case 'quarterly': return addMonths(firstDue, 3 * n)
    case 'yearly': return addMonths(firstDue, 12 * n)
  }
}

export type DueStatus = 'paid' | 'overdue' | 'due' | 'upcoming'
/** `date` = the day it is due now. `forDate` = its own due date, when you moved it to that day. */
export type Due = { payment: ScheduledPayment; date: IsoDate; status: Exclude<DueStatus, 'paid'>; forDate?: IsoDate }
type OneDue = Pick<Due, 'payment' | 'date' | 'forDate'>
/** Which of its due dates this is, whatever day it waits for. */
export const ownDate = ({ date, forDate }: Pick<Due, 'date' | 'forDate'>): IsoDate => forDate ?? date

const isPaid = (payment: ScheduledPayment, date: IsoDate, paid: Transaction[]) =>
  paid.some((t) => t.scheduledId === payment.id && t.scheduledFor === date)

/** What is not paid yet, up to a day. The oldest comes first. */
export function unpaid(payments: ScheduledPayment[], paid: Transaction[], today: IsoDate, to: IsoDate): Due[] {
  return payments
    .flatMap((payment) => dueDates(payment, payment.firstDue, to)
      .filter((own) => !isPaid(payment, own, paid))
      .map((own): Due => {
        const date = payment.postponed[own] ?? own
        return { payment, date, status: date < today ? 'overdue' : date === today ? 'due' : 'upcoming', ...(date === own ? {} : { forDate: own }) }
      })
      .filter(({ date }) => date <= to))
    .sort((a, b) => a.date.localeCompare(b.date) || a.payment.name.localeCompare(b.payment.name))
}

/** The one to pay first. null when it is paused, finished, or has nothing left to pay. */
export function nextDue(payment: ScheduledPayment, paid: Transaction[], today: IsoDate): Due | null {
  const start = payment.firstDue > today ? payment.firstDue : today
  return unpaid([payment], paid, today, addMonths(start, 25))[0] ?? null // two years, so a yearly payment is always found
}

/** Whether it should stand out today: late, due, or within the reminder you chose. */
export const needsAttention = ({ payment, date, status }: Due, today: IsoDate): boolean =>
  status !== 'upcoming' || (payment.remindDays !== null && daysUntil(date, today) <= payment.remindDays)

/** The first day of the month that a due date counts in. */
export const monthOfDue = (due: OneDue): IsoDate => monthRange(due.payment.fundsNextMonth ? addMonths(monthRange(ownDate(due)).from, 1) : due.date).from

/** The transaction that proves it was paid or received. You confirm it: Cadence never moves money. */
export const pay = (due: OneDue, input: TransactionInput, now: string): Transaction =>
  link(createTransaction(input, now), due)

/** Uses one you had already recorded, instead of adding a second one. */
export function link(transaction: Transaction, due: OneDue): Transaction {
  const { payment } = due
  if (transaction.kind !== payment.kind || transaction.currency !== payment.currency) throw new Error(payment.kind === 'income' ? 'Choose income in the same currency.' : 'Choose an expense in the same currency.')
  if (transaction.scheduledId !== null) throw new Error(payment.kind === 'income' ? 'This income already belongs to another scheduled one.' : 'This expense already pays another scheduled payment.')
  return { ...transaction, scheduledId: payment.id, scheduledFor: ownDate(due), ...(payment.kind === 'income' ? { forMonth: later(monthOfDue(due), transaction.date) } : {}) }
}

/** What arrives late counts when it arrived, so only a month that has not started yet is kept. */
const later = (month: IsoDate, date: IsoDate) => (month > date ? month : null)

export const skipDue = (payment: ScheduledPayment, date: IsoDate): ScheduledPayment => ({ ...payment, skippedDates: [...payment.skippedDates, date].sort() })
export const unskipDue = (payment: ScheduledPayment, date: IsoDate): ScheduledPayment => ({ ...payment, skippedDates: payment.skippedDates.filter((d) => d !== date) })

/** It was not paid yet, and waits for another day. It is still the same due date, so it is paid once. */
export function postpone(due: OneDue, to: IsoDate, today: IsoDate): ScheduledPayment {
  if (to <= ownDate(due) || to < today) throw new Error('Choose a later day.')
  return { ...due.payment, postponed: { ...due.payment.postponed, [ownDate(due)]: to } }
}
/** Back on the day that it had before you moved it. */
export function putBack(payment: ScheduledPayment, own: IsoDate, before: IsoDate | undefined): ScheduledPayment {
  const { [own]: _, ...rest } = payment.postponed
  return { ...payment, postponed: before === undefined || before === own ? rest : { ...rest, [own]: before } }
}

export const pause = (payment: ScheduledPayment, today: IsoDate): ScheduledPayment => ({ ...payment, pausedOn: today })

/** Dates that passed while it was paused were never expected, so they do not come back as overdue. */
export function resume(payment: ScheduledPayment, today: IsoDate): ScheduledPayment {
  if (payment.pausedOn === null) return payment
  const active = { ...payment, pausedOn: null }
  const missed = dueDates(active, payment.pausedOn, addDays(today, -1))
  return { ...active, skippedDates: [...payment.skippedDates, ...missed].sort() }
}

/** Ends it from today. Returns null if it was never due, so it can simply be deleted. What is already overdue stays until you decide. */
export function endScheduled(payment: ScheduledPayment, today: IsoDate): ScheduledPayment | null {
  return payment.firstDue >= today ? null : { ...payment, endsOn: addDays(today, -1) }
}

export type Outlook = {
  currency: Currency
  /** Income that counts in this month. `arrivedBefore` is the part of it that came in an earlier one. */
  received: number
  arrivedBefore: number
  /** Income that came this month and is for a later one. It is not in `received`. */
  keptForLater: number
  spent: number
  /** Planned money, apart from what is confirmed. The ones without an amount are only counted, because unknown is not zero. */
  stillToPay: number
  stillToReceive: number
  withoutAmount: number
  /** Put aside in pockets this month, minus what you took back. Below zero when you took back more. */
  setAside: number
  /** The part of `spent` that savings paid. It was put aside before, so it is not taken from `left` again. */
  fromSavings: number
  /** Received, minus spent from this month's money, minus put aside, minus still to pay. It is not a bank balance: it only knows what you recorded. */
  left: number
  spending: MoneySummary['spending'] // the parts of `spent`, so they always add up to it
}

/**
 * A month with its plan beside it. Planned money has its own numbers and is never added to what was received or spent.
 * @param transactions those dated in the month, and the income that is for it
 * @param open what is not confirmed yet. What is late still has to be paid, or to arrive, so it counts in the month that `isNow` until you settle it.
 */
export function monthOutlook(transactions: Transaction[], open: Due[], month: IsoDate, isNow = true, savings: Savings = NO_SAVINGS): Outlook[] {
  const { from, to } = monthRange(month)
  const main = mainMoney(transactions)
  const isDated = (t: Transaction) => t.date >= from && t.date <= to
  const summaries = summariseMoney(main.filter((t) => (t.kind === 'expense' ? isDated(t) : monthOf(t) === from)))
  const sum = (amounts: (number | null)[]) => amounts.reduce<number>((total, amount) => total + (amount ?? 0), 0)
  return CURRENCY_CODES.flatMap((currency) => {
    const summary = summaries.find((s) => s.currency === currency)
    const income = main.filter((t) => t.kind === 'income' && t.currency === currency)
    const mine = open.filter((due) => due.payment.currency === currency)
    const toPay = mine.filter(({ payment, date }) => payment.kind === 'expense' && date <= to && (isNow || date >= from))
    const toReceive = mine.filter((due) => due.payment.kind === 'income' && (monthOfDue(due) === from || (isNow && monthOfDue(due) < from)))
    const keptForLater = sum(income.filter((t) => isDated(t) && monthOf(t) > from).map((t) => t.amount))
    const setAside = savingsIn(savings, currency, from, to)
    const fromSavings = sum(main.filter((t) => t.kind === 'expense' && t.currency === currency && t.pocketId !== null && isDated(t)).map((t) => t.amount))
    if (!summary && toPay.length + toReceive.length + keptForLater === 0 && setAside === 0) return []
    const [received, spent, stillToPay] = [summary?.income ?? 0, summary?.expenses ?? 0, sum(toPay.map((due) => due.payment.amount))]
    return [{
      currency, received, spent, stillToPay, keptForLater, setAside, fromSavings,
      arrivedBefore: sum(income.filter((t) => t.date < from && monthOf(t) === from).map((t) => t.amount)),
      stillToReceive: sum(toReceive.map((due) => due.payment.amount)),
      withoutAmount: [...toPay, ...toReceive].filter((due) => due.payment.amount === null).length,
      left: received - (spent - fromSavings) - setAside - stillToPay, spending: summary?.spending ?? [],
    }]
  })
}
