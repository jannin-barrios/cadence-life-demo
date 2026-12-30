import { useCallback, useState } from 'react'
import type { Changes, Repository } from '../data/Repository'
import { undoDue, undoPaid } from '../data/takeBack'
import { addDays, formatDate, type IsoDate } from '../domain/dates'
import { amountToText, formatMoney, parseAmount, type Transaction } from '../domain/money'
import { mayBe } from '../domain/sameOne'
import { link, monthOfDue, ownDate, pay, postpone, skipDue, type Due } from '../domain/scheduled'
import { AmountFields } from './AmountFields'
import { Dialog, readForm } from './Dialog'
import { offerUndo } from './undo'
import { useOnce } from './useOnce'
import { useStored } from './usePlan'

type Props = {
  repository: Repository
  due: Due
  today: IsoDate
  onClose: () => void
  /** Of whatever store is on screen: every other one hears of it too. */
  change: (action: () => Promise<void>) => Promise<string | null>
  /** Opens at "Not yet". */
  isLater?: boolean
}

const DAYS_AROUND = 15
type Answer = 'new' | 'recorded' | 'later'

/**
 * Confirms that you paid, or that income arrived. It writes the real transaction, or uses one you had already recorded, so nothing is counted twice.
 * When one with the same amount is already there, it starts from that one. When one looks like it but has another amount, it waits for you to say which it is.
 * "Not yet" only moves the day.
 */
