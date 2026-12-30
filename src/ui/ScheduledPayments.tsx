import { useState } from 'react'
import type { Repository } from '../data/Repository'
import { daysUntil, formatDate, type IsoDate } from '../domain/dates'
import { formatMoney, type Transaction, type TransactionKind } from '../domain/money'
import {
  endScheduled, FREQUENCIES, monthOfDue, needsAttention, nextDue, pause, resume, type Due, type ScheduledPayment,
} from '../domain/scheduled'
import { PayDialog } from './PayDialog'
import { ScheduledDialog } from './ScheduledDialog'

type Props = {
  repository: Repository
  payments: ScheduledPayment[]
  paid: Transaction[]
  today: IsoDate
  ownKinds: string[]
  change: (action: () => Promise<void>) => Promise<string | null>
}

export function ScheduledPayments({ repository, payments, paid, today, ownKinds, change }: Props) {
  const [open, setOpen] = useState<ScheduledPayment | TransactionKind | null>(null) // a kind adds a new one
  const [paying, setPaying] = useState<Due | null>(null)
  const save = (payment: ScheduledPayment) => change(() => repository.save({ scheduledPayments: [payment] }))

  const rows = payments
    .map((payment) => ({ payment, due: nextDue(payment, paid, today) }))
    .filter(({ payment, due }) => due !== null || payment.pausedOn !== null)
    // The one to pay first is on top. Paused ones without a date go last.
    .sort((a, b) => (a.due?.date ?? '9999').localeCompare(b.due?.date ?? '9999') || a.payment.name.localeCompare(b.payment.name))

  const list = (kind: TransactionKind) => {
    const shown = rows.filter(({ payment }) => payment.kind === kind)
    return shown.length > 0 && (
      <ul className="panel bills">
        {shown.map(({ payment, due }) => (
          <li key={payment.id} aria-label={payment.name} className={due && needsAttention(due, today) ? `bill ${kind} ${due.status} attention` : 'bill'}>
            <DateTile date={due?.date ?? null} />
            <div className="what-is-due">
              <strong>{payment.name}</strong>
              <strong className={payment.amount === null ? 'amount unknown' : 'amount'}>{planned(payment)}</strong>
              <p className="meta">
                <span className="bill-status">{due ? describeDue(due, today) : 'Paused'}</span>
                {due && payment.pausedOn && <span>Paused</span>}
                <span>{FREQUENCIES[payment.frequency]}</span>
                <span className="capital">{payment.category}</span>
                {payment.fundsNextMonth && <span>{due ? `for ${formatDate(monthOfDue(due), { month: 'long' })}` : 'for the next month'}</span>}
                {payment.paidFrom && <span>{kind === 'income' ? 'to' : 'from'} {payment.paidFrom}</span>}
              </p>
              <LastPaid payment={payment} paid={paid} />
              <div className="actions">
                {due && <button className="small" onClick={() => setPaying(due)}>{kind === 'income' ? 'Mark as received' : 'Mark as paid'}</button>}
                <button className="light" aria-label={`Edit ${payment.name}`} onClick={() => setOpen(payment)}>Edit</button>
                {payment.pausedOn
                  ? <button className="light" onClick={() => void save(resume(payment, today))}>Resume</button>
                  : payment.frequency !== 'once' && <button className="light" onClick={() => void save(pause(payment, today))}>Pause</button>}
              </div>
            </div>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <section className="scheduled" aria-label="Scheduled payments">
      <h2>Scheduled payments<button className="link" onClick={() => setOpen('expense')}>Schedule one</button></h2>
      {list('expense') || (
        <div className="panel empty">
          <h3>No scheduled payments</h3>
          <p>Add rent, a phone plan or anything with a date, and see it coming.</p>
        </div>
      )}
      <h2>Expected income<button className="link" onClick={() => setOpen('income')}>Add expected income</button></h2>
      {list('income') || <p className="hint below">Add your salary or other income you count on, and see whether it covers what is coming.</p>}

      {open && (
        <ScheduledDialog
          ownKinds={ownKinds}
          payment={typeof open === 'string' ? null : open}
          kind={typeof open === 'string' ? open : open.kind}
          nextDue={typeof open === 'string' ? today : nextDue(open, paid, today)?.date ?? open.firstDue}
          paid={paid}
          latest={() => repository.listScheduledPayments()}
          onClose={() => setOpen(null)}
          onSave={save}
          onEnd={(payment) => change(() => {
            const ended = endScheduled(payment, today)
            return repository.save(ended ? { scheduledPayments: [ended] } : { remove: { scheduledPayments: [payment] } })
          })}
        />
      )}
      {paying && (
        <PayDialog
          {...{ repository, today }}
          due={paying}
          onClose={() => setPaying(null)}
          change={change}
        />
      )}
    </section>
  )
}

export function DateTile({ date }: { date: IsoDate | null }) {
  return <span className="date-tile">{date ? <><strong>{formatDate(date, { day: 'numeric' })}</strong>{formatDate(date, { month: 'short' })}</> : <strong aria-hidden="true">–</strong>}</span>
}

/** What you expect to pay or receive. An amount you do not know is said, never shown as zero. */
export const planned = ({ amount, currency, kind }: ScheduledPayment) => (amount === null ? 'Amount not set' : `${kind === 'income' ? '+' : ''}${formatMoney(amount, currency)}`)

export function describeDue({ status, date, payment }: Due, today: IsoDate): string {
  const days = daysUntil(date, today)
  if (payment.kind === 'income') return days === 0 ? 'Expected today' : days === 1 ? 'Expected tomorrow' : days > 0 ? `Expected in ${days} days` : `Expected ${days === -1 ? 'yesterday' : `${-days} days ago`}`
  switch (status) {
    case 'overdue': return days === -1 ? 'Overdue since yesterday' : `Overdue by ${-days} days`
    case 'due': return 'Due today'
    case 'upcoming': return days === 1 ? 'Upcoming, tomorrow' : `Upcoming, in ${days} days`
  }
}

function LastPaid({ payment, paid }: { payment: ScheduledPayment; paid: Transaction[] }) {
  const last = paid.filter((t) => t.scheduledId === payment.id).sort((a, b) => b.scheduledFor!.localeCompare(a.scheduledFor!))[0]
  if (!last) return null
  return <p className="hint">{payment.kind === 'income' ? 'Received' : 'Paid'} {formatMoney(last.amount, last.currency)} for {formatDate(last.scheduledFor!, { day: 'numeric', month: 'long' })}</p>
}
