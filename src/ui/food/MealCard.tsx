import { useCallback, useState } from 'react'
import type { Repository } from '../../data/Repository'
import { dateInParis, formatDate, weekOf, type IsoDate } from '../../domain/dates'
import type { FoodSettings } from '../../domain/food/food'
import { cardOn, cardPaidOn } from '../../domain/food/shopping'
import { amountToText, cardByCategory, foodSpending, formatMoney, parseAmount, type Transaction, type TransactionKind } from '../../domain/money'
import { Dialog, readForm } from '../Dialog'
import { useStored } from '../usePlan'
import { now, useCard } from './useFood'

type Props = { repository: Repository; today: IsoDate; month: IsoDate; transactions: Transaction[]; onAdd: (kind: TransactionKind) => void; onChanged: () => void }

/** Food in Money: all that you ate for, and the meal card with its own balance, because it can only buy food. */
export function MealCard({ repository, today, month, transactions, onAdd, onChanged }: Props) {
  const { data: settings } = useStored(useCallback(() => repository.food.settings(), [repository]))
  const card = useCard(repository, settings ?? undefined, today)
  const week = weekOf(today)
  const { data: ofWeek } = useStored(useCallback(() => repository.listTransactions(week[0]!, today), [repository, week[0], today])) // eslint-disable-line react-hooks/exhaustive-deps
  const [isEditing, setIsEditing] = useState(false)
  if (!settings) return null
  const hasCard = settings.cardLimit !== null
  if (hasCard && !card.isLoaded) return null
  const food = foodSpending(transactions)
  const isThisMonth = month.slice(0, 7) === today.slice(0, 7)
  const { usable, reason } = cardOn(today, settings, cardPaidOn(today, card.transactions), card.balance)
  const added = transactions.filter((t) => t.account === 'meal_card' && t.kind === 'income').reduce((sum, t) => sum + t.amount, 0)
  const monthName = formatDate(month, { month: 'long' })
  return (
    <>
      {hasCard && (
        <section aria-label="Meal card">
          <h2>Meal card<button className="link" onClick={() => setIsEditing(true)}>Set balance</button></h2>
          <div className="panel money">
            <dl>
              <div><dt>Balance</dt><dd className={card.balance === null ? 'unknown' : undefined}>{card.balance === null ? 'Not checked yet' : formatMoney(card.balance, 'EUR')}</dd></div>
              <div><dt>Spent in {monthName}</dt><dd>{formatMoney(food.byCard, 'EUR')}</dd></div>
              <div><dt>Added in {monthName}</dt><dd>{formatMoney(added, 'EUR')}</dd></div>
              <div><dt>It can pay today</dt><dd>{formatMoney(usable, 'EUR')}</dd></div>
            </dl>
            {food.byCard > 0 && <p className="hint card-kinds">{cardByCategory(transactions).map(([kind, amount]) => `${kind[0]!.toUpperCase()}${kind.slice(1)} ${formatMoney(amount, 'EUR')}`).join(', ')}.</p>}
            <p className="hint">{reason ? `${reason} ` : ''}{settings.cardBalanceAt ? `Checked on ${formatDate(dateInParis(settings.cardBalanceAt), { day: 'numeric', month: 'long' })}. ` : ''}It is not part of the money above.</p>
            <div className="actions"><button className="small" onClick={() => onAdd('expense')}>Pay with card</button><button className="light" onClick={() => onAdd('income')}>Add top-up</button></div>
          </div>
        </section>
      )}
      {(food.total > 0 || !hasCard) && (
        <section aria-label="Food spending">
          <h2>Food in {monthName}{!hasCard && <button className="link" onClick={() => setIsEditing(true)}>Add a meal card</button>}</h2>
          <div className="panel money">
            <dl>
              <div><dt>All together</dt><dd>{formatMoney(food.total, 'EUR')}</dd></div>
              {hasCard && <div><dt>From main money</dt><dd>{formatMoney(food.total - food.byCard, 'EUR')}</dd></div>}
              {hasCard && <div><dt>With the meal card</dt><dd>{formatMoney(food.byCard, 'EUR')}</dd></div>}
            </dl>
            {isThisMonth && settings.weeklyBudget !== null && ofWeek && <p className="hint">This week: {formatMoney(foodSpending(ofWeek).total, 'EUR')} of your budget of {formatMoney(settings.weeklyBudget, 'EUR')}.</p>}
            <p className="hint">Groceries and eating out, in euros. A summary, so it is not taken from your money again.</p>
          </div>
        </section>
      )}
      {isEditing && <CardDialog {...{ settings }} balance={card.balance} onClose={() => setIsEditing(false)} onSave={async (changed) => { await repository.save({ foodSettings: changed }); onChanged() }} />}
    </>
  )
}

/** The two facts that only you know: what the card says, and how much it pays each day. */
function CardDialog({ settings, balance, onClose, onSave }: { settings: FoodSettings; balance: number | null; onClose: () => void; onSave: (settings: FoodSettings) => Promise<void> }) {
  const shown = balance === null ? '' : amountToText(balance, 'EUR')
  return (
    <Dialog
      title={settings.cardLimit === null ? 'Add a meal card' : 'Meal card'}
      onClose={onClose}
      onSubmit={async (form) => {
        const { text } = readForm(form)
        const typed = text('balance').trim()
        await onSave({
          ...settings, cardLimit: parseAmount(text('cardLimit'), 'EUR'),
          ...(typed === shown ? {} : { cardBalance: /^0*(?:[.,]0*)?$/.test(typed) ? 0 : parseAmount(typed, 'EUR'), cardBalanceAt: typed === '' ? null : now() }),
        })
        return null
      }}
    >
      <label>Balance now, EUR<input name="balance" inputMode="decimal" defaultValue={shown} placeholder="Not known" autoFocus autoComplete="off" /></label>
      <p className="hint">Copy what the card says. From then on it follows your purchases and top-ups. Leave it empty if you do not know it.</p>
      <label>It pays each day, EUR<input name="cardLimit" inputMode="decimal" defaultValue={settings.cardLimit === null ? '' : amountToText(settings.cardLimit, 'EUR')} required autoComplete="off" /></label>
      <p className="hint">It does not work on Sundays, and only pays for groceries and eating out.</p>
    </Dialog>
  )
}
