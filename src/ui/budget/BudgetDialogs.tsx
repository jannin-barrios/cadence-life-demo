import { useState } from 'react'
import type { Changes } from '../../data/Repository'
import {
  allocate, allocatedTo, categoriesOf, closeMonth, createCategory, editCategory, endCategory, proposeClosing, reallocate, ROLLOVERS,
  type Budget, type BudgetCategory, type BudgetMove, type BudgetPlan, type CategoryInput, type Rollover,
} from '../../domain/budget'
import { addMonths, formatDate, monthRange, type IsoDate } from '../../domain/dates'
import { amountToText, CURRENCIES, formatMoney, MONEY_CATEGORIES, parseAmount, type Currency } from '../../domain/money'
import { twinOf } from '../../domain/sameOne'
import { createPocket, type Savings } from '../../domain/savings'
import { AmountFields } from '../AmountFields'
import { Dialog, readForm } from '../Dialog'
import { useOnce, useSure } from '../useOnce'
import type { BudgetRequest } from './BudgetView'

type Props = { request: BudgetRequest; plan: BudgetPlan; savings: Savings; month: IsoDate; today: IsoDate; usedKinds: string[]; /** The budget as it is stored now. */ latest: () => Promise<BudgetPlan>; save: (changes: Changes) => Promise<string | null>; onClose: () => void }
const nameOf = (month: IsoDate) => formatDate(month, { month: 'long' })
/** An empty amount in a budget is zero: nothing was set. */
const amountOrZero = (typed: string, currency: Currency) => (/^\s*0*(?:[.,]0*)?\s*$/.test(typed) ? 0 : parseAmount(typed, currency))

export function BudgetDialogs(props: Props) {
  const { request } = props
  if (request.kind === 'category') return <CategoryDialog {...props} {...request} />
  if (request.kind === 'move') return <MoveDialog {...props} {...request} />
  if (request.kind === 'close') return <CloseDialog {...props} budget={request.budget} />
  return <CopyDialog {...props} moves={request.moves} />
}

