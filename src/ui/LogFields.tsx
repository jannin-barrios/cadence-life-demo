import { useState } from 'react'
import { lastDayOf, recordFacts, trackingOf, type Activity } from '../domain/activity'
import { formatMinutes, nowInstant, type IsoDate } from '../domain/dates'
import { CIRCUIT_FIELDS, LESSON_FIELDS, LOG_FIELDS, RUN_FIELDS, TRACKING, type ActivityLog, type LogField } from '../domain/tracking'
import { doneOf, type Workout } from '../domain/workout/workout'
import { readForm } from './Dialog'

/** What is worth asking after this activity. What it already has is always shown, so nothing is lost on the way. */
export function fieldsOf(activity: Activity, workout: Workout | null, isLesson: boolean): readonly LogField[] {
  const usual: readonly LogField[] = workout?.run ? RUN_FIELDS : workout ? CIRCUIT_FIELDS : isLesson ? LESSON_FIELDS : TRACKING[trackingOf(activity)].fields
  return [...usual, ...(Object.keys(activity.log) as LogField[]).filter((name) => !usual.includes(name) && name !== 'race')]
}
const HINTS: Partial<Record<LogField, string>> = {
  effort: '1 is a stroll. At 3 or 4 you can talk. 10 is everything you have.',
  mainMinutes: 'The main part without warm-up and cool-down gives you better target paces. Leave it empty if you do not know it.',
}

/** Useful for the paces, and not for every day. */
const MORE: LogField[] = ['mainDistance', 'mainMinutes', 'intervals']

/** How it went. Only the fields that make sense for this kind of activity, and none of them is needed. */
export function LogFields({ activity, today, workout = null, isLesson = false }: { activity: Activity; today: IsoDate; workout?: Workout | null; isLesson?: boolean }) {
  const isDone = activity.status === 'completed'
  const ticked = workout ? doneOf(workout) : 0
  const [partial, setPartial] = useState(isDone ? activity.partial : workout ? ticked > 0 && ticked < workout.items.length : !isLesson)
  const ask = (name: LogField) => {
    const field = LOG_FIELDS[name]
    if (field.kind === 'choice') return (
      <label key={name}>{field.label}<select name={name} defaultValue={activity.log.pain ?? ''}><option value="">Not said</option>{Object.entries(field.options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
    )
    if (field.kind === 'number') return <label key={name}>{field.label}<input name={name} type="number" inputMode="decimal" min={field.step} max={field.max} step={field.step} defaultValue={activity.log[name as 'distance'] ?? ''} />{HINTS[name] && workout && <span className="hint">{HINTS[name]}</span>}</label>
    const value = activity.log[name as 'note']
    return <label key={name}>{field.label}{name === 'note' || name === 'evidence' ? <textarea name={name} rows={2} maxLength={1000} defaultValue={value} /> : <input name={name} maxLength={1000} autoComplete="off" defaultValue={value} />}</label>
  }
  const fields = fieldsOf(activity, workout, isLesson)
  const isMore = (name: LogField) => MORE.includes(name) && workout?.run != null
  return (
    <>
      <p><strong>{activity.title}</strong>{activity.plannedMinutes !== null && `, planned for ${formatMinutes(activity.plannedMinutes)}`}</p>
      <fieldset className="choice">
        <legend className="visually-hidden">How much of it</legend>
        <label><input type="radio" name="amount" value="all" checked={!partial} onChange={() => setPartial(false)} />All of it</label>
        <label><input type="radio" name="amount" value="part" checked={partial} onChange={() => setPartial(true)} />Part of it</label>
      </fieldset>
      {workout && ticked > 0 && ticked < workout.items.length && <p className="hint">You ticked {ticked} of {workout.items.length} exercises.</p>}
      <div className="row">
        <label>Minutes it took<input name="actual" type="number" inputMode="numeric" min={1} max={1440} defaultValue={activity.actualMinutes ?? ''} autoFocus /></label>
        <label>Day it happened<input name="completedOn" type="date" max={today} defaultValue={activity.completedOn ?? (lastDayOf(activity) < today ? lastDayOf(activity) : today)} required /></label>
      </div>
      {fields.filter((name) => !isMore(name)).map(ask)}
      {fields.some(isMore) && (
        <details className="fold" open={MORE.some((name) => activity.log[name] !== undefined)}>
          <summary>The main part on its own</summary>
          <div className="fold-fields">{fields.filter(isMore).map(ask)}</div>
        </details>
      )}
      <p className="hint">What you leave empty stays unknown. It is never counted as zero.</p>
    </>
  )
}

export function factsFrom(activity: Activity, form: FormData, workout: Workout | null = null, isLesson = false): Activity {
  const { text, textOrNull, numberOrNull } = readForm(form)
  const typed = Object.fromEntries(fieldsOf(activity, workout, isLesson).flatMap((name): [LogField, string | number][] => {
    const value = LOG_FIELDS[name].kind === 'number' ? numberOrNull(name) : textOrNull(name)
    return value === null ? [] : [[name, value]]
  })) as ActivityLog
  const log = { ...typed, ...(activity.log.race === undefined ? {} : { race: activity.log.race }) }
  return { ...recordFacts(activity, { minutes: numberOrNull('actual'), partial: text('amount') === 'part', completedOn: text('completedOn'), log }, nowInstant()), workout: workout ?? activity.workout }
}
