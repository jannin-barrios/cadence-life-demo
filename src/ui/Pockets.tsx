import { useState } from 'react'
import type { Repository } from '../data/Repository'
import { formatDate, type IsoDate } from '../domain/dates'
import { amountToText, formatMoney, parseAmount, type Currency } from '../domain/money'
import { assertHeld, createMove, createPocket, editPocket, stateOfPocket, type Pocket, type PocketMove, type Savings } from '../domain/savings'
import { twinOf } from '../domain/sameOne'
import { AmountFields } from './AmountFields'
import { Dialog, readForm } from './Dialog'
import { useOnce, useSure } from './useOnce'
import './pockets.css'

type Change = (action: () => Promise<void>) => Promise<string | null>
/** What is open on top of a list of pockets. */
export type PocketRequest = { kind: 'new' } | { kind: 'edit' | 'in' | 'out'; pocket: Pocket }

/** The budget, what is really saved and what is missing: three numbers that are never mixed. */
export function PocketFacts({ pocket, savings }: { pocket: Pocket; savings: Savings }) {
  const { saved, spent, held, toGo } = stateOfPocket(pocket, savings)
  const money = (amount: number) => formatMoney(amount, pocket.currency)
  return (
    <>
      {pocket.target !== null && <progress max={pocket.target} value={Math.min(Math.max(saved, 0), pocket.target)} aria-label={`Saved in ${pocket.name}`} />}
      <dl className="pocket-facts">
        <div><dt>Saved</dt><dd>{money(saved)}</dd></div>
        <div><dt>Budget</dt><dd>{pocket.target === null ? 'Not decided' : money(pocket.target)}</dd></div>
        {toGo !== null && <div><dt>To go</dt><dd>{money(toGo)}</dd></div>}
        {spent > 0 && <div><dt>Paid from it</dt><dd>{money(spent)}</dd></div>}
        {spent > 0 && <div><dt>Still inside</dt><dd>{money(held)}</dd></div>}
      </dl>
    </>
  )
}

