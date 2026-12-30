import { useCallback, useState } from 'react'
import type { Repository } from '../data/Repository'
import { addDays, addMonths, daysUntil, formatDate, monthRange, nowInstant, type IsoDate } from '../domain/dates'
import { assertCard, beforeCheck, cardOn, cardPaidOn, sharesCheckDay } from '../domain/food/shopping'
import {
  ACCOUNTS, amountToText, canPayForShopping, canSplit, canUsePocket, CARD_TOP_UP, createTransaction, editTransaction, FOOD_CATEGORIES, formatMoney, keepsPaying, MONEY_CATEGORIES, parseAmount, placesOf, unlink,
  type Account, type Currency, type Transaction, type TransactionInput, type TransactionKind,
} from '../domain/money'
import { ownKinds } from '../domain/budget'
import { mayBe } from '../domain/sameOne'
import { assertHeld, NO_SAVINGS, stateOfPocket } from '../domain/savings'
import { link, unpaid, type Due } from '../domain/scheduled'
import { AmountFields } from './AmountFields'
import { Dialog, readForm } from './Dialog'
import { BeforeCheck } from './food/BeforeCheck'
import { useOnce, useSure } from './useOnce'
import { useStored } from './usePlan'

type Props = {
  repository: Repository
  transaction: Transaction | null // null adds a new one
  /** The name of the scheduled payment this expense pays, if there is one. */
  pays?: string
  /** What a new one starts with. */
  start?: { kind: TransactionKind; account: Account; category?: string }
  day: IsoDate
  today: IsoDate
  onClose: () => void
  onSave: (transaction: Transaction) => Promise<string | null>
  onDelete: (transaction: Transaction) => Promise<string | null>
}

const DAYS_REMEMBERED = 90
const DAYS_AROUND = 15 // how far from its date money that was expected can still be this one
const SAME_DAYS = 5 // how close two records are when they may be one

