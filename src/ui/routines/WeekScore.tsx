import type { Activity } from '../../domain/activity'
import { formatDate, weekOf, type IsoDate } from '../../domain/dates'
import type { Series } from '../../domain/routine'
import { describe, stateOfActivity, timeOf } from '../words'

type Props = { series: Series[]; activities: Activity[]; today: IsoDate; onInspect: (activity: Activity) => void }

/** The week read like a score: one line for each routine, one note for each session. Tap a note to open it. */
export function WeekScore({ series, activities, today, onInspect }: Props) {
  const week = weekOf(today)
  const lines = series.map((s) => ({ s, sessions: activities.filter((a) => a.routineId !== null && s.parts.some((r) => r.id === a.routineId) && week.includes(a.plannedDate)) }))
    .filter(({ sessions }) => sessions.length > 0)
  if (lines.length === 0) return <div className="panel"><p className="hint">No sessions this week.</p></div>
  return (
    <div className="panel score">
      <div className="score-days" aria-hidden="true">{week.map((date) => <span key={date} className={date === today ? 'is-today' : undefined}>{formatDate(date, { weekday: 'narrow' })}</span>)}</div>
      <ul>
        {lines.map(({ s, sessions }) => (
          <li key={s.id} className={s.current.category} aria-label={`${s.current.title} this week`}>
            <strong>{s.current.title}</strong>
            <div className="staff">
              {week.map((date) => (
                <span key={date} className={date === today ? 'is-today' : undefined}>
                  {sessions.filter((a) => a.plannedDate === date).map((a) => (
                    <button key={a.id} className={`session-note ${stateOfActivity(a)}`} aria-label={`${a.title}, ${formatDate(date, { weekday: 'long' })}, ${timeOf(a).toLowerCase()}, ${describe(a).toLowerCase()}`} onClick={() => onInspect(a)}><i /></button>
                  ))}
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <p className="score-key" aria-hidden="true">{([['completed', 'Done'], ['completed partly', 'In part'], ['open', 'Planned'], ['skipped', 'Skipped'], ['rescheduled', 'Moved']] as const).map(([state, name]) => <span key={state}><b className={`session-note ${state}`}><i /></b>{name}</span>)}</p>
    </div>
  )
}
