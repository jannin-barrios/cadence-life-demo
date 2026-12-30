import { isForWeek } from '../../domain/activity'
import { formatDate, formatMinutes } from '../../domain/dates'
import type { RoutinesWeek, RoutineWeek } from '../../domain/weekPlan'
import { AreaTag } from '../Area'

const countOf = ({ counts, done, target }: RoutineWeek) => (counts === 'time' ? `${formatMinutes(done)} of ${formatMinutes(target)}` : `${done} / ${target}`)
const daysOf = ({ sessions }: RoutineWeek) => (sessions.every(isForWeek) ? 'any day' : [...new Set(sessions.map((a) => a.plannedDate))].sort().map((d) => formatDate(d, { weekday: 'short' })).join(', '))

/** What each routine asks for this week, beside what you did. Only what you complete fills it. */
export function WeekOfRoutines({ week: { rows, resting }, onOpen }: { week: RoutinesWeek; onOpen: (row: RoutineWeek) => void }) {
  const list = (some: RoutineWeek[]) => (
    <ul className="panel asked">
      {some.map((r) => (
        <li key={r.id} aria-label={r.title}>
          <button onClick={() => onOpen(r)} aria-label={`Open ${r.title}, ${daysOf(r)}, ${countOf(r)}${r.isOptional ? ', optional' : ''}`}>
            <strong>{r.title}</strong>
            <span className="asked-count">{r.counts === 'sessions' && r.target <= 7 && <span className="asked-marks" aria-hidden="true">{Array.from({ length: Math.max(r.target, r.done) }, (_, i) => <i key={i} className={i < r.done ? `on ${r.category}` : undefined} />)}</span>}{countOf(r)}</span>
            <span className="meta"><AreaTag area={r.category} /><span>{daysOf(r)}</span>{r.untimed > 0 && <span>{r.untimed} without a duration</span>}</span>
          </button>
        </li>
      ))}
    </ul>
  )
  const [required, optional] = [rows.filter((r) => !r.isOptional), rows.filter((r) => r.isOptional)]
  return (
    <div className="asked-week" role="group" aria-label="From your routines this week">
      {required.length > 0 && <><h3>From your routines</h3>{list(required)}</>}
      {optional.length > 0 && <><h3>Optional this week</h3>{list(optional)}</>}
      {resting.length > 0 && <p className="hint">Nothing this week: {resting.map((s) => s.current.title).join(', ')}.</p>}
    </div>
  )
}