function CategoryDialog({ category, currency: first, covers: suggested, plan, savings, month, today, usedKinds, latest, save, onClose }: Props & { category: BudgetCategory | null; currency: Currency; covers?: string }) {
  const has = category ? allocatedTo(category.id, plan.moves, month) : 0
  const [currency, setCurrency] = useState<Currency>(category?.currency ?? first)
  const [amount, setAmount] = useState(has > 0 ? amountToText(has, currency) : '')
  const [amountAtFirst] = useState(amount)
  const [kind, setKind] = useState<BudgetCategory['kind']>(category?.kind ?? 'spending')
  const [name, setName] = useState(category?.name ?? (suggested ? suggested.charAt(0).toUpperCase() + suggested.slice(1) : ''))
  const [covers, setCovers] = useState<string[]>(category?.covers ?? (suggested ? [suggested] : []))
  const [rollover, setRollover] = useState<Rollover>(category?.rollover ?? 'release')
  const pockets = savings.pockets.filter((p) => p.currency === currency)
  const isPast = monthRange(month).to < today
  const taken = new Map(categoriesOf(plan, month, currency).filter((c) => c.id !== category?.id).flatMap((c) => c.covers.map((k) => [k, c.name] as const)))
  const kinds = [...new Set([...covers, ...MONEY_CATEGORIES.expense, ...usedKinds])].filter((k) => !taken.has(k))
  const ownKind = name.trim().toLowerCase()
  const toMonth = monthRange(month).from
  const once = useOnce()
  const nameField = <label>Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus={!category} autoComplete="off" /></label>

  return (
    <Dialog
      title={category ? category.name : 'New category'}
      onClose={onClose}
      danger={category && !isPast ? { label: 'Remove', confirm: `Remove from ${nameOf(month)} on?`, run: () => {
        const ended = endCategory(category, plan, toMonth, once.at())
        return save({ budgetCategories: ended.save, budgetMoves: ended.moves, remove: { budgetCategories: ended.remove } })
      } } : undefined}
      onSubmit={async (form) => {
        const { text } = readForm(form)
        const chosen = text('pocket')
        // A new pocket is only a name until you put money in it.
        const pocket = kind === 'savings' && chosen === 'new' ? once.as(createPocket({ name, target: null, note: '' }, currency), 'pocket') : null
        const input: CategoryInput = { name, currency, kind, rollover, covers: covers.length === 0 && kind === 'spending' && !taken.has(ownKind) ? [ownKind] : covers, pocketId: pocket?.id ?? (chosen === '' ? null : chosen) }
        if (kind === 'savings' && input.pocketId === null) return 'Choose its pocket.'
        // The amount becomes what you typed, whatever your other device gave it in the meantime.
        const stored = await latest()
        const others = { ...stored, categories: once.others(stored.categories) }
        const saved = category ? editCategory(category, input, others, toMonth) : once.as(createCategory(input, others, toMonth), 'category', stored.categories)
        const next = { ...stored, categories: [...others.categories.filter((c) => c.id !== saved.id), saved] }
        const move = isPast || (category && amount === amountAtFirst) ? null : allocate(saved, amountOrZero(amount, currency), toMonth, next, once.at())
        return save({ ...(pocket ? { pockets: [pocket] } : {}), budgetCategories: [saved], budgetMoves: move ? [move] : [] })
      }}
    >
      {!category && (
        <fieldset className="choice">
          <legend className="visually-hidden">Spending or savings</legend>
          <label><input type="radio" name="kind" checked={kind === 'spending'} onChange={() => setKind('spending')} />Spending</label>
          <label><input type="radio" name="kind" checked={kind === 'savings'} onChange={() => setKind('savings')} />Savings</label>
        </fieldset>
      )}
      {!category && nameField}
      {!isPast && <AmountFields {...{ amount, currency }} onAmount={setAmount} onCurrency={category ? undefined : setCurrency} autoFocus={category !== null} ifEmpty={`Its amount for ${nameOf(month)}. It can stay empty.`} />}
      {category && has > 0 && !isPast && <p className="hint">Only {nameOf(month)} changes. The difference comes from, or goes back to, the money without a purpose.</p>}
      {category && nameField}
      {kind === 'savings' ? (
        <label>
          Pocket
          <select name="pocket" defaultValue={category?.pocketId ?? (pockets.length === 0 ? 'new' : '')}>
            <option value="">Choose one</option>
            {pockets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="new">A new pocket with this name</option>
          </select>
          <span className="hint">It counts as done when you put money aside in the pocket. That is a transfer, not an expense.</span>
        </label>
      ) : (
        <fieldset className="chips">
          <legend>Spending that counts here</legend>
          {kinds.map((k) => <label key={k}><input type="checkbox" checked={covers.includes(k)} onChange={() => setCovers(covers.includes(k) ? covers.filter((c) => c !== k) : [...covers, k])} />{k}</label>)}
          {covers.length === 0 && ownKind !== '' && !taken.has(ownKind) && <p className="hint">Without a choice, it gets its own kind: {ownKind}. You can then choose it for an expense.</p>}
        </fieldset>
      )}
      <label>
        When a month ends, what is left
        <select value={rollover} onChange={(e) => setRollover(e.target.value as Rollover)}>
          {(Object.keys(ROLLOVERS) as Rollover[]).filter((r) => kind === 'spending' || r !== 'save').map((r) => <option key={r} value={r}>{ROLLOVERS[r]}</option>)}
        </select>
        <span className="hint">You confirm it every time. Nothing moves by itself.</span>
      </label>
      {kind === 'spending' && rollover === 'save' && (
        <label>
          Savings pocket
          <select name="pocket" defaultValue={category?.pocketId ?? ''} required>
            <option value="">Choose one</option>
            {pockets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {pockets.length === 0 && <span className="hint">You have no pocket in {CURRENCIES[currency].name.toLowerCase()} yet. Add one under Savings first.</span>}
        </label>
      )}
    </Dialog>
  )
}

function MoveDialog({ currency, fromId, plan, month, latest, save, onClose }: Props & { currency: Currency; fromId: string | null }) {
  const categories = categoriesOf(plan, month, currency)
  const [from, setFrom] = useState(fromId ?? '')
  const [to, setTo] = useState(categories.find((c) => c.id !== fromId)?.id ?? '')
  const [amount, setAmount] = useState('')
  const once = useOnce()
  const isSure = useSure()
  let typed = 0
  try { typed = amountOrZero(amount, currency) } catch { /* the field already explains it */ }
  const preview = [[from, -typed], [to, typed]].flatMap(([id, change]) => {
    const category = categories.find((c) => c.id === id)
    if (!category || typed === 0) return []
    const has = allocatedTo(category.id, plan.moves, month)
    return [`${category.name}: ${formatMoney(has, currency)} becomes ${formatMoney(has + (change as number), currency)}`]
  })
  const places = <><option value="">Money without a purpose</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}, {formatMoney(allocatedTo(c.id, plan.moves, month), currency)}</option>)}</>
  return (
    <Dialog title="Move money" submitLabel="Move" onClose={onClose}
      onSubmit={async () => {
        const stored = await latest()
        const move = once.as(reallocate({ month, currency, fromId: from || null, toId: to || null, amount: parseAmount(amount, currency) }, { ...stored, moves: once.others(stored.moves) }, once.at()), 'budget move', stored.moves)
        const twin = twinOf(stored.moves, move, ['month', 'currency', 'kind', 'fromId', 'toId', 'amount'])
        return (twin && isSure(`${from} ${to} ${move.amount}`, `You already wrote this ${formatMoney(move.amount, currency)} moments ago. If it is another one, press Move again.`)) ?? save({ budgetMoves: [move] })
      }}>
      <label>From<select value={from} onChange={(e) => setFrom(e.target.value)}>{places}</select></label>
      <label>To<select value={to} onChange={(e) => setTo(e.target.value)}>{places}</select></label>
      <AmountFields {...{ amount, currency }} onAmount={setAmount} />
      <p className="hint" role="status">{preview.length > 0 ? `${preview.join('. ')}.` : 'It changes only what the money is for. No income or expense is added.'}</p>
    </Dialog>
  )
}

