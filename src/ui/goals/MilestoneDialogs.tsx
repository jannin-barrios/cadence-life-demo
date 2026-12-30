import { useState } from 'react'
import { moved, type AnnualGoal } from '../../domain/annualGoal'
import { dateInParis, formatDate, nowInstant, type IsoDate } from '../../domain/dates'
import { EXERCISES, type Exercise } from '../../domain/exercise'
import { aimFor, createMilestone, describeRule, editMilestone, evidenceOf, LONGEST_WHY, marksItself, reach, reopen, standingOf, tripMilestones, monthsIn, SHARES, weeksIn, type Entry, type Milestone, type Proof, type Rule, type Share } from '../../domain/milestone'
import { amountToText, parseAmount, type Currency } from '../../domain/money'
import { LANGUAGES, type Language } from '../../domain/reading'
import { seriesList, seriesOf, stateOf } from '../../domain/routine'
import { createPocket, type Pocket } from '../../domain/savings'
import { AmountFields } from '../AmountFields'
import { Dialog, readForm } from '../Dialog'

type SaveGoal = (goal: AnnualGoal, pockets?: Pocket[]) => Promise<string | null>
const replaced = (goal: AnnualGoal, milestone: Milestone): AnnualGoal => ({ ...goal, milestones: goal.milestones.map((m) => (m.id === milestone.id ? milestone : m)) })
const fullDay = (date: IsoDate) => formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' })

const describeEntry = (e: Entry) =>
  e.what === 'notDone' ? `Not done by ${fullDay(e.on!)}. It stayed open` : e.what === 'reopened' ? (e.by === 'cadence' ? 'Open again, because its records changed' : 'You said it was not reached') : e.what === 'date' ? `You changed the day to ${fullDay(e.on!)}` : `${e.by === 'cadence' ? 'Cadence marked it' : 'You marked it'} as reached on ${fullDay(e.on!)}`

type Props = { goal: AnnualGoal; milestone: Milestone; proof: Proof; today: IsoDate; onClose: () => void; onEdit: () => void; onSave: SaveGoal }

/** One milestone: how it is checked, what the records say now, everything that was ever decided about it, and your word. */
export function MilestoneSheet({ goal, milestone, proof, today, onClose, onEdit, onSave }: Props) {
  const [why, setWhy] = useState('')
  const [target, setTarget] = useState(milestone.targetOn ?? '')
  const { rule, doneOn, history } = milestone
  const evidence = rule && evidenceOf(goal, rule, proof)
  const standing = standingOf(milestone, evidence)
  const [isOfficial, setIsOfficial] = useState(milestone.isOfficial)
  const isChanged = target !== (milestone.targetOn ?? '') || isOfficial !== milestone.isOfficial
  const aimed = (m: Milestone) => replaced(goal, aimFor(m, target || null, isOfficial)) // a date you changed is kept, whichever button you use
  return (
    <Dialog
      title={milestone.title}
      submitLabel={doneOn ? 'Save' : 'Mark as reached'}
      onClose={onClose}
      danger={doneOn ? { label: 'Not reached', confirm: 'Open it again?', run: () => onSave(aimed(reopen(milestone, why, nowInstant(), standing === 'check' ? 'cadence' : 'you'))) } : undefined}
      onSubmit={async (form) => onSave(aimed(reach(milestone, readForm(form).text('on'), why, nowInstant(), today)))}
    >
      <div className="how-checked">
        <p><strong>{rule === null ? 'You confirm it' : marksItself(milestone) ? 'Checked from your records' : 'Your records, and then your word'}</strong><span>{rule ? `${describeRule(rule, nameIn(proof))}.` : 'Only you can say that it is reached.'}</span></p>
        {milestone.note && <p>{milestone.note}</p>}
        {evidence && <p>{evidence.blocked || (evidence.metOn ? evidence.why : `${evidence.text}.`)}</p>}
        {evidence?.notes.map((note) => <p key={note} className="hint">{note}</p>)}
        {standing === 'check' && <p role="status">Its records no longer prove it. Nothing was undone: keep it, or open it again. Once open, your records can prove it again.</p>}
        {rule && milestone.byItself && !marksItself(milestone) && doneOn === null && <p className="hint">You opened it again, so Cadence will not mark it by itself any more.</p>}
        <button type="button" className="link" onClick={onEdit}>Change the milestone</button>
      </div>
      <div className="target-date">
        {/* Enter would mark the milestone, so here it only saves the date. */}
        <label>Target date<input type="date" value={target} onChange={(e) => setTarget(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (isChanged) void onSave(aimed(milestone)) } }} /></label>
        {target !== '' && <label className="tick"><input type="checkbox" checked={isOfficial} onChange={(e) => setIsOfficial(e.target.checked)} />This is an official date, from a race, an exam or a booking</label>}
        {isChanged && <button type="button" className="small" onClick={() => void onSave(aimed(milestone))}>{target === '' ? 'Remove the date' : 'Save the date'}</button>}
        <p className="hint">{milestone.targetOn === null ? 'Not set yet. It is only for planning, and no date marks a milestone.' : marksItself(milestone) ? 'It is only your plan. It is not in the calendar, because your records mark this one.' : 'It is only your plan, and the calendar shows it on that day. No date marks a milestone.'}</p>
      </div>
      <label>Day it was reached<input name="on" type="date" defaultValue={doneOn ?? evidence?.metOn ?? today} max={today} required /></label>
      <label>{doneOn ? 'Why you change it (optional)' : 'What shows it (optional)'}<textarea rows={2} maxLength={LONGEST_WHY} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={doneOn ? undefined : 'A certificate, a test, a result, a link'} /></label>
      {(history.length > 0 || doneOn) && (
        <div>
          <h3 className="history-title">History</h3>
          <ol className="milestone-history">
            {history.length === 0 && <li>Reached on {fullDay(doneOn!)}, before Cadence kept a history.</li>}
            {history.map((e, i) => <li key={i}><strong>{describeEntry(e)}</strong>{e.why && <span>{e.why}</span>}<small>Written on {fullDay(dateInParis(e.at))}</small></li>)}
          </ol>
        </div>
      )}
    </Dialog>
  )
}