export function PayDialog({ repository, due, today, onClose, change, isLater = false }: Props) {
  const { payment, date } = due
  const [amount, setAmount] = useState(payment.amount === null ? '' : amountToText(payment.amount, payment.currency))
  const isIncome = payment.kind === 'income'
  const [chosen, setChosen] = useState<Answer | null>(isLater ? 'later' : null)
  const from = addDays(date < today ? date : today, -DAYS_AROUND)
  const { data, reload } = useStored(useCallback(() => repository.listTransactions(from, today), [repository, from, today]))
  const once = useOnce()
  const settles = (t: Transaction) => t.scheduledId === payment.id && t.scheduledFor === ownDate(due)
  const isOfItsKind = (t: Transaction) => t.kind === payment.kind && t.currency === payment.currency && (t.scheduledId === null || settles(t))
  const candidates = (data ?? []).filter(isOfItsKind)
    // The most likely one first: the same amount, then one that looks like it, then the latest.
    .sort((a, b) => Number(settles(b)) - Number(settles(a)) || Number(b.amount === payment.amount) - Number(a.amount === payment.amount) || Number(mayBe(b, payment)) - Number(mayBe(a, payment)) || b.date.localeCompare(a.date))
  const alike = candidates.filter((t) => t.amount === payment.amount || mayBe(t, payment))
  const describe = (t: Transaction) => `${formatMoney(t.amount, t.currency)}, ${t.description || t.category}, ${formatDate(t.date, { day: 'numeric', month: 'short' })}`
  // null = one is there that may be this one, so you decide.
  const answer: Answer | null = chosen ?? (data === null ? null : alike.length === 0 ? 'new' : alike[0]!.amount === payment.amount ? 'recorded' : null)
  const verb = isIncome ? 'Received' : 'Paid'
  const save = (changes: Changes, text: string, undo: () => Promise<void>) => change(async () => { await repository.save(changes); offerUndo(text, undo) })

  return (
    <Dialog
      title={isIncome ? `Received ${payment.name}?` : `Paid ${payment.name}?`}
      submitLabel={answer === 'later' ? 'Move it' : isIncome ? 'Mark as received' : 'Mark as paid'}
      onClose={onClose}
      danger={{ label: 'Skip', confirm: 'Skip this date?', run: () => save({ scheduledPayments: [skipDue(payment, ownDate(due))] }, `Skipped: ${payment.name}`, undoDue(repository, due)) }}
      onSubmit={async (form) => {
        const { text } = readForm(form)
        if (answer === null) throw new Error(data === null ? 'Looking at what Money already has. Try again in a moment.' : 'Say whether it is one that Money already has, or a new one.')
        if (candidates.some(settles)) return change(async () => {}) // an earlier try saved it and only the answer was lost, or your other device did it
        if (answer === 'later') return save({ scheduledPayments: [postpone(due, text('to'), today)] }, `Moved: ${payment.name}, to ${formatDate(text('to'), { day: 'numeric', month: 'long' })}`, undoDue(repository, due))
        if (answer === 'recorded') {
          const known = candidates.find((t) => t.id === text('expense'))
          if (!known) throw new Error('Choose which one it is.')
          const linked = link(known, due)
          return save({ transactions: [linked] }, `${verb}: ${payment.name}`, undoPaid(repository, linked, known, null))
        }
        const moved = parseAmount(amount, payment.currency)
        const transaction = once.as(pay(due, {
          kind: payment.kind, currency: payment.currency, amount: moved,
          category: payment.category, description: payment.name, date: text('date'),
        }, once.at()))
        // Something may have arrived while this was open, here or on your other device.
        const stored = (await repository.listTransactions(from, today)).filter((t) => isOfItsKind(t) && (settles(t) || t.amount === payment.amount || mayBe(t, payment)))
        const unseen = stored.find((t) => t.id !== transaction.id && !candidates.some((c) => c.id === t.id))
        if (unseen) { setChosen(null); await reload(); throw new Error(`Money now has ${describe(unseen)}. Say whether it is this one.`) }
        const learned = text('same') === '' ? null : { ...payment, amount: moved }
        return save({ transactions: [transaction], scheduledPayments: learned ? [learned] : [] }, `${verb}: ${payment.name}, ${formatMoney(moved, payment.currency)}`, undoPaid(repository, transaction, null, learned))
      }}
    >
      <p>Due {formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}. {isIncome ? 'This records what arrived.' : 'This records the expense. It does not send any money.'}{payment.fundsNextMonth && ` It counts in ${formatDate(monthOfDue(due), { month: 'long' })}, and keeps its own date.`}</p>
      <fieldset className="chips plain">
          <legend>What happened</legend>
          <label><input type="radio" name="how" checked={answer === 'new'} onChange={() => setChosen('new')} />{isIncome ? 'New income' : 'New expense'}</label>
          {candidates.length > 0 && <label><input type="radio" name="how" checked={answer === 'recorded'} onChange={() => setChosen('recorded')} />Already recorded</label>}
          <label><input type="radio" name="how" checked={answer === 'later'} onChange={() => setChosen('later')} />Not yet</label>
      </fieldset>
      {alike.length > 0 && answer !== 'later' && !candidates.some(settles) && (answer === 'new' || alike[0]!.amount !== payment.amount) && <p role="status">Money already has {describe(alike[0]!)}. If that is this one, choose Already recorded, so it counts once.{answer === 'new' && ' As it is now, both count.'}</p>}
      {answer === null ? null : answer === 'later' ? (
        <>
          <label>{isIncome ? 'Expect it again on' : 'Ask me again on'}<input name="to" type="date" defaultValue={addDays(date > today ? date : today, 1)} min={addDays(ownDate(due), 1) > today ? addDays(ownDate(due), 1) : today} required /></label>
          <p className="hint">Nothing is recorded in Money. It stays {isIncome ? 'expected' : 'unpaid'}.</p>
        </>
      ) : answer === 'recorded' ? (
        <label>
          {isIncome ? 'Which income' : 'Which expense'}
          <select name="expense">
            {candidates.map((t) => <option key={t.id} value={t.id}>{describe(t)}</option>)}
          </select>
        </label>
      ) : (
        <>
          <AmountFields amount={amount} onAmount={setAmount} currency={payment.currency} />
          {payment.amount === null && <label className="tick"><input type="checkbox" name="same" value="yes" defaultChecked />Expect this amount from now on</label>}
          <label>{isIncome ? 'Received on' : 'Paid on'}<input name="date" type="date" defaultValue={today} max={today} required /></label>
        </>
      )}
    </Dialog>
  )
}
