import { useState, type ReactNode } from 'react'
import { budgetsOf, canUndo, likeLastMonth, reopen, firstBudget, type Budget, type BudgetCategory, type BudgetMove, type BudgetPlan, type Facts, type Line } from '../../domain/budget'
import { addMonths, dateInParis, formatDate, nowInstant, type IsoDate } from '../../domain/dates'
import { CURRENCIES, formatMoney, type Currency } from '../../domain/money'
import { ConfirmButton } from '../Dialog'
import type { Pocket, PocketMove, Savings } from '../../domain/savings'
import { Icon } from '../Icon'
import { messageOf } from '../usePlan'
import './budget.css'

export type BudgetRequest = { kind: 'category'; category: BudgetCategory | null; currency: Currency; covers?: string } | { kind: 'move'; currency: Currency; fromId: string | null } | { kind: 'close'; budget: Budget } | { kind: 'copy'; moves: BudgetMove[]; currency: Currency }

type Props = {
  plan: BudgetPlan
  facts: Facts
  /** The month before, to close it. null = it is not loaded, or there is nothing before. */
  before: Facts | null
  month: IsoDate
  today: IsoDate
  /** What each pocket is for, from the goals of the year. */
  goalOf: (pocketId: string) => string | undefined
  onOpen: (request: BudgetRequest) => void
  onSpend: (category: string) => void
  /** What stands beside it: savings and the meal card, each one with its own balance. */
  aside: ReactNode
  onSave: (changes: { pockets?: Pocket[]; budgetCategories?: BudgetCategory[]; budgetMoves?: BudgetMove[]; remove?: { budgetMoves: BudgetMove[]; pocketMoves?: PocketMove[] } }) => Promise<string | null>
}
/** What the amount you can spend is called. Below zero it is not money that you have. */
export const spendableWords = ({ spendable, planned }: Budget) => (spendable >= 0 ? 'You can still spend' : planned >= -spendable ? 'To pay once your income arrives' : 'More than you have received')
const nameOf = (month: IsoDate) => formatDate(month, { month: 'long' })

/** What this month's money is for. Real money, planned money and the budget are three things, and each one has its own words. */
export function BudgetView({ plan, facts, before, month, today, goalOf, onOpen, onSpend, onSave, aside }: Props) {
  const isNow = today.slice(0, 7) === month.slice(0, 7)
  const isPast = month < today && !isNow
  const budgets = budgetsOf(month, plan, facts, isNow)
  const ended = before ? budgetsOf(addMonths(month, -1), plan, { ...before, open: [] }, false).filter((b) => !b.isClosed && b.lines.length > 0 && b.spendable > 0) : []
  if (plan.categories.length === 0) return <><Start onStart={() => onSave(firstBudget(plan, facts.savings.pockets, facts.open, month, nowInstant()))} onOwn={() => onOpen({ kind: 'category', category: null, currency: 'EUR' })} /><div className="summaries plain">{aside}</div></>
  return (
    <>
      {isNow && ended.map((b) => (
        <section key={b.currency} className="panel closing" aria-label={`Close ${nameOf(b.month)}`}>
          <h2>{nameOf(b.month)} left {formatMoney(b.spendable, b.currency)}</h2>
          <p>Nothing has been moved. Decide what goes on into {nameOf(month)}, and what goes to savings.</p>
          <button className="primary" onClick={() => onOpen({ kind: 'close', budget: b })}>Close {nameOf(b.month)}</button>
        </section>
      ))}
      <div className="budget-halves">
        {[budgets.filter(isUsed), budgets.filter((b) => !isUsed(b))].map((some, i) => (
          <div key={i}>
            {some.map((budget) => (isUsed(budget)
              ? <OneBudget key={budget.currency} {...{ budget, plan, isPast, goalOf, onOpen, onSpend, onSave }} savings={facts.savings} isAlone={budgets.length === 1} />
              : <NoBudget key={budget.currency} budget={budget} onOpen={isPast ? undefined : onOpen} />))}
            {i === 1 && aside}
          </div>
        ))}
      </div>
    </>
  )
}

const isUsed = (b: Budget) => b.lines.length > 0 || b.carriedIn > 0
function NoBudget({ budget: { currency, spent, committed, received }, onOpen }: { budget: Budget; onOpen?: Props['onOpen'] }) {
  const { name } = CURRENCIES[currency]
  const parts = [received > 0 && `${formatMoney(received, currency)} received`, spent > 0 && `${formatMoney(spent, currency)} spent`, committed > 0 && `${formatMoney(committed, currency)} still to pay`].filter(Boolean)
  return (
    <section aria-label={`Budget in ${name.toLowerCase()}`}>
      <h2>{name}</h2>
      <div className="panel no-budget"><p>{parts.join(', ')}{parts.length > 0 && '. '}<span className="hint">It has no budget yet.</span></p>{onOpen && <button className="light" onClick={() => onOpen({ kind: 'category', category: null, currency })}>Add category</button>}</div>
    </section>
  )
}

