import { useRef, useState } from 'react'
import { complete, hasFacts, isSuggested, logMinutes, markNotCompleted, reopen, skip, trackingOf, type Activity, type Status } from '../domain/activity'
import { formatMinutes, nowInstant } from '../domain/dates'
import type { Block } from '../domain/days'
import { describeLog, TRACKING } from '../domain/tracking'
import { averagePace, formatPace } from '../domain/workout/pace'
import { AreaTag } from './Area'
import { Icon, type IconName } from './Icon'
import { SuggestionActions } from './TimesToDecide'
import { cardName, finished } from './motion'
import './days.css'
import { COMMITMENT_NAMES, describe, describeBlock, stateOfActivity } from './words'

/** `shown` lets the "done" animation finish before the screen is redrawn. The change itself is saved at once. */
export type SaveActivities = (changed: Activity[], shown?: Promise<unknown>) => Promise<string | null>

type Props = {
  activity: Activity
  /** Set on the one activity that stands out: "Now", "Up next", or the one you chose. It shows every action. */
  highlight?: string
  /** A small mark on a row, such as "Now", when the list keeps the order of the day. */
  cue?: string
  /** What it runs into, such as work or a class. */
  conflict?: Block
  /** Why a flexible routine has no suggested time. */
  noTime?: string
  onSave: SaveActivities
  onEdit: () => void
  onMove: () => void
  /** Opens the form for how it went. */
  onLog: () => void
  /** Opens what to do in this session, when it has a workout or a teacher. */
  onWorkout?: () => void
}

const STATUS_ICONS: Record<Exclude<Status, 'open'>, IconName> = {
  completed: 'check', not_completed: 'dash', skipped: 'dash', rescheduled: 'moved',
}

