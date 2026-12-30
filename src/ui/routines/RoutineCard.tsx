import { useState } from 'react'
import { complete, isForWeek, logMinutes, skip, type Activity } from '../../domain/activity'
import type { AnnualGoal } from '../../domain/annualGoal'
import type { CourseView } from '../../domain/course'
import { consistencyOf, nextSession } from '../../domain/consistency'
import { formatMinutes, nowInstant, weekOf, type IsoDate } from '../../domain/dates'
import { sessionsOf, type Days } from '../../domain/days'
import { isPersonalPlan, MODES, stateOf, timingOf, type Series } from '../../domain/routine'
import type { SaveActivities } from '../ActivityCard'
import { AreaTag } from '../Area'
import { CourseNote } from '../goals/Courses'
import { COMMITMENT_NAMES, describe, stateOfActivity } from '../words'
import { describeNext, describeVariant, describeRecent, describeSchedule, onTrackText, recentFrom, shortDate } from './describe'
import { RoutineArt } from './RoutineArt'

type Props = {
  series: Series
  course: CourseView | null // what its next sessions are for
  activities: Activity[]
  days: Days
  goals: AnnualGoal[]
  today: IsoDate
  onSave: SaveActivities
  onEdit: () => void
  onMove: (session: Activity) => void
  onPause: () => Promise<unknown>
  onResume: () => Promise<unknown>
}

const TIMING_NAMES = { fixed: 'fixed time', flexible: 'flexible', any: 'no hour', week: 'no day or hour' }

/** What repeats, how it has gone lately, when it is next, and which goals it serves. One main action, and the rest behind More. */
export function RoutineCard({ series, course, activities, days, goals, today, onSave, onEdit, onMove, onPause, onResume }: Props) {
  const [busy, setBusy] = useState(false)
  const [isOpen, setOpen] = useState(false)
  const { current: routine, next: later, parts } = series
  const ids = parts.map((r) => r.id)
  const place = days.settings.places.find((p) => p.id === routine.placeId)
  const recent = consistencyOf(ids, activities, recentFrom(today), today)
  const next = nextSession(ids, activities, today)
  const isDue = next !== null && (next.plannedDate === today || (isForWeek(next) && weekOf(today).includes(next.plannedDate)))
  const isPaused = stateOf(series, today) === 'paused'
  const justDone = recent.sessions.find((a) => a.plannedDate === today && a.status === 'completed' && a.actualMinutes === null && a.plannedMinutes !== null)
  const week = sessionsOf(parts, days, weekOf(today))
  const helps = goals.filter((g) => routine.annualGoalIds.includes(g.id))
  const onTrack = onTrackText(recent)

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    await action()
    setBusy(false)
    setOpen(false)
  }
  const record = (changed: Activity) => run(() => onSave([changed]))

  return (
    <li className={`panel routine ${routine.category}${isPaused ? ' is-paused' : ''}`} aria-label={routine.title}>
      <RoutineArt title={routine.title} category={routine.category} />
      <div className="routine-name">
        <h3>{routine.title}</h3>
        <p className="meta">
          <AreaTag area={routine.category} />
          <span>{describeSchedule(routine)}</span>
          <span>{TIMING_NAMES[timingOf(routine)]}</span>
          {routine.minutes !== null && <span>{formatMinutes(routine.minutes)}</span>}
          {place && <span>{place.name}, {place.minutes} min away</span>}
          {routine.priority === 'high' && <span>important</span>}
          {routine.commitment !== 'flexible' && <span>{COMMITMENT_NAMES[routine.commitment].toLowerCase()}</span>}
          {routine.modes.length < MODES.length && <span>on {routine.modes.join(' and ')} days</span>}
          {MODES.filter((mode) => routine.variants[mode]).map((mode) => <span key={mode}>{describeVariant(routine, mode)}</span>)}
          {routine.startsOn > today && <span>from {shortDate(routine.startsOn)}</span>}
          {routine.endsOn && !later && <span>until {shortDate(routine.endsOn)}</span>}
        </p>
      </div>
      {later && <p className="hint">From {shortDate(later.startsOn)}: {later.title === routine.title ? '' : `${later.title}, `}{describeSchedule(later)}{later.minutes !== null && `, ${formatMinutes(later.minutes)}`}</p>}

      {isPersonalPlan(routine) ? <p className="hint">A plan of yours. Cadence keeps it free, and does not count how often you go.</p> : <div className="recent">
        {recent.sessions.length > 0 && (
          <span className="history" role="img" aria-label={`Last sessions, oldest first: ${recent.sessions.map((a) => (a.status === 'open' ? 'no record' : describe(a).toLowerCase())).join(', ')}`}>
            {recent.sessions.map((a) => <i key={a.id} className={stateOfActivity(a)} />)}
          </span>
        )}
        <p className="hint">{onTrack && <strong className="on-track">{onTrack}</strong>}{describeRecent(recent)}</p>
        {week.now !== week.usual && !isPaused && <p className="hint">This week asks for {week.now} instead of {week.usual}, because of its kinds of day.</p>}
      </div>}

      {course && <CourseNote view={course} />}
      {helps.length > 0 && <p className="helped"><span className="hint">Helps with</span>{helps.map((g) => <span key={g.id} className={`pill ${g.category}`}>{g.title}</span>)}</p>}

      <div className="next-session">
        <p>{isPaused ? <><span className="hint">Paused</span><strong>since {shortDate(routine.pauses.at(-1)!.from)}</strong></> : <><span className="hint">Next</span><strong>{next ? describeNext(next, today) : 'Nothing planned'}</strong></>}</p>
        <div className="actions">
          {isPaused && <button className="small do-it" disabled={busy} onClick={() => void run(onResume)}>Start again</button>}
          {!isPaused && next && isDue && <button className="small do-it" disabled={busy} onClick={() => void record(complete(next, nowInstant()))}>Done</button>}
          {!isPaused && justDone && <button className="small" disabled={busy} onClick={() => void record(logMinutes(justDone, justDone.plannedMinutes))}>Took {formatMinutes(justDone.plannedMinutes!)}</button>}
          {!isPaused && next && <button className="light" disabled={busy} onClick={() => onMove(next)}>Reschedule</button>}
          <button className="light" aria-label={`Edit ${routine.title}`} onClick={onEdit}>Edit</button>
          {!isPaused && <button className="light" aria-expanded={isOpen} aria-label={`More for ${routine.title}`} onClick={() => setOpen(!isOpen)}>More</button>}
        </div>
        {isOpen && !isPaused && (
          <div className="actions lands">
            {next && <button className="light" disabled={busy} onClick={() => void record(skip(next))}>Skip {isForWeek(next) && isDue ? 'this week' : next.plannedDate === today ? 'today' : 'the next one'}</button>}
            <button className="light" disabled={busy} onClick={() => void run(onPause)}>Pause</button>
          </div>
        )}
      </div>
    </li>
  )
}
