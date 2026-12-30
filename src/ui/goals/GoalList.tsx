import { formatMinutes, type IsoDate } from '../../domain/dates'
import type { Goal } from '../../domain/goal'
import { AreaTag } from '../Area'
import { weekOfGoal, type WeekData } from '../weekOfGoal'

type Props = {
  goals: Goal[]
  data: WeekData
  week: IsoDate[]
  onLog?: (goal: Goal) => void
  onPlan?: (goal: Goal) => void
  onEdit?: (goal: Goal) => void
}

/** The week's goals with their progress. It says where you are, and never how you should feel about it. */
export function GoalList({ goals, data, week, onLog, onPlan, onEdit }: Props) {
  return (
    <ul className="panel goals">
      {goals.map((goal) => {
        const w = weekOfGoal(goal, data, week)
        const full = w.target || goal.weeklyMinutes!
        return (
          <li key={goal.id} className="goal" aria-label={goal.title}>
            {onEdit ? (
              <button className="title" aria-label={`Edit ${goal.title}`} onClick={() => onEdit(goal)}>{goal.title}</button>
            ) : (
              <strong className="title">{goal.title}</strong>
            )}
            <progress max={full} value={Math.min(w.done, full)} aria-label={`${goal.title} progress`} />
            <p className="meta">
              <AreaTag area={goal.category} />
              <strong>{w.text}</strong>
              {w.notes.map((note) => <span key={note}>{note}</span>)}
            </p>
            {w.sessions.length > 0 && <p className="hint">{w.sessions.join(', ')}</p>}
            {w.leftOut.length > 0 && <p className="hint">Not counted. {w.leftOut.join('. ')}.</p>}
            {(onLog || onPlan) && (
              <div className="actions">
                {onLog && <button className="small" onClick={() => onLog(goal)}>{goal.sessions ? 'Log a session' : goal.sessionMinutes === null ? 'Log time' : `Log ${formatMinutes(goal.sessionMinutes)}`}</button>}
                {onPlan && <button className="light" onClick={() => onPlan(goal)}>Plan a session</button>}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
