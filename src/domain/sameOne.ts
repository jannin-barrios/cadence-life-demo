import type { Currency, Transaction, TransactionKind } from './money'

/**
 * An id worked out from what it is about. Two taps, a second try and another device that saw the same things all get the same one,
 * and one record is kept for each id. When anything it is made of changes, it is another record.
 */
export function idFrom(...about: string[]): string {
  const text = JSON.stringify(about)
  const hex = [0x9e3779b9, 0x243f6a88, 0xb7e15162, 0x7137449].map((seed) => mix(text, seed).toString(16).padStart(8, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`
}
/** Spreads a text over 32 bits. It hides nothing: it only has to give different numbers for different texts. */
function mix(text: string, seed: number): number {
  let [a, b] = [seed, seed ^ 0x5bd1e995]
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x85ebca6b)
    a ^= a >>> 13
    b = Math.imul(b + text.charCodeAt(i), 0xc2b2ae35) ^ a
  }
  a = Math.imul(a ^ (b >>> 15), 0x2c1b3c6d)
  return (a ^ (a >>> 12) ^ b) >>> 0
}

const MOMENTS = 10 * 60_000
const plain = (value: unknown) => (typeof value === 'string' ? value.trim().toLowerCase() : value)
/**
 * One that says the same, written moments before under another id. It may be a slip, such as writing it again after a bad connection, or on two devices.
 * It may also be true, so you are asked and nothing is refused. Records that do not know when they were written are compared whatever their age.
 */
export function twinOf<T extends { id: string; recordedAt?: string }>(list: T[], one: T, says: (keyof T)[]): T | null {
  return list.find((other) => other.id !== one.id && says.every((field) => plain(other[field]) === plain(one[field])) &&
    (other.recordedAt === undefined || one.recordedAt === undefined || Math.abs(Date.parse(one.recordedAt) - Date.parse(other.recordedAt)) < MOMENTS)) ?? null
}

type About = { kind: TransactionKind; currency: Currency; amount: number | null; category: string }
const namesAlike = (a: string, b: string) => {
  const [x, y] = [a, b].map((name) => name.trim().toLowerCase())
  return x!.length > 2 && y!.length > 2 && (x!.includes(y!) || y!.includes(x!))
}
const isNear = (a: number | null, b: number | null) => a !== null && b !== null && Math.abs(a - b) <= Math.max(a, b) / 10

/**
 * Whether money that moved may be the one that was planned, also with another amount: a salary is rarely what you expected to the cent.
 * Income asks sooner than an expense, because you buy many things of one kind and are paid few times.
 */
export function mayBe(t: Pick<Transaction, 'kind' | 'currency' | 'amount' | 'category' | 'description'>, planned: About & { name: string }): boolean {
  if (t.kind !== planned.kind || t.currency !== planned.currency) return false
  const isAlike = namesAlike(t.description, planned.name)
  const isKind = t.category === planned.category
  return isAlike || (t.kind === 'income' ? isKind || isNear(t.amount, planned.amount) : isKind && (planned.amount === null || isNear(t.amount, planned.amount)))
}