function Start({ onStart, onOwn }: { onStart: () => Promise<string | null>; onOwn: () => void }) {
  const [isBusy, setBusy] = useState(false)
  return (
    <div className="panel empty">
      <h2>Give your money a purpose</h2>
      <p>A budget says what this month is for. It never changes what you received or spent. Begin with ten usual categories. The payments you planned give the first amounts, and you can change everything later.</p>
      <button className="primary" disabled={isBusy} onClick={() => { setBusy(true); void onStart().then(() => setBusy(false)) }}>Start with usual categories</button>
      <button className="light" onClick={onOwn}>Make my own</button>
    </div>
  )
}

type OneProps = Pick<Props, 'plan' | 'goalOf' | 'onOpen' | 'onSpend' | 'onSave'> & { savings: Savings; budget: Budget; isPast: boolean; isAlone: boolean }
function OneBudget({ budget, plan, savings, isPast, isAlone, goalOf, onOpen, onSpend, onSave }: OneProps) {
  const [problem, setProblem] = useState('')
  const { currency, month, lines, received, planned, carriedIn, spent, setAside, committed, unknown, unallocated, spendable, allocated, outside, outsideSavings } = budget
  const money = (amount: number) => formatMoney(amount, currency)
  const { name } = CURRENCIES[currency]
  const isWaiting = unallocated < 0 && planned >= -unallocated
  const again = isPast ? [] : likeLastMonth(month, currency, plan, nowInstant())
  const history = plan.moves.filter((m) => m.month === month && m.currency === currency).sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
  return (
    <section className="budget" aria-label={`Budget in ${name.toLowerCase()}`}>
      {!isAlone && <h2>{name}</h2>}
      <div className="panel spendable">
        <p className="what">{spendable >= 0 && isPast ? `Left in ${nameOf(month)}` : spendableWords(budget)}</p>
        <p className="figure">{money(Math.abs(spendable))}</p>
        <p className="hint">Received{carriedIn > 0 && `, plus what ${nameOf(addMonths(month, -1))} left`}, minus spent, put aside and still to pay. It is not your bank balance.</p>
        <dl>
          <div><dt>Received</dt><dd>{money(received)}</dd></div>
          {carriedIn > 0 && <div><dt>From {nameOf(addMonths(month, -1))}</dt><dd>{money(carriedIn)}</dd></div>}
          <div><dt>Spent</dt><dd>{money(spent)}</dd></div>
          {setAside !== 0 && <div><dt>{setAside > 0 ? 'Put aside' : 'Taken back from savings'}</dt><dd>{money(Math.abs(setAside))}</dd></div>}
          <div><dt>Still to pay</dt><dd>{money(committed)}{unknown > 0 && <small> and {unknown} without an amount</small>}</dd></div>
          {planned > 0 && <div className="planned"><dt>Expected, not received</dt><dd>{money(planned)}</dd></div>}
        </dl>
        {planned > 0 && <p className="hint">Expected money is in no other number here until it arrives.</p>}
      </div>

      <div className={unallocated < 0 && !isWaiting ? 'purpose is-over' : 'purpose'}>
        <div>
          <p><strong>{unallocated >= 0 ? `${money(unallocated)} without a purpose` : `${money(-unallocated)} ${isWaiting ? 'waits for money that has not arrived' : 'more than you received'}`}</strong></p>
          <p className="hint">{unallocated >= 0 ? `${money(allocated)} already has one.` : isWaiting ? 'Your expected income covers it, once it arrives.' : 'Lower a category, or wait for more income.'}</p>
        </div>
        {!isPast && lines.length > 0 && <button className="small" onClick={() => onOpen({ kind: 'move', currency, fromId: null })}>Move money</button>}
      </div>
      {again.length > 0 && <button className="light copy" onClick={() => onOpen({ kind: 'copy', moves: again, currency })}>Use the amounts of {nameOf(addMonths(month, -1))}</button>}

      <h2 className="categories-title">Categories{!isPast && <button className="link" onClick={() => onOpen({ kind: 'category', category: null, currency })}>Add category</button>}</h2>
      {lines.length > 0 && (
        <ul className="panel envelopes">
          {lines.map((l) => <Envelope key={l.category.id} line={l} goal={l.category.pocketId === null ? undefined : goalOf(l.category.pocketId)} isPast={isPast} onOpen={() => onOpen({ kind: 'category', category: l.category, currency })} onSpend={isPast || l.category.kind === 'savings' ? undefined : () => onSpend(l.category.covers[0]!)} />)}
        </ul>
      )}
      {(outside.length > 0 || outsideSavings !== 0) && (
        <div className="outside">
          <h3>Not in a category</h3>
          <p className="hint">It comes out of the money without a purpose.</p>
          <ul>
            {outside.map(({ kind, actual, committed }) => (
              <li key={kind}><span><span className="capital">{kind}</span><small>{[actual > 0 && 'spent', committed > 0 && `${money(committed)} to pay`].filter(Boolean).join(', ')}</small></span><strong>{money(actual + committed)}</strong>{!isPast && <button className="light" onClick={() => onOpen({ kind: 'category', category: null, currency, covers: kind })}>Budget it</button>}</li>
            ))}
            {outsideSavings !== 0 && <li><span>Savings<small>put aside in other pockets</small></span><strong>{money(outsideSavings)}</strong></li>}
          </ul>
        </div>
      )}
      {history.length > 0 && (
        <details className="fold">
          <summary>Changes in {nameOf(month)}</summary>
          <ul className="budget-history">
            {history.map((m) => (
              <li key={m.id}>
                <span>{describeMove(m, plan)}<small>{formatDate(dateInParis(m.recordedAt), { day: 'numeric', month: 'short' })}</small></span>
                <strong>{money(m.amount)}</strong>
                {!isPast && m.kind === 'carry' && m.toId === null && <ConfirmButton label={`Open ${nameOf(addMonths(month, -1))} again`} confirm="Take back what it brought?" disabled={false} onConfirm={() => {
                  setProblem('')
                  try { void onSave({ remove: reopen(addMonths(month, -1), currency, plan, savings) }) } catch (cause) { setProblem(messageOf(cause)) }
                }} />}
                {!isPast && canUndo(m, plan) && <button className="light" onClick={() => void onSave({ remove: { budgetMoves: [m] } })}>Undo<span className="visually-hidden"> {describeMove(m, plan)}</span></button>}
              </li>
            ))}
          </ul>
          {problem && <p role="alert" className="error">{problem}</p>}
        </details>
      )}
    </section>
  )
}

