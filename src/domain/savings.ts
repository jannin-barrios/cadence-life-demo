import { dateInParis, type IsoDate } from './dates'
import { formatMoney, isAmount, type Currency, type Transaction } from './money'
import type { Stamped } from './stamp'

/** Money kept apart for one thing, such as a trip or an emergency. Its budget is a wish: only a movement says that something was saved. */
export type Pocket = Stamped & {
  id: string
  name: string
  currency: Currency // it stays, because what is inside has it
  target: number | null // the budget. null = not decided yet
  note: string
}

/** Money you really put aside, or took back. What you pay from a pocket is an ordinary expense that says so, never one of these. */
export type PocketMove = Stamped & { id: string; pocketId: string; kind: 'in' | 'out'; amount: number; date: IsoDate; recordedAt: string; note: string }

/** `spent` = every expense that was paid from a pocket. */
export type Savings = { pockets: Pocket[]; moves: PocketMove[]; spent: Transaction[] }
export const NO_SAVINGS: Savings = { pockets: [], moves: [], spent: [] }

export type PocketInput = Pick<Pocket, 'name' | 'target' | 'note'>
function cleanPocket(input: PocketInput): PocketInput {
  const name = input.name.trim()
  if (name === '') throw new Error('Give the pocket a name.')
  if (input.target !== null && !isAmount(input.target)) throw new Error('Write an amount above zero.')
  return { name, target: input.target, note: input.note.trim() }
}
export const createPocket = (input: PocketInput, currency: Currency): Pocket => ({ ...cleanPocket(input), currency, id: crypto.randomUUID() })
export const editPocket = (pocket: Pocket, input: PocketInput): Pocket => ({ ...pocket, ...cleanPocket(input) })

export function createMove(input: Pick<PocketMove, 'pocketId' | 'kind' | 'amount' | 'date' | 'note'>, now: string): PocketMove {
  if (!isAmount(input.amount)) throw new Error('Write an amount above zero.')
  if (input.date > dateInParis(now)) throw new Error('This date is in the future. Record money once it has really moved.')
  return { ...input, note: input.note.trim(), id: crypto.randomUUID(), recordedAt: now }
}

export type PocketState = {
  saved: number // put aside, minus what you took back. Paying for the thing itself does not lower it
  spent: number
  held: number // what is still inside
  toGo: number | null // null = no budget to compare with
}
const total = (items: { amount: number }[]) => items.reduce((sum, item) => sum + item.amount, 0)
const signed = (m: PocketMove) => (m.kind === 'in' ? m.amount : -m.amount)

/** Put aside in these pockets together, minus what you took back. Money that goes from one to another adds nothing. */
export const savedIn = (pocketIds: string[], { moves }: Savings) => moves.filter((m) => pocketIds.includes(m.pocketId)).reduce((sum, m) => sum + signed(m), 0)

export function stateOfPocket(pocket: Pocket, { moves, spent: paid }: Savings): PocketState {
  const saved = savedIn([pocket.id], { pockets: [], moves, spent: paid })
  const spent = total(paid.filter((t) => t.pocketId === pocket.id))
  return { saved, spent, held: saved - spent, toGo: pocket.target === null ? null : Math.max(0, pocket.target - saved) }
}

/** A pocket cannot give more than it has. Call it with the savings as they would be after the change. */
export function assertHeld(pocketId: string, savings: Savings) {
  const pocket = savings.pockets.find((p) => p.id === pocketId)
  if (!pocket) return
  const { held } = stateOfPocket(pocket, savings)
  if (held < 0) throw new Error(`That is ${formatMoney(-held, pocket.currency)} more than ${pocket.name} has.`)
}

/** The first day that ended with this much put aside in these pockets together. Spending it later, or taking it back, does not change that it was reached. */
export function reachedOn(pocketIds: string[], amount: number, { moves }: Savings): IsoDate | null {
  const byDay = new Map<IsoDate, number>()
  for (const m of moves) if (pocketIds.includes(m.pocketId)) byDay.set(m.date, (byDay.get(m.date) ?? 0) + signed(m))
  let saved = 0
  for (const [date, change] of [...byDay].sort(([a], [b]) => a.localeCompare(b))) {
    saved += change
    if (saved >= amount) return date
  }
  return null
}

/** What a month put aside in one currency, minus what it took back, and what it paid from pockets. */
export function savingsIn({ pockets, moves }: Savings, currency: Currency, from: IsoDate, to: IsoDate): number {
  const mine = new Set(pockets.filter((p) => p.currency === currency).map((p) => p.id))
  return moves.filter((m) => mine.has(m.pocketId) && m.date >= from && m.date <= to).reduce((sum, m) => sum + signed(m), 0)
}