/** The name of a pocket, a weekly goal or a routine. */
const nameIn = ({ savings, goals, routines }: Pick<Proof, 'savings' | 'goals' | 'routines'>) => (id: string) =>
  savings?.pockets.find((p) => p.id === id)?.name ?? goals.find((g) => g.id === id)?.title ?? routines.findLast((r) => seriesOf(r) === id)?.title

const KINDS: Record<'you' | Rule['kind'], string> = {
  you: 'I confirm it', distance: 'A distance in one session', weeks: 'A steady rhythm, by week', months: 'A steady rhythm, by month', sessions: 'A number of sessions', time: 'Hours logged', saved: 'Money put aside', books: 'Books finished', reading: 'A reading habit', readings: 'Reading sessions', readingTime: 'Hours of reading',
}

type Counted = Extract<Rule, { exercises: Exercise[] }> | Extract<Rule, { kind: 'time' }>
const countsLinked = (rule: Rule | null): rule is Counted => rule !== null && (rule.kind === 'time' || 'exercises' in rule)

type EditProps = { goal: AnnualGoal; milestone: Milestone | null; proof: Proof; today: IsoDate; onClose: () => void; onSave: SaveGoal }

/** Adds or changes one milestone. What you already reached, and its history, stay as they are. */
export function MilestoneDialog({ goal, milestone, proof, today, onClose, onSave }: EditProps) {
  const pockets = proof.savings!.pockets
  const rule = milestone?.rule ?? null
  const [kind, setKind] = useState<keyof typeof KINDS>(rule?.kind ?? 'you')
  const [from, setFrom] = useState(rule && 'from' in rule ? rule.from : `${goal.year}-01-01`)
  const [to, setTo] = useState(rule && 'to' in rule ? rule.to : `${goal.year}-03-31`)
  const place = milestone ? goal.milestones.findIndex((m) => m.id === milestone.id) : goal.milestones.length
  const [exercises, setExercises] = useState<Exercise[]>(rule && 'exercises' in rule ? rule.exercises : [])
  const byMonth = kind === 'months'
  const most = from && to && from <= to ? (byMonth ? monthsIn : weeksIn)(from, to).length : null
  const [pocketId, setPocketId] = useState(rule?.kind === 'saved' ? rule.pocketId ?? 'all' : '')
  // What a reached part of a budget came to is written by Cadence, so the form shows the part and not the amount.
  const [part, setPart] = useState<string>(rule?.kind === 'saved' ? (rule.share === undefined && rule.amount !== undefined ? 'amount' : String(rule.share ?? 100)) : '100')
  const [amount, setAmount] = useState('')
  const pocket = pockets.find((p) => p.id === pocketId)
  const currency = pocket?.currency ?? 'EUR'
  const askedAmount = amount || (rule?.kind === 'saved' && rule.share === undefined && rule.amount !== undefined ? amountToText(rule.amount, currency) : '')
  // Everything linked to the goal, each series once.
  const linked = [...new Map([
    ...proof.routines.filter((r) => r.annualGoalIds.includes(goal.id) && !r.proposed).map((r) => [seriesOf(r), r.title] as const),
    ...proof.goals.filter((g) => g.annualGoalIds.includes(goal.id)).map((g) => [g.id, `${g.title}, weekly goal`] as const),
  ])]
  // Where you work on it. The routines that help this goal, and any it already has.
  const places = seriesList(proof.routines, today).filter((s) => milestone?.via.includes(s.id) || (stateOf(s, today) === 'active' && s.current.annualGoalIds.includes(goal.id)))
  const chosen = countsLinked(rule) ? rule.only ?? [] : []
  const groups = [...new Set(goal.milestones.map((m) => m.group).filter(Boolean))]
  return (
    <Dialog
      title={milestone ? 'Edit milestone' : 'New milestone'}
      onClose={onClose}
      danger={milestone && goal.milestones.length > 1 ? { label: 'Delete', confirm: milestone.history.length > 0 ? 'Delete it and its history?' : 'Delete for good?', run: () => onSave({ ...goal, milestones: goal.milestones.filter((m) => m.id !== milestone.id) }) } : undefined}
      onSubmit={async (form) => {
        const { text, textOrNull, numberOrNull, all } = readForm(form)
        const number = (name: string) => numberOrNull(name) ?? 0
        const only = all('only')
        const linkedTo = { ...(exercises.length === 0 && only.length > 0 ? { only } : {}) }
        const rules: Record<keyof typeof KINDS, () => Rule | null> = {
          you: () => null,
          distance: () => ({ kind: 'distance', exercise: text('exercise') as Exercise, km: number('km') }),
          weeks: () => ({ kind: 'weeks', exercises, perWeek: number('perWeek'), weeks: number('weeks'), from, to, ...linkedTo }),
          months: () => ({ kind: 'months', exercises, perMonth: number('perWeek'), months: number('weeks'), from, to, ...linkedTo }),
          sessions: () => ({ kind: 'sessions', exercises, count: number('count'), ...linkedTo, ...(text('withResult') ? { withResult: true } : {}) }),
          time: () => ({ kind: 'time', minutes: Math.round(number('hours') * 60), ...(only.length > 0 ? { only } : {}) }),
          books: () => ({ kind: 'books', count: number('count'), languages: all('languages') as Language[] }),
          reading: () => ({ kind: 'reading', days: number('days'), weeks: number('weeks'), from, to }),
          readings: () => ({ kind: 'readings', count: number('count') }),
          readingTime: () => ({ kind: 'readingTime', minutes: Math.round(number('hours') * 60) }),
          saved: () => pocketId === 'all' ? { kind: 'saved', pocketId: null, amount: parseAmount(askedAmount, currency) }
            : part === 'amount' ? { kind: 'saved', pocketId, amount: parseAmount(askedAmount, currency) }
            : rule?.kind === 'saved' && rule.pocketId === pocketId && String(rule.share ?? 100) === part ? rule : { kind: 'saved', pocketId, share: Number(part) as Share },
        }
        const input = { title: text('title'), group: text('group'), rule: rules[kind](), byItself: text('byItself') === 'yes', targetOn: textOrNull('target'), isOfficial: text('isOfficial') === 'on', note: text('note'), via: all('via') }
        const changed = milestone ? editMilestone(milestone, input) : createMilestone(input)
        const list = milestone ? replaced(goal, changed).milestones : [...goal.milestones, changed]
        return onSave({ ...goal, milestones: moved(list, place, number('place') - 1) })
      }}
    >
      <label>What<input name="title" defaultValue={milestone?.title} maxLength={200} required autoFocus={!milestone} autoComplete="off" /></label>
      <label>Target date (optional)<input name="target" type="date" defaultValue={milestone?.targetOn ?? ''} /></label>
      <label className="tick"><input type="checkbox" name="isOfficial" defaultChecked={milestone?.isOfficial} />The date is official, from a race, an exam or a booking</label>
      <label>Notes (optional)<textarea name="note" rows={2} maxLength={LONGEST_WHY} defaultValue={milestone?.note} placeholder="What it needs, or what is still open" /></label>
      {places.length > 0 && (
        <fieldset className="chips plain">
          <legend>Where you work on it (optional)</legend>
          {places.map((s) => <label key={s.id}><input type="checkbox" name="via" value={s.id} defaultChecked={milestone?.via.includes(s.id)} />{s.current.title}</label>)}
          <p className="hint">Its sessions show in the calendar what they are for. They never mark it.</p>
        </fieldset>
      )}
      <label>How it is checked<select value={kind} onChange={(e) => setKind(e.target.value as keyof typeof KINDS)}>{Object.entries(KINDS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      {kind === 'you' && <p className="hint">For what no record can prove, such as a language level, a technique, a booking or an interview.</p>}
      {kind === 'distance' && (
        <div className="row">
          <label>Sport<select name="exercise" defaultValue={rule?.kind === 'distance' ? rule.exercise : 'running'}>{Object.entries(EXERCISES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
          <label>Kilometres, at least<input name="km" type="number" inputMode="decimal" min={0.01} max={500} step={0.01} defaultValue={rule?.kind === 'distance' ? rule.km : ''} required /></label>
        </div>
      )}
      {(kind === 'weeks' || kind === 'months' || kind === 'reading') && (
        <>
          <div className="row">
            {kind !== 'reading'
              ? <label>Sessions a {byMonth ? 'month' : 'week'}<input name="perWeek" type="number" inputMode="numeric" min={1} max={byMonth ? 200 : 50} defaultValue={rule?.kind === 'weeks' ? rule.perWeek : rule?.kind === 'months' ? rule.perMonth : ''} required /></label>
              : <label>Days with reading, each week<input name="days" type="number" inputMode="numeric" min={1} max={7} defaultValue={rule?.kind === 'reading' ? rule.days : ''} required /></label>}
            <label>In how many {byMonth ? 'months' : 'weeks'}<input name="weeks" type="number" inputMode="numeric" min={1} max={most ?? undefined} defaultValue={rule && 'weeks' in rule ? rule.weeks : rule && 'months' in rule ? rule.months : ''} required /></label>
          </div>
          <div className="row">
            <label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} required /></label>
            <label>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} required /></label>
          </div>
          <p className="hint">{most ? `This period touches ${most} ${byMonth ? 'months' : 'weeks'}. They do not have to be in a row, so a ${byMonth ? 'month' : 'week'} off changes nothing.` : 'Choose the period first.'}</p>
        </>
      )}
      {(kind === 'sessions' || kind === 'readings') && <label>{kind === 'sessions' ? 'Completed' : 'Reading'} sessions in {goal.year}<input name="count" type="number" inputMode="numeric" min={1} max={1000} defaultValue={rule?.kind === kind && 'count' in rule ? rule.count : ''} required /></label>}
      {kind === 'sessions' && <label className="tick"><input type="checkbox" name="withResult" defaultChecked={rule?.kind === 'sessions' && rule.withResult} />Only the ones that say what I finished</label>}
      {kind === 'books' && (
        <>
          <label>Books finished in {goal.year}<input name="count" type="number" inputMode="numeric" min={1} max={500} defaultValue={rule?.kind === 'books' ? rule.count : ''} required /></label>
          <fieldset className="chips plain">
            <legend>In which language</legend>
            {Object.entries(LANGUAGES).map(([key, name]) => <label key={key}><input type="checkbox" name="languages" value={key} defaultChecked={rule?.kind === 'books' && rule.languages.includes(key as Language)} />{name}</label>)}
            <p className="hint">With none chosen, every language counts. A book needs the day you finished it.</p>
          </fieldset>
        </>
      )}
      {(kind === 'reading' || kind === 'readings' || kind === 'readingTime') && <p className="hint">It counts the sessions you log in Reading, never a journey by itself. It says nothing about your screen time, which Cadence does not know.</p>}
      {(kind === 'time' || kind === 'readingTime') && <label>Hours in {goal.year}<input name="hours" type="number" inputMode="decimal" min={0.5} max={10000} step={0.5} defaultValue={rule?.kind === 'time' || rule?.kind === 'readingTime' ? rule.minutes / 60 : ''} required /></label>}
      {(kind === 'weeks' || kind === 'months' || kind === 'sessions') && (
        <fieldset className="chips plain">
          <legend>What counts</legend>
          {Object.entries(EXERCISES).map(([key, name]) => <label key={key}><input type="checkbox" name="exercises" value={key} checked={exercises.includes(key as Exercise)} onChange={(e) => setExercises(e.target.checked ? [...exercises, key as Exercise] : exercises.filter((x) => x !== key))} />{name}</label>)}
          <p className="hint">With none chosen, what is linked to this goal counts: its routines and its weekly goals. Only sessions done in full do.</p>
        </fieldset>
      )}
      {(kind === 'time' || ((kind === 'weeks' || kind === 'months' || kind === 'sessions') && exercises.length === 0)) && linked.length > 1 && (
        <fieldset className="chips plain">
          <legend>Only from (optional)</legend>
          {linked.map(([id, name]) => <label key={id}><input type="checkbox" name="only" value={id} defaultChecked={chosen.includes(id)} />{name}</label>)}
        </fieldset>
      )}
      {kind === 'saved' && (pockets.length === 0
        ? <p role="status">Add a savings pocket in Money first, or use “Add a trip”.</p>
        : (
          <>
            <div className="row">
              <label>Pocket<select value={pocketId} onChange={(e) => setPocketId(e.target.value)} required><option value="" disabled>Choose one</option>{pockets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}<option value="all">All of them in euros, together</option></select></label>
              {pocketId !== 'all' && <label>How much<select value={part} onChange={(e) => setPart(e.target.value)}>{SHARES.map((s) => <option key={s} value={s}>{s === 0 ? 'The first money' : s === 100 ? 'Its whole budget' : `${s}% of its budget`}</option>)}<option value="amount">An exact amount</option></select></label>}
            </div>
            {(pocketId === 'all' || part === 'amount') && <AmountFields amount={askedAmount} onAmount={setAmount} currency={currency} />}
            <p className="hint">Only money you put aside counts. Money that goes from one pocket to another is not new savings.</p>
          </>
        ))}
      {kind !== 'you' && (
        <fieldset className="chips plain">
          <legend>When your records prove it</legend>
          <label><input type="radio" name="byItself" value="yes" defaultChecked={milestone?.rule ? milestone.byItself : true} />Mark it for me</label>
          <label><input type="radio" name="byItself" value="no" defaultChecked={milestone?.rule ? !milestone.byItself : false} />Ask me first</label>
        </fieldset>
      )}
      <div className="row">
        <label>Part of (optional)<input name="group" defaultValue={milestone?.group} maxLength={100} list="groups" autoComplete="off" placeholder="Such as one destination" /></label>
        <label>Place in the list<select name="place" defaultValue={place + 1}>{Array.from({ length: goal.milestones.length + (milestone ? 0 : 1) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>
      </div>
      <datalist id="groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
    </Dialog>
  )
}

/** A trip and its own pocket, together or not at all. */
export function TripDialog({ goal, pockets, onClose, onSave }: Omit<EditProps, 'milestone' | 'proof' | 'today'> & { pockets: Pocket[] }) {
  const [budget, setBudget] = useState('')
  const [currency, setCurrency] = useState<Currency>('EUR')
  const [pocketId, setPocketId] = useState('')
  return (
    <Dialog
      title="New trip"
      onClose={onClose}
      onSubmit={async (form) => {
        const place = readForm(form).text('place').trim()
        if (place === '') throw new Error('Say where you want to go.')
        const pocket = pockets.find((p) => p.id === pocketId) ?? createPocket({ name: place, target: budget.trim() === '' ? null : parseAmount(budget, currency), note: '' }, currency)
        return onSave({ ...goal, milestones: [...goal.milestones, ...tripMilestones(place, pocket.id)] }, pocketId ? [] : [pocket])
      }}
    >
      <label>Where<input name="place" maxLength={100} required autoFocus autoComplete="off" /></label>
      {pockets.length > 0 && <label>Its savings<select value={pocketId} onChange={(e) => setPocketId(e.target.value)}><option value="">A new pocket</option>{pockets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      {pocketId === '' && <AmountFields amount={budget} onAmount={setBudget} currency={currency} onCurrency={setCurrency} ifEmpty="Its budget. Leave it empty until you decide it." />}
      <p className="hint">It gets three milestones: save for it, book it, go there. The money counts as saved only when you put it aside, and booking or going is yours to say.</p>
    </Dialog>
  )
}
