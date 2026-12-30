import { useState } from 'react'
import { type IsoDate } from '../domain/dates'
import { amountToText, CARD_TOP_UP, MONEY_CATEGORIES, parseAmount, type Currency, type Transaction, type TransactionKind } from '../domain/money'
import { createScheduled, editScheduled, FREQUENCIES, wasPaid, type Frequency, type ScheduledPayment } from '../domain/scheduled'
import { twinOf } from '../domain/sameOne'
import { AmountFields } from './AmountFields'
import { Dialog, readForm } from './Dialog'
import { useOnce, useSure } from './useOnce'

type Props = {
  payment: ScheduledPayment | null // null adds a new one
  kind: TransactionKind // for a new one
  nextDue: IsoDate
  paid: Transaction[]
  /** Every one that is stored now. */
  latest: () => Promise<ScheduledPayment[]>
  ownKinds: string[] // what your budget knows besides the usual ones
  onClose: () => void
  onSave: (payment: ScheduledPayment) => Promise<string | null>
  onEnd: (payment: ScheduledPayment) => Promise<string | null>
}

const REMINDERS: [string, string][] = [['', 'No reminder'], ['0', 'On the day'], ['1', '1 day before'], ['3', '3 days before'], ['7', '7 days before'], ['14', '14 days before']]

export function ScheduledDialog({ payment, kind, nextDue, paid, latest, ownKinds, onClose, onSave, onEnd }: Props) {
  const [currency, setCurrency] = useState<Currency>(payment?.currency ?? 'EUR')
  const [amount, setAmount] = useState(payment?.amount ? amountToText(payment.amount, payment.currency) : '')
  const [frequency, setFrequency] = useState<Frequency>(payment?.frequency ?? 'monthly')
  const once = useOnce()
  const isSure = useSure()
  const isPaid = payment !== null && wasPaid(payment, paid)
  const isIncome = (payment?.kind ?? kind) === 'income'
  const listed = [...new Set([...MONEY_CATEGORIES[isIncome ? 'income' : 'expense'], ...(isIncome ? [] : ownKinds)])].filter((category) => category !== CARD_TOP_UP)
  const categories = payment && !listed.includes(payment.category) ? [...listed, payment.category] : listed

  return (
    <Dialog
      title={`${payment ? 'Edit' : 'New'} ${isIncome ? 'expected income' : 'scheduled payment'}`}
      onClose={onClose}
      danger={payment ? { label: 'End', confirm: 'End from today?', run: () => onEnd(payment) } : undefined}
      onSubmit={async (form) => {
        const { text, textOrNull, numberOrNull } = readForm(form)
        const input = {
          kind: payment?.kind ?? kind, fundsNextMonth: text('next') !== '',
          name: text('name'), amount: amount.trim() === '' ? null : parseAmount(amount, currency), currency, category: text('category'), paidFrom: text('paidFrom'),
          frequency, firstDue: text('due'), endsOn: frequency === 'once' ? null : textOrNull('endsOn'),
          remindDays: text('remind') === '' ? null : numberOrNull('remind'),
        }
        if (payment) return onSave(editScheduled(payment, input, nextDue, paid))
        const written = createScheduled(input)
        const stored = await latest()
        const created = once.as(written, 'scheduled', stored)
        const twin = twinOf(stored.filter((p) => p.endsOn === created.endsOn), created, ['name', 'kind', 'amount', 'currency', 'frequency', 'firstDue'])
        return (twin && isSure(created.name, `${twin.name} is already there with the same amount and date. If it is another one, press Save again.`)) ?? onSave(created)
      }}
    >
      <p className="hint">{isIncome ? 'A plan, not money you have. It counts as received only when you say that it arrived.' : 'A plan, not an expense. It counts as spent only when you mark it as paid, and Cadence never pays it for you.'}</p>
      <label>Name<input name="name" defaultValue={payment?.name} maxLength={200} required autoFocus={!payment} autoComplete="off" /></label>
      <AmountFields {...{ amount, currency }} onAmount={setAmount} onCurrency={isPaid ? undefined : setCurrency} ifEmpty="Leave it empty if you do not know it yet. It is then shown as unknown, not as zero." />
      {isPaid && <p className="hint">It was {isIncome ? 'received' : 'paid'} in {currency} before, so its currency stays. For another one, end it and schedule a new one.</p>}
      <div className="row">
        <label>
          Repeats
          <select value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
            {Object.entries(FREQUENCIES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <label>{isIncome ? (payment ? 'Next expected date' : 'First expected date') : payment ? 'Next due date' : 'First due date'}<input name="due" type="date" defaultValue={nextDue} required /></label>
      </div>
      <fieldset className="chips">
        <legend>Category</legend>
        {categories.map((category) => (
          <label key={category}><input type="radio" name="category" value={category} defaultChecked={category === payment?.category} />{category}</label>
        ))}
      </fieldset>
      {isIncome && <label className="tick"><input type="checkbox" name="next" value="yes" defaultChecked={payment?.fundsNextMonth} />It is for the next month</label>}
      {isIncome && <p className="hint">For money that comes at the end of a month to pay for the next one. Its date stays the real one.</p>}
      <label>{isIncome ? 'Goes to (optional)' : 'Paid from (optional)'}<input name="paidFrom" defaultValue={payment?.paidFrom} maxLength={100} placeholder="The account or pocket" autoComplete="off" /></label>
      <div className="row">
        <label>
          Reminder in Cadence
          <select name="remind" defaultValue={payment?.remindDays?.toString() ?? (payment ? '' : '3')}>
            {REMINDERS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        {frequency !== 'once' && <label>Last day (optional)<input name="endsOn" type="date" defaultValue={payment?.endsOn ?? ''} /></label>}
      </div>
    </Dialog>
  )
}