/** One activity. A row keeps Done in reach, and opens to show the other actions. */
export function ActivityCard({ activity, highlight, cue, conflict, noTime, onSave, onEdit, onMove, onLog, onWorkout }: Props) {
  const [busy, setBusy] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [erases, setErases] = useState(false) // Undo was tapped once, on something you wrote about
  const [landing, setLanding] = useState(false) // Done was tapped just now, so it may be celebrated once
  const row = useRef<HTMLLIElement>(null)

  async function record(next: Activity, shown?: Promise<unknown>) {
    setBusy(true)
    await onSave([next], shown)
    setBusy(false)
    setExpanded(false)
    setErases(false)
  }

  function finish() {
    setLanding(true)
    // A row stays where it is. The highlighted one is replaced, so its animation needs a moment first.
    void record(complete(activity, nowInstant()), highlight ? finished(row) : undefined)
  }

  const { status, plannedStart, plannedMinutes, actualMinutes } = activity
  const isOpen = status === 'open'
  const suggested = isSuggested(activity)
  const pace = status === 'completed' && activity.exercise === 'running' ? averagePace(activity) : null
  const facts = [describeLog(activity.log), pace !== null && `${formatPace(pace)} per km`].filter(Boolean).join(', ')
  const canTellMore = status === 'completed' && (trackingOf(activity) !== 'simple' || activity.routineId !== null)
  const needsDuration = status === 'completed' && actualMinutes === null

  const title = (
    <button className="title" onClick={highlight ? onEdit : () => setExpanded(!expanded)} aria-expanded={highlight ? undefined : expanded} aria-label={highlight ? `Edit ${activity.title}` : undefined}>
      <span>{activity.title}</span>
    </button>
  )
  const about = (
    <>
      <p className="meta">
        {cue && <strong className="cue">{cue}</strong>}
        <AreaTag area={activity.category} />
        {!isOpen && <span>{describe(activity)}</span>}
        {activity.origin === 'extra' && activity.goalId === null && <span>unplanned</span>}
        {suggested && !highlight && <strong className="suggested-mark">Suggested time</strong>}
        {isOpen && plannedStart && !suggested && activity.routineDate !== null && activity.commitment !== 'confirmed' && <span>time confirmed</span>}
        {activity.commitment !== 'flexible' && <span>{COMMITMENT_NAMES[activity.commitment].toLowerCase()}</span>}
        {activity.routineDate !== null && <span>{activity.optional && isOpen ? 'optional' : 'routine'}</span>}
        {activity.goalId !== null && <span>weekly goal</span>}
        {plannedMinutes !== null && <span>{isOpen ? '' : 'planned '}{formatMinutes(plannedMinutes)}</span>}
        {actualMinutes !== null && <strong>took {formatMinutes(actualMinutes)}</strong>}
        {conflict && isOpen && <span className="in-the-way">{describeBlock(conflict)}</span>}
      </p>
      {noTime && isOpen && <p className="hint no-time">{noTime}</p>}
      {activity.note && <p className="note">{activity.note}</p>}
      {facts && <p className="note facts">{facts}</p>}
    </>
  )
  const suggestion = suggested && <SuggestionActions activity={activity} busy={busy} onSave={([changed]) => record(changed!)} onChoose={onMove} />
  const toWorkout = onWorkout && <div className="actions"><button className="small to-workout" onClick={onWorkout}><Icon name="movement" />{activity.tracking === 'class' ? 'About this class' : isOpen ? 'See the workout' : 'See what you did'}</button></div>
  const duration = (needsDuration || (canTellMore && facts === '')) && (
    <div className="actions">
      {needsDuration && plannedMinutes !== null && <button className="small" disabled={busy} onClick={() => record(logMinutes(activity, plannedMinutes))}>Took {formatMinutes(plannedMinutes)}</button>}
      <button className="light" disabled={busy} onClick={onLog}>{canTellMore ? (trackingOf(activity) === 'simple' ? 'Add details' : `Add ${TRACKING[trackingOf(activity)].fields[0]}`) : plannedMinutes === null ? 'Log duration' : 'Other time'}</button>
    </div>
  )
  const otherActions = (
    <>
      {isOpen && activity.routineId !== null && <button className="light" disabled={busy} onClick={onLog}>Done in part</button>}
      {isOpen && <button className="light" disabled={busy} onClick={() => record(markNotCompleted(activity))}>Not done</button>}
      {isOpen && <button className="light" disabled={busy} onClick={() => record(skip(activity))}>Skip</button>}
      {(isOpen || status === 'not_completed' || status === 'skipped') && <button className="light" disabled={busy} onClick={onMove}>Reschedule</button>}
      {!isOpen && status !== 'rescheduled' && activity.origin === 'planned' && <button className="light" disabled={busy} onClick={() => (hasFacts(activity) && !erases ? setErases(true) : void record(reopen(activity)))}>{erases ? 'Erase what you wrote?' : 'Undo'}</button>}
      {status === 'completed' && <button className="light" disabled={busy} onClick={onLog}>How it went</button>}
      {!highlight && <button className="light" disabled={busy} onClick={onEdit}>Edit</button>}
    </>
  )

  const shared = { ref: row, 'aria-label': activity.title, style: { viewTransitionName: cardName(activity.id) } }

  if (highlight) {
    return (
      <li {...shared} className={`featured ${stateOfActivity(activity)}${landing ? ' landing' : ''}`}>
        <p className="card-top"><strong>{highlight}</strong><time>{plannedStart ?? ''}</time></p>
        {title}
        {about}
        {suggestion}
        {toWorkout}
        {isOpen && <button className="done" disabled={busy} onClick={finish}><span>Done</span></button>}
        {duration}
        <div className="actions spread">{otherActions}</div>
      </li>
    )
  }

  return (
    <li {...shared} className={`card ${stateOfActivity(activity)}${expanded ? ' expanded' : ''}${landing && !isOpen ? ' landing' : ''}${plannedStart ? '' : ' untimed'}`}>
      {plannedStart && <time>{plannedStart}</time>}
      <div className="what">{title}{about}{suggestion}{toWorkout}{duration}</div>
      {isOpen
        ? <button className="check" aria-label="Done" disabled={busy} onClick={finish}><i /></button>
        : <span className="check"><i><Icon name={STATUS_ICONS[status]} /></i></span>}
      <div className="more" inert={!expanded}><div className="actions">{otherActions}</div></div>
    </li>
  )
}
