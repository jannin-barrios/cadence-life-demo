import { useState } from 'react'
import { formatMinutes } from '../../domain/dates'
import { takesLinks, type Goal } from '../../domain/goal'
import type { Routine } from '../../domain/routine'
import { describeDays, describeTime } from './describe'
import { RoutineArt } from './RoutineArt'

const plain = (title: string) => title.trim().toLowerCase()

const AT_FIRST = 6

type Props = {
  proposals: Routine[]
  existing: Routine[] // to notice one that you already have
  weeklyGoals: Goal[]
  onApprove: (routines: Routine[]) => Promise<unknown>
  onChange: (routine: Routine) => void
  onDismiss: (routine: Routine) => Promise<unknown>
}

/** Suggested routines. They are in no plan until you approve them, one by one or together. */
export function Proposals({ proposals, existing, weeklyGoals, onApprove, onChange, onDismiss }: Props) {
  const [busy, setBusy] = useState(false)
  const [asked, setAsked] = useState<string | null>(null)
  const [showsAll, setShowsAll] = useState(false)
  const run = async (action: () => Promise<unknown>) => { setBusy(true); await action(); setBusy(false); setAsked(null) }
  const goalFor = (routine: Routine) => weeklyGoals.filter(takesLinks).find((g) => g.id === routine.goalId || plain(g.title) === plain(routine.title))
  const ready = (routine: Routine): Routine => ({ ...routine, goalId: goalFor(routine)?.id ?? null })
  const twinOf = (routine: Routine) => existing.find((r) => plain(r.title) === plain(routine.title))
  const fresh = proposals.filter((r) => !twinOf(r))
  return (
    <section aria-label="Waiting for your approval">
      <h2>Waiting for your approval{fresh.length > 1 && <button className="link" disabled={busy} onClick={() => (asked === 'all' ? void run(() => onApprove(fresh.map(ready))) : setAsked('all'))}>{asked === 'all' ? `Add all ${fresh.length} to the calendar?` : `Approve all ${fresh.length}`}</button>}</h2>
      <p className="hint">Nothing here is in your calendar yet. Days and times are only a suggestion.</p>
      <ul className="proposals">
        {(showsAll ? proposals : proposals.slice(0, AT_FIRST)).map((routine) => {
          const goal = goalFor(routine)
          return (
            <li key={routine.id} className={`panel proposal ${routine.category}`} aria-label={routine.title}>
              <RoutineArt title={routine.title} category={routine.category} />
              <div>
                <h3>{routine.title}</h3>
                <p className="hint">{describeDays(routine)}, {routine.start === null ? 'time not decided' : describeTime(routine)}{routine.minutes !== null && `, ${formatMinutes(routine.minutes)}`}</p>
                {routine.note && <p className="hint">{routine.note}</p>}
                {goal && <p className="hint">Its time will count for your weekly goal {goal.title}.</p>}
                {twinOf(routine) && <p className="hint">You already have a routine with this name.</p>}
              </div>
                <div className="actions">
                  <button className="small do-it" disabled={busy} onClick={() => void run(() => onApprove([ready(routine)]))}>Approve</button>
                  <button className="light" disabled={busy} onClick={() => onChange(ready(routine))}>Change first</button>
                  <button className="light" disabled={busy} onClick={() => (asked === routine.id ? void run(() => onDismiss(routine)) : setAsked(routine.id))}>{asked === routine.id ? 'Remove it?' : 'No, thanks'}</button>
                </div>
            </li>
          )
        })}
      </ul>
      {!showsAll && proposals.length > AT_FIRST && <button className="link" onClick={() => setShowsAll(true)}>Show the other {proposals.length - AT_FIRST}</button>}
    </section>
  )
}