export function TransactionDialog({ repository, transaction, pays, start, day, today, onClose, onSave, onDelete }: Props) {
  const once = useOnce()
  const isSure = useSure()
  const [kind, setKind] = useState<TransactionKind>(transaction?.kind ?? start?.kind ?? 'expense')
  const [currency, setCurrency] = useState<Currency>(transaction?.currency ?? 'EUR')
  const [amount, setAmount] = useState(transaction ? amountToText(transaction.amount, transaction.currency) : '')

  const [account, setAccount] = useState<Account>(transaction?.account ?? start?.account ?? 'main')
  const [pocketId, setPocketId] = useState(transaction?.pocketId ?? '')
  const [date, setDate] = useState(transaction?.date ?? day)
  const [chosen, setChosen] = useState<Partial<Record<TransactionKind, string>>>(transaction ? { [transaction.kind]: transaction.category } : start?.category ? { expense: start.category } : start?.account === 'meal_card' ? { income: CARD_TOP_UP } : {})
  // The first part is the category above, with whatever the others leave.
  const [others, setOthers] = useState<{ category: string; amount: string }[]>(transaction ? transaction.parts.slice(1).map((p) => ({ category: p.category, amount: amountToText(p.amount, transaction.currency) })) : [])
  const [what, setWhat] = useState(transaction?.description ?? '')
  const [isThatOne, setIsThatOne] = useState<Due | 'none' | null>(null) // the expected one that you say it is. It is kept, because once it is saved nothing is waiting any more
  const [hasNote, setHasNote] = useState(transaction !== null && transaction.note !== '')
  // Where you paid before: choosing a known place also chooses its category. The same days say what the card already paid.
  const { data: recent } = useStored(useCallback(() => repository.listTransactions(addDays(today, -DAYS_REMEMBERED), today), [repository, today]))
  const { data: known } = useStored(useCallback(() => repository.savings(), [repository]))
  const savings = known ?? NO_SAVINGS
  const { data: budget } = useStored(useCallback(() => repository.budget(), [repository]))
  const { data: planned } = useStored(useCallback(async () => {
    const [payments, paid] = await Promise.all([repository.listScheduledPayments(), repository.listPaid()])
    return unpaid(payments, paid, today, addDays(today, DAYS_AROUND))
  }, [repository, today]))
  const places = placesOf(recent ?? [], kind)
  const { data: settings } = useStored(useCallback(() => repository.food.settings(), [repository]))
  // Only people with a meal card see the choice. The card pays in euros.
  const canUseCard = currency === 'EUR' && (settings?.cardLimit != null || transaction?.account === 'meal_card')

  const stillPays = pays !== undefined && keepsPaying(transaction!, { kind, currency })
  // Keeps a category you used before, even if it has since left the list.
  const isCard = canUseCard && account === 'meal_card'
  const listed = isCard ? (kind === 'expense' ? FOOD_CATEGORIES : [CARD_TOP_UP]) : [...new Set([...MONEY_CATEGORIES[kind], ...(kind === 'expense' && budget ? ownKinds(budget) : [])])].filter((category) => category !== CARD_TOP_UP)
  const own = transaction?.kind === kind ? transaction.category : null
  const categories = own === null || isCard || listed.includes(own) ? listed : [...listed, own]
  const category = listed.length === 1 ? listed[0] : categories.find((c) => c === chosen[kind])
  const cardDay = isCard && kind === 'expense' && settings && recent && date >= addDays(today, -DAYS_REMEMBERED) ? cardOn(date, settings, cardPaidOn(date, recent, transaction?.id), null) : null
  const pockets = canUsePocket({ kind, account: isCard ? 'meal_card' : 'main' }) ? savings.pockets.filter((p) => p.currency === currency && (p.id === transaction?.pocketId || stateOfPocket(p, savings).held > 0)) : []
  const pocket = pockets.find((p) => p.id === pocketId)
  const isSplittable = canSplit({ kind, account: isCard ? 'meal_card' : 'main' })
  const rest = restOf(amount, others, currency)
  // Something you are waiting for may be exactly this. It is asked, never decided for you.
  const typed = { kind, currency, category: category ?? '', description: what, amount: amountOf(amount, currency) ?? 0 }
  const fits = (due: Due) => mayBe(typed, due.payment) && Math.abs(daysUntil(due.date, date || today)) <= DAYS_AROUND
  const expected = transaction || isCard || typed.amount === 0 ? undefined : isThatOne !== null && isThatOne !== 'none' && fits(isThatOne) ? isThatOne : (planned ?? [])
    .filter(fits)
    .sort((a, b) => Math.abs(daysUntil(a.date, date)) - Math.abs(daysUntil(b.date, date)))[0]
  const asksCard = isCard && settings && sharesCheckDay(settings, date) && (!transaction || transaction.account !== 'meal_card' || transaction.date !== date)
  const nextMonth = addMonths(monthRange(date || today).from, 1)

  return (
    <Dialog
      title={transaction ? 'Edit money' : 'Add money'}
      submitLabel={transaction ? 'Save' : `Add ${kind}`}
      onClose={onClose}
      danger={transaction ? { label: 'Delete', confirm: 'Delete for good?', run: () => onDelete(transaction) } : undefined}
      onSubmit={async (form) => {
        const { text } = readForm(form)
        const total = parseAmount(amount, currency)
        const extra = isSplittable ? others.map((o) => ({ category: o.category, amount: parseAmount(o.amount, currency) })) : []
        const first = total - extra.reduce((sum, p) => sum + p.amount, 0)
        if (extra.length > 0 && first <= 0) return 'The parts are more than the expense.'
        const input: TransactionInput = {
          parts: extra.length > 0 ? [{ category: category ?? '', amount: first }, ...extra] : [],
          kind, currency, amount: total,
          category: category ?? '', description: text('description'), date: text('date'), note: hasNote ? text('note') : '',
          forMonth: kind === 'income' && text('next') !== '' ? nextMonth : null,
          account: canUseCard ? account : 'main', pocketId: known ? pocket?.id ?? null : transaction?.pocketId ?? null,
        }
        const written = transaction ? editTransaction(transaction, input, nowInstant()) : once.as(createTransaction(input, once.at()))
        const own = asksCard && text('cardMoment') === 'before' ? beforeCheck(written, settings) : written
        const edited = expected && isThatOne === expected ? link(own, expected) : own
        if (!transaction && edited.account === 'main' && edited.scheduledId === null) {
          // What confirmed something expected is in Money already. Writing it again by hand would count it twice.
          const near = await repository.listTransactions(addDays(edited.date, -SAME_DAYS), addDays(edited.date, SAME_DAYS))
          const twin = near.find((t) => t.id !== edited.id && t.account === 'main' && (t.scheduledId !== null || kind === 'income') && Math.abs(t.amount - edited.amount) <= edited.amount / 10 && mayBe(edited, { ...t, name: t.description }))
          const question = twin && isSure(`${edited.amount} ${edited.date}`, `Money already has ${formatMoney(twin.amount, twin.currency)}, ${twin.description || twin.category}, ${formatDate(twin.date, { day: 'numeric', month: 'short' })}. If this is another one, press Add ${kind} again.`)
          if (question) return question
        }
        if (edited.account === 'meal_card' && settings) assertCard(edited, settings, await repository.listTransactions(edited.date, edited.date))
        if (edited.pocketId) assertHeld(edited.pocketId, { ...savings, spent: [...savings.spent.filter((t) => t.id !== edited.id), edited] })
        if (!transaction) return onSave(edited)
        return onSave(stillPays && text('linked') === '' ? unlink(edited) : edited)
      }}
    >
      <fieldset className="choice">
        <legend className="visually-hidden">Expense or income</legend>
        <label><input type="radio" name="kind" checked={kind === 'expense'} onChange={() => setKind('expense')} />Expense</label>
        <label><input type="radio" name="kind" checked={kind === 'income'} onChange={() => setKind('income')} />Income</label>
      </fieldset>
      <AmountFields {...{ amount, currency }} onAmount={setAmount} onCurrency={setCurrency} autoFocus={!transaction} />
      <fieldset className="chips">
        <legend>Category</legend>
        {categories.map((name) => (
          <label key={name}><input type="radio" name="category" value={name} checked={name === category} onChange={() => setChosen({ ...chosen, [kind]: name })} />{name}</label>
        ))}
      </fieldset>
      {isSplittable && others.length > 0 && (
        <fieldset className="expense-parts">
          <legend>Split between</legend>
          <p className="hint" role="status">{rest === null ? 'The category above gets what the others leave.' : rest > 0 ? `${category ? `${category.charAt(0).toUpperCase()}${category.slice(1)}` : 'The category above'} gets ${formatMoney(rest, currency)}.` : 'The parts are more than the expense.'} It stays one expense.</p>
          {others.map((part, i) => (
            <div key={i} className="row">
              <label>Part {i + 2}<select value={part.category} onChange={(e) => setOthers(others.map((o, n) => (n === i ? { ...o, category: e.target.value } : o)))} required><option value="">Category</option>{[...new Set([...categories, part.category])].filter((c) => c !== '' && c !== category).map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
              <label>Its amount<input inputMode="decimal" value={part.amount} onChange={(e) => setOthers(others.map((o, n) => (n === i ? { ...o, amount: e.target.value } : o)))} required autoComplete="off" /></label>
            </div>
          ))}
          <div className="actions"><button type="button" className="light" onClick={() => setOthers([...others, { category: '', amount: '' }])}>Add a part</button><button type="button" className="light" onClick={() => setOthers(others.slice(0, -1))}>{others.length === 1 ? 'Do not split' : 'Remove the last part'}</button></div>
        </fieldset>
      )}
      {isSplittable && others.length === 0 && <button type="button" className="link" onClick={() => setOthers([{ category: '', amount: '' }])}>Split it</button>}
      {canUseCard && (
        <fieldset className="chips">
          <legend>{kind === 'expense' ? 'Paid with' : 'Goes to'}</legend>
          {(Object.keys(ACCOUNTS) as Account[]).map((key) => <label key={key}><input type="radio" name="account" checked={key === account} onChange={() => setAccount(key)} />{ACCOUNTS[key]}</label>)}
        </fieldset>
      )}
      {pockets.length > 0 && (
        <label>
          Comes from
          <select value={pocket?.id ?? ''} onChange={(e) => setPocketId(e.target.value)}>
            <option value="">This month's money</option>
            {pockets.map((p) => <option key={p.id} value={p.id}>{p.name}, {formatMoney(stateOfPocket(p, savings).held, currency)} inside</option>)}
          </select>
        </label>
      )}
      {expected && (
        <fieldset className="chips plain">
          <legend>{expected.payment.name} is {kind === 'income' ? 'expected' : 'due'} on {formatDate(expected.date, { day: 'numeric', month: 'long' })}{expected.payment.amount !== null && `, ${formatMoney(expected.payment.amount, currency)}`}. Is this it?</legend>
          <label><input type="radio" name="planned" required checked={isThatOne === expected} onChange={() => setIsThatOne(expected)} />It is that one</label>
          <label><input type="radio" name="planned" checked={isThatOne === 'none'} onChange={() => setIsThatOne('none')} />It is another one</label>
        </fieldset>
      )}
      {asksCard && <BeforeCheck checkedAt={settings.cardBalanceAt!} />}
      {cardDay && <p className="hint" role="status">{cardDay.reason ?? `It can pay ${formatMoney(cardDay.usable, 'EUR')} more that day.`}</p>}
      {pays && !stillPays && <p role="status">{kind === 'expense' ? `This expense no longer matches ${pays}` : `This income no longer matches ${pays}`}. Once you save, it is open again.</p>}
      {transaction?.tripId && !canPayForShopping({ kind, currency }) && <p role="status">A visit to the shop is counted in euros. Once you save, this no longer belongs to one.</p>}
      {stillPays && (
        <label className="tick">
          <input type="checkbox" name="linked" value="yes" defaultChecked />
          {kind === 'income' ? 'Is' : 'Pays'} {pays}, {kind === 'income' ? 'expected' : 'due'} {formatDate(transaction!.scheduledFor!, { day: 'numeric', month: 'long' })}
        </label>
      )}
      <label>{kind === 'expense' ? 'Where or what (optional)' : 'From whom or what (optional)'}<input name="description" list="places" defaultValue={transaction?.description} maxLength={200} autoComplete="off" onChange={(e) => { setWhat(e.target.value); const known = places.get(e.target.value); if (known && !chosen[kind]) setChosen({ ...chosen, [kind]: known }) }} /></label>
      <datalist id="places">{[...places.keys()].slice(0, 40).map((place) => <option key={place} value={place} />)}</datalist>
      <label>Date<input name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} max={today} required /></label>
      {kind === 'income' && !isCard && <label className="tick"><input type="checkbox" name="next" value="yes" defaultChecked={transaction?.forMonth != null} />It is for {formatDate(nextMonth, { month: 'long' })}</label>}
      {hasNote ? <label>Note<textarea name="note" rows={2} maxLength={500} defaultValue={transaction?.note} /></label> : <button type="button" className="link" onClick={() => setHasNote(true)}>Add a note</button>}
    </Dialog>
  )
}

const amountOf = (typed: string, currency: Currency): number | null => { try { return parseAmount(typed, currency) } catch { return null } }
/** What the first category gets. null = an amount is not finished. */
function restOf(amount: string, others: { amount: string }[], currency: Currency): number | null {
  try { return parseAmount(amount, currency) - others.reduce((sum, o) => sum + parseAmount(o.amount, currency), 0) } catch { return null }
}