function CopyDialog({ moves, plan, month, save, onClose }: Props & { moves: BudgetMove[] }) {
  return (
    <Dialog title={`Like ${nameOf(addMonths(month, -1))}`} submitLabel="Use these amounts" onClose={onClose} onSubmit={() => save({ budgetMoves: moves })}>
      <ul className="budget-history">{moves.map((m) => <li key={m.id}><span>{plan.categories.find((c) => c.id === m.toId)?.name}</span><strong>{formatMoney(m.amount, m.currency)}</strong></li>)}</ul>
      <p className="hint">Only the categories without an amount in {nameOf(month)}. You can change each one afterwards.</p>
    </Dialog>
  )
}

function CloseDialog({ budget, plan, savings, today, save, onClose }: Props & { budget: Budget }) {
  const { currency } = budget
  const proposal = proposeClosing(budget)
  const [typed, setTyped] = useState(() => proposal.parts.map((p) => amountToText(p.amount, currency)))
  const next = nameOf(addMonths(budget.month, 1))
  const once = useOnce()
  const read = () => proposal.parts.map((p, i) => ({ ...p, amount: amountOrZero(typed[i]!, currency) }))
  let free: number | null = null
  try { free = proposal.leftover - read().reduce((sum, p) => sum + p.amount, 0) } catch { /* one amount is not finished */ }
  return (
    <Dialog title={`Close ${nameOf(budget.month)}`} submitLabel={`Close ${nameOf(budget.month)}`} onClose={onClose}
      onSubmit={() => Promise.resolve().then(() => save(closeMonth(budget, read(), plan, today, once.at())))}>
      <p>{nameOf(budget.month)} ended with <strong>{formatMoney(proposal.leftover, currency)}</strong>. These are your own rules. Change any amount.</p>
      {proposal.isShort && <p className="hint">Some categories went over, so there is less than the others had left.</p>}
      {proposal.parts.map((p, i) => (
        <label key={p.category.id}>
          {p.how === 'keep' ? `${p.category.name} keeps` : `${p.category.name}, to ${savings.pockets.find((s) => s.id === p.category.pocketId)?.name ?? 'savings'}`}
          <input inputMode="decimal" value={typed[i]} onChange={(e) => setTyped(typed.map((t, n) => (n === i ? e.target.value : t)))} autoComplete="off" />
        </label>
      ))}
      <p role="status">{free === null ? 'Write amounts such as 12 or 12,50.' : free < 0 ? `That is ${formatMoney(-free, currency)} more than there is.` : `${formatMoney(free, currency)} starts ${next} without a purpose.`}</p>
      {proposal.parts.some((p) => p.how === 'save') && <p className="hint">Savings are written down as put aside today. Move them in your bank too: Cadence cannot do that.</p>}
      <p className="hint">{nameOf(budget.month)} stays as it is.</p>
    </Dialog>
  )
}