/** Savings on the Money screen. */
export function Pockets({ savings, onOpen }: { savings: Savings; onOpen: (request: PocketRequest) => void }) {
  return (
    <section className="pockets" aria-label="Savings">
      <h2>Savings<button className="link" onClick={() => onOpen({ kind: 'new' })}>Add pocket</button></h2>
      {savings.pockets.length === 0 && <div className="panel"><p className="hint">Keep money apart for one thing, such as a trip or an emergency. A budget is only a plan: it counts as saved when you say that you put it aside.</p></div>}
      {savings.pockets.length > 0 && (
        <ul className="panel">
          {[...savings.pockets].sort((a, b) => a.name.localeCompare(b.name)).map((pocket) => (
            <li key={pocket.id} aria-label={pocket.name}>
              <button className="title" aria-label={`Open ${pocket.name}`} onClick={() => onOpen({ kind: 'edit', pocket })}>{pocket.name}</button>
              <PocketFacts {...{ pocket, savings }} />
              <div className="actions">
                <button className="small" onClick={() => onOpen({ kind: 'in', pocket })}>Put aside</button>
                {stateOfPocket(pocket, savings).held > 0 && <button className="light" onClick={() => onOpen({ kind: 'out', pocket })}>Take back</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

type DialogProps = { request: PocketRequest; savings: Savings; repository: Repository; change: Change; today: IsoDate; onClose: () => void }
export function PocketDialogs(props: DialogProps) {
  const { request } = props
  return request.kind === 'in' || request.kind === 'out' ? <MoveDialog {...props} kind={request.kind} pocket={request.pocket} /> : <PocketDialog {...props} pocket={request.kind === 'edit' ? request.pocket : null} />
}

function MoveDialog({ kind, pocket, savings, repository, change, today, onClose }: DialogProps & { kind: PocketMove['kind']; pocket: Pocket }) {
  const [amount, setAmount] = useState('')
  const { held } = stateOfPocket(pocket, savings)
  const once = useOnce()
  const isSure = useSure()
  return (
    <Dialog
      title={kind === 'in' ? `Put aside for ${pocket.name}` : `Take back from ${pocket.name}`}
      submitLabel={kind === 'in' ? 'Put aside' : 'Take back'}
      onClose={onClose}
      onSubmit={async (form) => {
        const { text } = readForm(form)
        const written = createMove({ pocketId: pocket.id, kind, amount: parseAmount(amount, pocket.currency), date: text('date'), note: text('note') }, once.at())
        const stored = await repository.savings() // what is there now, also from your other device
        const move = once.as(written, 'pocket move', stored.moves)
        const twin = twinOf(stored.moves, move, ['pocketId', 'kind', 'amount', 'date'])
        const question = twin && isSure(`${move.amount} ${move.date}`, `You already wrote this ${formatMoney(move.amount, pocket.currency)} moments ago. If it is another one, press the button again.`)
        if (question) return question
        if (kind === 'out') assertHeld(pocket.id, { ...stored, moves: [...once.others(stored.moves), move] })
        return change(() => repository.save({ pocketMoves: [move] }))
      }}
    >
      <p className="hint">{kind === 'in' ? 'Write it down once you have really moved it. Cadence does not move money for you.' : `There is ${formatMoney(held, pocket.currency)} inside. To pay for the thing itself, add an expense and choose this pocket instead.`}</p>
      <AmountFields {...{ amount }} currency={pocket.currency} onAmount={setAmount} autoFocus />
      <label>Date<input name="date" type="date" defaultValue={today} max={today} required /></label>
      <label>Note (optional)<input name="note" maxLength={500} autoComplete="off" /></label>
    </Dialog>
  )
}

function PocketDialog({ pocket, savings, repository, change, onClose }: DialogProps & { pocket: Pocket | null }) {
  const [currency, setCurrency] = useState<Currency>(pocket?.currency ?? 'EUR')
  const [target, setTarget] = useState(pocket?.target ? amountToText(pocket.target, pocket.currency) : '')
  const [removed, setRemoved] = useState<PocketMove[]>([])
  const once = useOnce()
  const isSure = useSure()
  const moves = savings.moves.filter((m) => m.pocketId === pocket?.id && !removed.includes(m)).sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt))
  return (
    <Dialog
      title={pocket ? pocket.name : 'New pocket'}
      onClose={onClose}
      danger={pocket ? { label: 'Delete', confirm: moves.length > 0 ? 'Delete it and its movements?' : 'Delete for good?', run: () => change(() => repository.save({ remove: { pockets: [pocket], pocketMoves: savings.moves.filter((m) => m.pocketId === pocket.id) } })) } : undefined}
      onSubmit={async (form) => {
        const { text } = readForm(form)
        const input = { name: text('name'), target: target.trim() === '' ? null : parseAmount(target, currency), note: text('note') }
        if (pocket) assertHeld(pocket.id, { ...savings, moves: savings.moves.filter((m) => !removed.includes(m)) })
        const { pockets } = await repository.savings()
        const saved = pocket ? editPocket(pocket, input) : once.as(createPocket(input, currency), 'pocket', pockets)
        const twin = pocket ? null : twinOf(pockets, saved, ['name', 'currency'])
        const question = twin && isSure(saved.name, `You already have a pocket called ${twin.name}. If you want another one, press the button again.`)
        if (question) return question
        return change(() => repository.save({ pockets: [saved], remove: { pocketMoves: removed } }))
      }}
    >
      <label>What it is for<input name="name" defaultValue={pocket?.name} maxLength={200} required autoFocus={!pocket} autoComplete="off" /></label>
      <AmountFields amount={target} onAmount={setTarget} currency={currency} onCurrency={pocket ? undefined : setCurrency} ifEmpty="Its budget. Leave it empty until you decide it." />
      <label>Note (optional)<input name="note" defaultValue={pocket?.note} maxLength={500} autoComplete="off" /></label>
      {moves.length > 0 && (
        <ul className="pocket-moves" aria-label="Movements">
          {moves.map((m) => (
            <li key={m.id}>
              <span>{m.kind === 'in' ? 'Put aside' : 'Taken back'}<small>{[formatDate(m.date, { day: 'numeric', month: 'short', year: 'numeric' }), m.note].filter(Boolean).join(', ')}</small></span>
              <strong>{m.kind === 'in' ? '+' : '−'}{formatMoney(m.amount, currency)}</strong>
              <button type="button" className="light" onClick={() => setRemoved([...removed, m])}>Remove<span className="visually-hidden"> {formatMoney(m.amount, currency)}</span></button>
            </li>
          ))}
        </ul>
      )}
      {removed.length > 0 && <p className="hint" role="status">{removed.length === 1 ? 'One movement goes' : `${removed.length} movements go`} once you save.</p>}
      {pocket && <p className="hint">What you paid from it stays in your expenses, whatever happens to the pocket.</p>}
    </Dialog>
  )
}
