import { useState } from 'react'
import { acceptTime, dismissTime, isSuggested, skip, sortForTimeline, type Activity } from '../domain/activity'
import { formatDate, formatMinutes, type IsoDate, type IsoTime } from '../domain/dates'
import { homelessOf, type Homeless } from '../domain/dayChange'
import type { SaveActivities } from './ActivityCard'
import './days.css'
import { keepConflict, keptConflicts, keyOfConflict } from './keptConflicts'
import type { Plan } from './usePlan'
import { describeBlock, describeUnplaced } from './words'

const dayOf = (a: Activity) => formatDate(a.plannedDate, { weekday: 'short', day: 'numeric', month: 'short' })

type Props = {
  plan: Plan
  today: IsoDate
  /** The days on screen that list their suggested times here, such as a week. A single day shows them on its own cards. */
  suggestionsOf?: IsoDate[]
  onSave: SaveActivities
  /** Opens the free moments for it. */
  onChoose: (activity: Activity) => void
  /** Opens the free moments of the days around it. */
  onMoveAway?: (activity: Activity) => void
  /** Turns the times of this week into the fixed times of their routines. */
  onEveryWeek?: (times: { activity: Activity; start: IsoTime }[]) => Promise<string | null>
}

/** "Keep it" is remembered with the hours in the way. A day that is not known yet has none. */
const blockOf = ({ block, why }: Homeless) => block ?? { why: 'away' as const, title: why, from: 0, to: 0 }

/** The routines whose sessions of these days all found the same time, so it can be their time every week. */
export function sameEveryDay(suggested: Activity[], activities: Activity[]): { activity: Activity; start: IsoTime }[] {
  return [...new Set(suggested.map((a) => a.routineId))].flatMap((id) => {
    const ofRoutine = suggested.filter((a) => a.routineId === id)
    const [first] = ofRoutine
    const isSame = id !== null && ofRoutine.every((a) => a.plannedStart === first!.plannedStart)
      && !activities.some((a) => a.routineId === id && a.status === 'open' && a.plannedStart === null)
    return isSame ? [{ activity: first!, start: first!.plannedStart! }] : []
  })
}

/** What waits for your answer: sessions that no longer fit, and the times that Cadence suggests. Nothing here moves by itself. */
export function TimesToDecide({ plan, today, suggestionsOf = [], onSave, onChoose, onMoveAway, onEveryWeek }: Props) {
  const [kept, setKept] = useState(() => keptConflicts(today))
  const [busy, setBusy] = useState(false)
  const suggested = sortForTimeline(plan.activities.filter((a) => isSuggested(a) && suggestionsOf.includes(a.plannedDate))).sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))
  const homeless = homelessOf(plan, suggestionsOf, today).filter((h) => !kept.includes(keyOfConflict(h.activity, blockOf(h))))
  const steady = sameEveryDay(suggested, plan.activities.filter((a) => suggestionsOf.includes(a.plannedDate)))
  const save = async (changed: Activity[]) => { setBusy(true); await onSave(changed); setBusy(false) }

  return (
    <>
      {homeless.length > 0 && onMoveAway && (
        <section className="to-decide" aria-label="Without a place">
          <h2>{homeless.length === 1 ? 'One session does not fit' : `${homeless.length} sessions do not fit`}</h2>
          <p className="hint">Nothing was moved, skipped or deleted. You decide.</p>
          <ul>
            {homeless.map((h) => (
              <li key={h.activity.id} className="decision" aria-label={`${h.activity.title}, ${dayOf(h.activity)}`}>
                <p><strong>{h.activity.title}</strong><span>{dayOf(h.activity)}{h.activity.plannedStart && `, ${h.activity.plannedStart}`}</span><span className="hint">{h.block ? describeBlock(h.block) : h.activity.plannedStart ? 'The travel hours of this day are not confirmed, so it may not fit.' : describeUnplaced(h.why as Exclude<Homeless['why'], 'conflict'>)}</span></p>
                <div className="actions">
                  <button className="small" disabled={busy} onClick={() => onMoveAway(h.activity)}>Choose another time</button>
                  <button className="light" disabled={busy} onClick={() => setKept(keepConflict(h.activity, blockOf(h), today))}>Leave it</button>
                  <button className="light" disabled={busy} onClick={() => void save([skip(h.activity)])}>Skip it</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {suggested.length > 0 && (
        <details className="suggestions">
          <summary>{suggested.length === 1 ? '1 suggested time' : `${suggested.length} suggested times`}</summary>
          <p className="hint">Free moments for your flexible routines. They are not confirmed until you accept them.</p>
          <ul>
            {suggested.map((a) => (
              <li key={a.id} aria-label={`${a.title}, ${dayOf(a)}`}>
                <p><strong>{a.title}</strong><span className="hint">{dayOf(a)}, {a.plannedStart}{a.plannedMinutes !== null && `, ${formatMinutes(a.plannedMinutes)}`}</span></p>
                <SuggestionActions activity={a} busy={busy} onSave={save} onChoose={() => onChoose(a)} />
              </li>
            ))}
          </ul>
          {suggested.length > 1 && <button className="small" disabled={busy} onClick={() => void save(suggested.map(acceptTime))}>Accept all {suggested.length}</button>}
          {steady.length > 0 && onEveryWeek && (
            <>
              <button className="light" disabled={busy} onClick={() => { setBusy(true); void onEveryWeek(steady).finally(() => setBusy(false)) }}>Use these times every week</button>
              <p className="hint">They become the fixed time of {steady.map(({ activity, start }) => `${activity.title} (${start})`).join(', ')}. You can change it in Routines.</p>
            </>
          )}
        </details>
      )}
    </>
  )
}

export function SuggestionActions({ activity, busy, onSave, onChoose }: { activity: Activity; busy: boolean; onSave: (changed: Activity[]) => unknown; onChoose: () => void }) {
  return (
    <div className="actions answer">
      <button className="small" disabled={busy} onClick={() => void onSave([acceptTime(activity)])}>Accept {activity.plannedStart}</button>
      <button className="light" disabled={busy} onClick={onChoose}>Change</button>
      <button className="light" disabled={busy} onClick={() => void onSave([dismissTime(activity)])}>Dismiss</button>
    </div>
  )
}
