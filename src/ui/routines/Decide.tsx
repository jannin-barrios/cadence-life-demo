import { useState } from 'react'
import { complete, skip, type Activity } from '../../domain/activity'
import { formatDate, nowInstant } from '../../domain/dates'
import type { SaveActivities } from '../ActivityCard'

type Props = { waiting: Activity[]; onSave: SaveActivities; onLog: (activity: Activity) => void; onMove: (activity: Activity) => void }

/** Days of the last week without a record. Four honest answers, and none of them adds work to the days ahead. */
export function Decide({ waiting, onSave, onLog, onMove }: Props) {
  const [busy, setBusy] = useState(false)
  async function record(changed: Activity[]) {
    setBusy(true)
    await onSave(changed)
    setBusy(false)
  }
  return (
    <section aria-label="Without a record">
      <h2>Without a record{waiting.length > 1 && <button className="link" disabled={busy} onClick={() => void record(waiting.map(skip))}>Skip all {waiting.length}</button>}</h2>
      <ul className="panel decide">
        {waiting.map((a) => (
          <li key={a.id} className={a.category} aria-label={`${a.title}, ${formatDate(a.plannedDate, { weekday: 'long' })}`}>
            <p><strong>{a.title}</strong><span className="hint">{formatDate(a.plannedDate, { weekday: 'long', day: 'numeric', month: 'short' })}</span></p>
            <div className="actions">
              <button className="small" disabled={busy} onClick={() => void record([complete(a, nowInstant())])}>I did it</button>
              <button className="light" disabled={busy} onClick={() => onLog(a)}>Part of it</button>
              <button className="light" disabled={busy} onClick={() => onMove(a)}>Another time</button>
              <button className="light" disabled={busy} onClick={() => void record([skip(a)])}>Skip</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
