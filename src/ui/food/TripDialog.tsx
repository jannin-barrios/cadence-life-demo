import { useCallback, useRef, useState } from 'react'
import type { Repository } from '../../data/Repository'
import { addDays, formatDate, nowInstant, type IsoDate } from '../../domain/dates'
import type { ShoppingItem, ShoppingTrip } from '../../domain/food/shopping'
import { assertCard, beforeCheck, cardOn, cardPaidOn, sharesCheckDay } from '../../domain/food/shopping'
import { amountToText, createTransaction, formatMoney, parseAmount, type Transaction } from '../../domain/money'
import { AmountFields } from '../AmountFields'
import { Dialog, readForm } from '../Dialog'
import { useStored } from '../usePlan'
import { BeforeCheck } from './BeforeCheck'
import { useCard, type FoodStoreView, type Kitchen } from './useFood'

type Props = {
  repository: Repository
  food: FoodStoreView
  kitchen: Kitchen
  items: ShoppingItem[] // what is in the basket
  trip?: ShoppingTrip // a visit you finished before, whose cost is still missing
  today: IsoDate
  onClose: () => void
}
const HOW = { new: 'New expense', recorded: 'Already in Money', later: 'Later' } as const

const amountOr = (text: string, otherwise: number) => {
  try { return parseAmount(text, 'EUR') } catch { return otherwise }
}

/** Ends a visit to the shop. What it cost is written in Money once, as one expense or as two if the meal card paid a part. */
export function TripDialog({ repository, food, kitchen, items, trip, today, onClose }: Props) {
  const ids = useRef({ trip: trip?.id ?? crypto.randomUUID(), card: crypto.randomUUID(), rest: crypto.randomUUID(), at: nowInstant() }) // the same on every try, so nothing is saved twice
  const priced = items.reduce((sum, i) => sum + (i.price ?? 0), 0)
  const [how, setHow] = useState<keyof typeof HOW>('new')
  const [date, setDate] = useState(trip?.date ?? today)
  const [total, setTotal] = useState(items.length > 0 && items.every((i) => i.price !== null) ? amountToText(priced, 'EUR') : '')
  const [byCard, setByCard] = useState<string | null>(null) // null follows what the card can pay
  const { settings } = kitchen
  const card = useCard(repository, settings, today)
  const { data: recent } = useStored(useCallback(() => repository.listTransactions(addDays(today, -21), today), [repository, today]))
  const free = (recent ?? []).filter((t) => t.kind === 'expense' && t.currency === 'EUR' && t.tripId === null && t.scheduledId === null).sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt))

  // The same shopping may be in Money already: you wrote it down there, or you opened this trip again.
  const maybeThis = free.filter((t) => t.date === date && t.category === 'groceries')
  const cost = amountOr(total, 0)
  const able = cardOn(date, settings, cardPaidOn(date, recent ?? []), card.balance)
  const cardPart = settings.cardLimit === null ? 0 : byCard === null ? Math.min(cost, able.usable) : amountOr(byCard, 0)

  return (
    <Dialog
      title={trip ? 'What did it cost?' : 'Finish shopping'}
      submitLabel={how === 'later' ? 'Finish' : 'Save'}
      onClose={onClose}
      onSubmit={async (form) => {
        const { text, all } = readForm(form)
        const store = trip?.store ?? text('store').trim()
        const visit: ShoppingTrip = { ...trip, id: ids.current.trip, date, store }
        let expenses: Transaction[] = []
        if (how === 'recorded') {
          expenses = free.filter((t) => all('expense').includes(t.id)).map((t) => ({ ...t, tripId: visit.id }))
          if (expenses.length === 0) throw new Error('Choose the expense that paid for it.')
        }
        if (how === 'new') {
          const paid = parseAmount(total, 'EUR')
          if (cardPart > paid) throw new Error('The meal card cannot pay more than the total.')
          const expense = (id: string, amount: number, account: Transaction['account']) =>
            ({ ...createTransaction({ kind: 'expense', amount, currency: 'EUR', category: 'groceries', description: store || 'Groceries', date, account, tripId: visit.id }, nowInstant()), id, recordedAt: ids.current.at })
          const byCardNow = expense(ids.current.card, Math.max(cardPart, 1), 'meal_card')
          if (cardPart > 0) expenses.push(text('cardMoment') === 'before' ? beforeCheck(byCardNow, settings) : byCardNow)
          if (paid > cardPart) expenses.push(expense(ids.current.rest, paid - cardPart, 'main'))
          const sameDay = await repository.listTransactions(date, date)
          for (const one of expenses) assertCard(one, settings, sameDay)
        }
        // The visit, what was in the basket and what it cost: all of it is saved, or nothing.
        return food.save({ shoppingTrips: [visit], shoppingItems: items.map((item) => ({ ...item, tripId: visit.id })), transactions: expenses })
      }}
    >
      {!trip && <label>Shop (optional)<input name="store" maxLength={100} autoComplete="off" /></label>}
      <label>Date<input type="date" value={date} max={today} required disabled={Boolean(trip)} onChange={(e) => setDate(e.target.value || today)} /></label>
      <fieldset className="chips">
        <legend>What it cost</legend>
        {(Object.keys(HOW) as (keyof typeof HOW)[]).filter((key) => (key !== 'recorded' || free.length > 0) && (key !== 'later' || !trip)).map((key) => <label key={key}><input type="radio" name="how" checked={how === key} onChange={() => setHow(key)} />{HOW[key]}</label>)}
      </fieldset>
      {how === 'new' && (
        <>
          <AmountFields amount={total} onAmount={setTotal} currency="EUR" />
          {settings.cardLimit !== null && (
            <>
              <label>Of that, with the meal card<input inputMode="decimal" value={byCard ?? amountToText(cardPart, 'EUR')} onChange={(e) => setByCard(e.target.value)} autoComplete="off" /></label>
              <p className="hint" aria-live="polite">{able.reason ?? `The card can pay ${formatMoney(able.usable, 'EUR')} that day.`}{cost > 0 && ` The other ${formatMoney(Math.max(0, cost - cardPart), 'EUR')} come from your main money.`}</p>
            </>
          )}
          {cardPart > 0 && sharesCheckDay(settings, date) && <BeforeCheck checkedAt={settings.cardBalanceAt!} />}
          {maybeThis.length > 0 && <p role="status">Money already has groceries for {maybeThis.map((t) => formatMoney(t.amount, 'EUR')).join(' and ')} that day. If that is this shopping, choose "{HOW.recorded}" so it does not count twice.</p>}
          <p className="hint">This writes the expense in Money. It does not pay anything.</p>
        </>
      )}
      {how === 'recorded' && (
        <fieldset className="pick-list">
          <legend>Which expense paid for it? Choose two if you split it.</legend>
          {free.map((t) => (
            <label key={t.id} className="tick"><input type="checkbox" name="expense" value={t.id} /><span>{formatMoney(t.amount, 'EUR')}, {t.description || t.category}<small>{formatDate(t.date, { weekday: 'short', day: 'numeric', month: 'short' })}{t.account === 'meal_card' && ', meal card'}</small></span></label>
          ))}
        </fieldset>
      )}
      {how === 'later' && <p className="hint">You can add the cost afterwards, from the list of past shopping.</p>}
    </Dialog>
  )
}