function describeMove(m: BudgetMove, plan: BudgetPlan): string {
  const name = (id: string | null) => (id === null ? 'no purpose' : plan.categories.find((c) => c.id === id)?.name ?? 'a category')
  if (m.kind === 'carry') return `${nameOf(addMonths(m.month, -1))} left it for ${name(m.toId)}`
  return m.fromId === null ? `For ${name(m.toId)}` : m.toId === null ? `Back from ${name(m.fromId)}` : `From ${name(m.fromId)} to ${name(m.toId)}`
}

/** One category as a bar: what is gone, what is promised, and what is left. */
function Envelope({ line, goal, isPast, onOpen, onSpend }: { line: Line; goal?: string; isPast: boolean; onOpen: () => void; onSpend?: () => void }) {
  const { category, allocated, carried, actual, committed, unknown, remaining, byCard, fromSavings } = line
  const money = (amount: number) => formatMoney(amount, category.currency)
  const isSavings = category.kind === 'savings'
  const whole = Math.max(allocated, actual + committed, 1)
  const facts = [
    allocated > 0 && `${money(allocated)} budgeted`,
    isSavings ? (category.pocketId === null ? 'its pocket was deleted' : `${money(Math.max(0, actual))} put aside`) : `${money(actual)} spent`,
    committed > 0 && `${money(committed)} to pay`, unknown > 0 && `${unknown} to pay without an amount`, carried > 0 && `${money(carried)} from last month`,
    byCard > 0 && `${money(byCard)} more with the meal card`, fromSavings > 0 && `${money(fromSavings)} more from savings`, goal && `for ${goal}`,
  ].filter(Boolean)
  return (
    <li aria-label={category.name}>
      <button className="envelope" onClick={onOpen} aria-label={`Open ${category.name}`}>
        <span className="envelope-top">
          <strong>{category.name}</strong>
          <span className="left">{allocated === 0 && remaining === 0 ? 'No amount yet' : remaining >= 0 ? <><strong>{money(remaining)}</strong> {isSavings ? 'to go' : 'left'}</> : <><strong>{money(-remaining)}</strong> {isSavings ? 'extra' : 'over'}</>}</span>
        </span>
        <span className={remaining < 0 && !isSavings ? 'bar is-over' : allocated === 0 && remaining === 0 ? 'bar is-unset' : 'bar'} aria-hidden="true">
          <i className="gone" style={{ width: `${(Math.max(0, actual) / whole) * 100}%` }} /><i className="promised" style={{ width: `${(committed / whole) * 100}%` }} />
        </span>
        <span className="hint">{facts.join(', ')}</span>
      </button>
      {onSpend && !isPast && <button className="light spend" aria-label={`Add an expense in ${category.name}`} onClick={onSpend}><Icon name="add" /></button>}
    </li>
  )
}
