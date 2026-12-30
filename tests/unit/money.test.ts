import { expect, it } from 'vitest'
import {
  amountToText, createTransaction, editTransaction, formatMoney, groupByDay, parseAmount, summariseMoney, type TransactionInput,
} from '../../src/domain/money'

const NOW = '2027-01-05T06:42:10Z'
const input: TransactionInput = { kind: 'expense', amount: 1250, currency: 'EUR', category: 'groceries', description: '', date: '2027-01-05' }
const add = (changes: Partial<TransactionInput> = {}, now = NOW) => createTransaction({ ...input, ...changes }, now)

it.each([
  ['12', 1200], ['12,5', 1250], ['12.50', 1250], ['0,29', 29], ['1 200,50', 120050], ['1.200,50', 120050], ['1,200.50', 120050], ['1.15', 115],
])('reads %s euros as %i cents', (typed, cents) => expect(parseAmount(typed, 'EUR')).toBe(cents))

it.each([['25000', 25000], ['25.000', 25000], ['1,250,000', 1250000], ['85 000', 85000]])('reads %s as %i pesos', (typed, pesos) =>
  expect(parseAmount(typed, 'COP')).toBe(pesos))

it.each(['', '0', '-5', '1.200', '1,2,3', '12€', 'abc', '99999999999999'])('refuses "%s" euros instead of guessing', (typed) =>
  expect(() => parseAmount(typed, 'EUR')).toThrow())
it.each(['25,50', '0', '2.50', '1.000,50'])('refuses "%s" pesos', (typed) => expect(() => parseAmount(typed, 'COP')).toThrow())

it('writes an amount the way it reads it', () => {
  for (const amount of [1, 29, 115, 1250, 120050]) expect(parseAmount(amountToText(amount, 'EUR'), 'EUR')).toBe(amount)
  expect(amountToText(25000, 'COP')).toBe('25000')
  expect(formatMoney(120050, 'EUR')).toBe('€1,200.50')
  expect(formatMoney(25000, 'COP')).toMatch(/^COP\s25,000$/)
})

it('adds up exactly, and never mixes euros with pesos', () => {
  const summary = summariseMoney([
    add({ amount: 10 }), add({ amount: 20 }), add({ amount: 500, category: 'fun' }),
    add({ kind: 'income', amount: 120000, category: 'salary' }), add({ amount: 85000, currency: 'COP' }),
  ])
  expect(summary).toEqual([
    { currency: 'EUR', income: 120000, expenses: 530, spending: [{ category: 'fun', amount: 500 }, { category: 'groceries', amount: 30 }] },
    { currency: 'COP', income: 0, expenses: 85000, spending: [{ category: 'groceries', amount: 85000 }] },
  ])
})
it('refuses money that has not moved yet, using the date in Paris', () => {
  expect(() => add({ date: '2027-01-06' })).toThrow('future')
  expect(add({ date: '2027-01-06' }, '2027-01-05T23:30:00Z').date).toBe('2027-01-06') // already the 6th in Paris
})
it('asks for a category', () => expect(() => add({ category: '' })).toThrow('category'))
it('keeps the identity and the recorded moment when you edit', () => {
  const original = add()
  expect(editTransaction(original, { ...input, amount: 999 }, '2027-02-01T10:00:00Z')).toEqual({ ...original, amount: 999 })
})
it('shows the newest day and the latest entry first', () => {
  const [first, second, older] = [add({}, '2027-01-05T08:00:00Z'), add({}, '2027-01-05T09:00:00Z'), add({ date: '2027-01-02' })]
  expect(groupByDay([older!, first!, second!]).map((d) => d.transactions)).toEqual([[second, first], [older]])
})
