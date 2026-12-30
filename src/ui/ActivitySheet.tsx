import type { Repository } from '../data/Repository'
import { isForWeek, type Activity } from '../domain/activity'
import { addDays, formatDate, type IsoDate } from '../domain/dates'
import type { Block } from '../domain/days'
import { towards } from '../domain/links'
import { seriesOf } from '../domain/routine'
import { isLedByTeacher } from '../domain/workout/progress'
import { ActivityCard, type SaveActivities } from './ActivityCard'
import { CourseNote } from './goals/Courses'
import { useTraining } from './movement/useTraining'
import { WorkoutPanel } from './movement/WorkoutPanel'
import type { Plan } from './usePlan'
import { describe } from './words'
import { useSheet } from './useSheet'

type Props = {
  plan?: Plan | null
  activity: Activity
  repository: Repository
  today: IsoDate
  /** What else there is on that day, because a workout takes it into account. */
  sameDay: Activity[]
  conflict?: Block
  noTime?: string
  onSave: SaveActivities
  onEdit: () => void
  onMove: () => void
  onLog: () => void
  onClose: () => void
  onOpenGoal?: (goalId: string) => void
}

/** One activity, with the same card and the same actions as in the day. A session of exercise also shows its whole workout. */
export function ActivitySheet({ plan, activity, repository, today, sameDay, conflict, noTime, onSave, onEdit, onMove, onLog, onClose, onOpenGoal }: Props) {
  const { sheet, leave } = useSheet(onClose)
  const course = plan?.courses.get(activity.id)
  const routine = plan?.routines.find((r) => r.id === activity.routineId)
  const steps = plan && routine ? towards(seriesOf(routine), plan.annualGoals) : []
  const goals = onOpenGoal ? plan?.annualGoals.filter((g) => activity.annualGoalIds.includes(g.id) || routine?.annualGoalIds.includes(g.id)) ?? [] : []
  const { data: training, reload } = useTraining(activity.category === 'movement' ? repository : null, today)
  const save: SaveActivities = async (changed, shown) => {
    const problem = await onSave(changed, shown)
    void reload(false, true)
    // Done may still need a duration, so it stays open for that. Everything else is finished.
    const [first] = changed
    if (problem === null && !(first!.status === 'completed' && first!.actualMinutes === null)) await leave()
    return problem
  }
  return (
    <dialog {...sheet}>
      <div className="sheet">
        <h2 id="dialog-title">{isForWeek(activity) ? `Week of ${formatDate(activity.plannedDate, { day: 'numeric', month: 'long' })} to ${formatDate(addDays(activity.plannedDate, 6), { day: 'numeric', month: 'long' })}` : formatDate(activity.plannedDate, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        <div className="sheet-fields stack">
          <ol>
            <ActivityCard key={activity.status} activity={activity} conflict={conflict} noTime={noTime} highlight={isForWeek(activity) && activity.status === 'open' ? 'Any day of this week' : describe(activity)} onSave={save} onEdit={onEdit} onMove={onMove} onLog={onLog} />
          </ol>
          {course && <CourseNote {...course} />}
          {steps.length > 0 && <div className="works-towards"><p className="hint">You are working towards</p><ul>{steps.map(({ milestone: m }) => <li key={m.id}>{m.title}{m.targetOn && <span className="hint">, by {formatDate(m.targetOn, { day: 'numeric', month: 'long' })}</span>}</li>)}</ul><p className="hint">Doing this session does not reach them. You say when each one is.</p></div>}
          {goals.length > 0 && <div className="actions">{goals.map((g) => <button key={g.id} className="light" onClick={() => onOpenGoal!(g.id)}>Open goal: {g.title}</button>)}</div>}
          {training && isLedByTeacher(activity, training.routines) && <p className="hint">Your teacher leads this one, so Cadence plans nothing for it. Afterwards, write down what you practised and how it felt.</p>}
          {training && <WorkoutPanel activity={activity} training={training} sameDay={sameDay} onSave={(changed) => onSave([changed])} onFinish={onLog} />}
        </div>
        <div className="row end sheet-actions">
          <button className="light" onClick={() => void leave()}>Close</button>
          <button className={training && training.routines.length > 0 && activity.category === 'movement' ? 'light' : 'primary'} onClick={onEdit}>Edit</button>
        </div>
      </div>
    </dialog>
  )
}
