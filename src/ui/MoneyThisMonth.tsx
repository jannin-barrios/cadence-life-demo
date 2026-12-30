import type { ReactNode } from 'react'
import type { Budget } from '../domain/budget'
import { formatDate, type IsoDate } from '../domain/dates'
import { CURRENCIES, formatMoney } from '../domain/money'
import { spendableWords } from './budget/BudgetView'
import { Problem } from './Problem'
import type { Money } from './useMoney'

/** The month's money and what each part of it is for. Every number is the one of the Money page, where you change them. `children`: money that is kept apart. */
export function MoneyThisMonth({ money: { data, error, reload, budgets }, today, onOpen, children }: { money: Money; today: IsoDate; onOpen: () => void; children?: ReactNode }) {
  const isUsed = (b: Budget) => b.lines.length > 0
  const [main, ...others] = [...budgets.filter(isUsed), ...budgets.filter((b) => !isUsed(b))]
  return (
    <section className="tile money-tile" aria-label="Money this month">
      <h2>Money in {formatDate(today, { month: 'long' })}<button className="link" onClick={onOpen}>Open Money</button></h2>
      <Problem message={error} onReload={() => void reload()} />
      {data && !main && <p className="hint">Nothing recorded this month.</p>}
      {main && <OneMonth budget={main} />}
      {others.map((b) => (isUsed(b)
        ? <div key={b.currency} className="other-money"><h3>{CURRENCIES[b.currency].name}</h3><OneMonth budget={b} /></div>
        : <p key={b.currency} className="kept-apart"><span>Spent, {CURRENCIES[b.currency].name}</span><strong>{formatMoney(b.spent, b.currency)}</strong></p>))}
      {children}
    </section>
  )
}

const NOT_KNOWN = <span className="unknown">Not known yet</span>

function OneMonth({ budget }: { budget: Budget }) {
  const { currency, received, carriedIn, planned, spent, committed, unknown, unallocated, spendable, outside, outsideSavings, lines } = budget
  const money = (amount: number) => formatMoney(amount, currency)
  // Without any income written down, nothing can be called available. That is not the same as having nothing.
  const isKnown = received + carriedIn > 0
  const [actual, toPay] = [outside.reduce((sum, o) => sum + o.actual, 0), outside.reduce((sum, o) => sum + o.committed, 0)]
  const note = !isKnown ? 'Record what you receive in Money, and Cadence can say what is available.'
    : unallocated < 0 ? `${money(-unallocated)} of your budget ${planned >= -unallocated ? 'waits for money that has not arrived' : 'is more than you received'}.`
      : unallocated > spendable ? `${money(unallocated - Math.max(0, spendable))} of the unallocated money covers categories that went over.` : ''
  return (
    <>
      <p className="figure">{isKnown ? money(Math.abs(spendable)) : money(spent)}<span>{isKnown ? spendableWords(budget).toLowerCase() : 'spent'}</span></p>
      <dl className="month-numbers">
        {!isKnown && <div><dt>Available</dt><dd>{NOT_KNOWN}</dd></div>}
        {isKnown && <div><dt>Spent</dt><dd>{money(spent)}</dd></div>}
        <div><dt>Still to pay</dt><dd>{money(committed)}{unknown > 0 && <small>and {unknown} without an amount</small>}</dd></div>
        <div><dt>Unallocated money</dt><dd>{isKnown ? money(Math.max(0, unallocated)) : NOT_KNOWN}</dd></div>
        {planned > 0 && <div><dt>Expected, not received</dt><dd>{money(planned)}</dd></div>}
      </dl>
      <p className="hint">{note} From your records. Cadence does not know your bank balance.</p>
      <table className="month-budget">
        <caption className="visually-hidden">What each category has this month, in {CURRENCIES[currency].name.toLowerCase()}</caption>
        <thead><tr><th scope="col">Category</th><th scope="col">Budgeted</th><th scope="col">Spent</th><th scope="col">Remaining</th></tr></thead>
        <tbody>
          {lines.map(({ category, allocated, actual, committed, unknown, remaining, byCard, fromSavings }) => {
            const isSavings = category.kind === 'savings'
            return (
              <Row key={category.id} name={category.name} spent={money(isSavings ? Math.max(0, actual) : actual)}
                budgeted={allocated === 0 ? null : money(allocated)}
                remaining={allocated === 0 ? null : remaining >= 0 ? money(remaining) : `${money(-remaining)} ${isSavings ? 'extra' : 'over'}`}
                notes={[isSavings && 'Put aside, not spent', committed > 0 && `${money(committed)} to pay`, unknown > 0 && `${unknown} to pay without an amount`, byCard > 0 && `${money(byCard)} more with the meal card`, fromSavings > 0 && `${money(fromSavings)} more from savings`]} />
            )
          })}
          {outsideSavings !== 0 && <Row name="Other savings" budgeted={null} spent={money(outsideSavings)} remaining={null} notes={['Put aside, not spent']} />}
          <Row name="Uncategorized spending" budgeted={null} spent={money(actual)} remaining={null} notes={[outside.length > 0 && <span className="capital">{outside.map((o) => o.kind).join(', ')}</span>, toPay > 0 && `${money(toPay)} to pay`]} />
        </tbody>
      </table>
    </>
  )
}

function Row({ name, budgeted, spent, remaining, notes }: { name: string; budgeted: string | null; spent: string; remaining: string | null; notes: ReactNode[] }) {
  const shown = notes.filter(Boolean)
  return (
    <tr>
      <th scope="row">{name}{shown.map((note, i) => <small key={i}>{note}</small>)}</th>
      <td>{budgeted ?? <span className="unknown">Not allocated</span>}</td>
      <td>{spent}</td>
      <td>{remaining ?? <span className="visually-hidden">No budget to compare with</span>}</td>
    </tr>
  )
}
