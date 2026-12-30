import { useEffect, useRef, useState } from 'react'
import type { Activity } from '../../domain/activity'
import { formatDate } from '../../domain/dates'
import type { Routine } from '../../domain/routine'
import { guideOf } from '../../domain/workout/library'
import { formatPace } from '../../domain/workout/pace'
import { adapt, expectedKm, planOf, prescriptionFor, type Change, type Prescription } from '../../domain/workout/progress'
import { canDropWalks, doneOf, mainSeconds, minutesOf, mostStep, newAt, setItem, TEMPLATES, VERSIONS, type RunPart, type Version, type Workout } from '../../domain/workout/workout'
import { Icon } from '../Icon'
import { Countdown } from './Countdown'
import { Figure } from './Figure'
import './movement.css'
import type { Training } from './useTraining'
import { describeDose, describeEffort, describeRun, formatSeconds, plannedAndActual, TALK } from './words'

type Props = {
  activity: Activity
  training: Training
  sameDay: Activity[]
  onSave: (activity: Activity) => Promise<string | null>
  /** Opens the form for how it went, with this version of the workout. */
  onFinish: () => void
}

/** What to do, from the first minute to the last. It is the same wherever you open it, because it lives inside the activity. */
export function WorkoutPanel({ activity, training, sameDay, onSave, onFinish }: Props) {
  const { activities, routines } = training
  const prescription = prescriptionFor(activity, activities, routines, sameDay)
  const saved = prescription?.workout ?? null
  // Ticks show at once and are saved one after another, so a quick second tap never waits or gets lost.
  const [draft, setDraft] = useState<Workout | null>(null)
  const waiting = useRef<Workout | null>(null)
  const latest = useRef(activity)
  latest.current = activity
  const [problem, setProblem] = useState('')

  async function change(next: Workout) {
    setDraft(next)
    const isSaving = waiting.current !== null
    waiting.current = next
    if (isSaving) return
    let sent: Workout | null = null
    while (waiting.current !== sent) {
      sent = waiting.current!
      const failed = await onSave({ ...latest.current, workout: sent })
      if (failed !== null) { setProblem(failed); setDraft(null); break }
    }
    waiting.current = null
  }

  if (prescription === null || saved === null) return null
  const workout = draft ?? saved
  const isOpen = activity.status === 'open'
  const { name, about, kind } = TEMPLATES[workout.template]
  const minutes = minutesOf(workout)
  const expected = expectedKm(workout)
  const over = isOpen && activity.plannedMinutes !== null ? minutes - activity.plannedMinutes : 0
  const pacesFrom = planOf(activity, routines)?.pacesFrom ?? null

  return (
    <section className="workout" aria-label={`${name}: the workout`}>
      <p className="lead">{about}</p>
      <dl className="workout-facts">
        <div><dt>In all</dt><dd>{workout.run ? '' : 'about '}{minutes} min</dd></div>
        <div><dt>Effort</dt><dd>{describeEffort(workout.run?.effort ?? [...TEMPLATES[workout.template].effort])}</dd></div>
        {workout.run
          ? <div><dt>Distance</dt><dd>{expected ? `${expected.km[0]} to ${expected.km[1]} km` : 'Not a target'}</dd></div>
          : <div><dt>Exercises</dt><dd>{isOpen && doneOf(workout) > 0 ? `${doneOf(workout)} of ${workout.items.length}` : workout.items.length}</dd></div>}
      </dl>
      <p className="talk">{TALK[kind]}</p>
      {isOpen && <p className="hint">{prescription.why}</p>}
      {isOpen && kind === 'circuit' && <Strength workout={workout} lastNote={prescription.progress.last?.log.note} onEasier={() => void change(adapt('less', activity, { ...prescription, workout }, activities, routines))} />}
      {isOpen && prescription.cautions.map((c) => <p key={c.text} className="caution"><Icon name="alert" />{c.text}</p>)}
      {over > 5 && <p className="caution"><Icon name="alert" />It lasts {over} minutes more than your calendar keeps for it. Give it more time, or choose the lighter one.</p>}
      {problem && <p role="alert" className="error">{problem}</p>}

      {!isOpen && activity.status === 'completed' && <Compared rows={plannedAndActual(activity, workout, minutes, expected ? `${expected.km[0]} to ${expected.km[1]} km` : 'Not a target')} />}
      {workout.run && <Run run={workout.run} />}
      {workout.run && isOpen && <Pace run={workout.run} missing={prescription.missingPace} before={pacesFrom !== null && activity.plannedDate < pacesFrom ? pacesFrom : null} hasPaces={pacesFrom !== null} of={expected?.of} />}
      {workout.items.length > 0 && (
        <ol className="exercises">
          {workout.items.map((item, i) => <Exercise key={`${item.exercise}-${i}`} workout={workout} index={i} onChange={isOpen ? (next) => void change(next) : undefined} />)}
        </ol>
      )}
      {isOpen && <Choices {...{ workout, prescription, activity, activities, routines }} onChange={(next) => void change(next)} />}
      {isOpen && <button className="primary finish" onClick={onFinish}>Finish and write it down</button>}
    </section>
  )
}

function Compared({ rows }: { rows: [string, string, string][] }) {
  return (
    <table className="compared">
      <thead><tr><th scope="col"><span className="visually-hidden">What</span></th><th scope="col">Planned</th><th scope="col">What you did</th></tr></thead>
      <tbody>{rows.filter(([, planned, actual]) => planned || actual).map(([what, planned, actual]) => <tr key={what}><th scope="row">{what}</th><td>{planned || '–'}</td><td>{actual || <span className="hint">Not written down</span>}</td></tr>)}</tbody>
    </table>
  )
}

/** The whole run as one line, to scale, and then the same in words. */
function Run({ run }: { run: RunPart }) {
  const parts = Array.from({ length: run.times }, (_, i) => i)
  return (
    <>
      <div className="run-line" aria-hidden="true">
        <i className="walk" style={{ flexGrow: run.warmUp * 60 }} />
        {parts.map((i) => <span key={i} style={{ flexGrow: run.run + run.walk }}><i className="run" style={{ flexGrow: run.run }} />{run.walk > 0 && <i className="walk" style={{ flexGrow: run.walk }} />}</span>)}
        <i className="walk" style={{ flexGrow: run.coolDown * 60 }} />
      </div>
      <p className="hint run-key" aria-hidden="true"><i className="run" />Run<i className="walk" />Walk</p>
      <ol className="run-parts">
        <li><Figure of="walk" /><div><h3>Warm-up<span>{run.warmUp} min</span></h3><p>Walk briskly. In the last minute, add ten ankle circles and ten small skips.</p></div></li>
        <li><Figure of="run" /><div><h3>Main part<span>{Math.round(mainSeconds(run) / 6) / 10} min</span></h3><p><strong>{describeRun(run)}</strong></p><p>Short, light steps. Start slower than you think you need.</p></div></li>
        <li><Figure of="calf-stretch" /><div><h3>Cool-down<span>{run.coolDown} min</span></h3><p>Walk until your breathing is quiet. Then stretch your calves and the front of your hips, 30 seconds each.</p></div></li>
      </ol>
    </>
  )
}

const WHAT: Record<NonNullable<RunPart['pace']>['about'], string> = { running: 'while you run', main: 'on average in the main part, walks included', whole: 'on average in the whole session, warm-up included' }
function Pace({ run, missing, before, hasPaces, of }: { run: RunPart; missing: string; before: string | null; hasPaces: boolean; of?: string }) {
  if (run.pace) return (
    <div className="pace-target">
      <p><strong>{formatPace(run.pace.from)} to {formatPace(run.pace.to)}</strong> min per km, {WHAT[run.pace.about]}</p>
      {of && <p className="hint">The distance at the top is only what you cover {of}.</p>}
      <p className="hint">{run.pace.why}</p>
      <p className="hint">Effort comes first. If it feels harder than {run.effort[1]} of 10, forget the pace.</p>
    </div>
  )
  if (!hasPaces) return null
  return <p className="hint">{before ? `By time and effort, without a pace. Target paces begin on ${formatDate(before, { day: 'numeric', month: 'long' })}.` : `No target pace yet. ${missing}`}</p>
}

const VERSION_NAMES: Record<Version, string> = { easier: 'Easier', usual: 'As described', harder: 'Harder' }
function Exercise({ workout, index, onChange }: { workout: Workout; index: number; onChange?: (next: Workout) => void }) {
  const item = workout.items[index]!
  const guide = guideOf(item.exercise)
  const [open, setOpen] = useState(false)
  return (
    <li className={item.done ? 'exercise is-done' : 'exercise'} aria-label={guide.name}>
      <button className="exercise-top" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Figure of={item.exercise} />
        <span className="exercise-name">
          <strong>{guide.name}</strong>
          <span>{describeDose(item)}</span>
          {(item.rest > 0 && item.sets > 1) && <span className="hint">Rest {formatSeconds(item.rest)} between sets</span>}
          {item.version !== 'usual' && <span className="form-today"><b>{VERSION_NAMES[item.version]}</b> {guide[item.version]}</span>}
        </span>
      </button>
      {onChange ? (
        <button className="check" aria-label={`${guide.name} done`} aria-pressed={item.done} onClick={() => onChange(setItem(workout, index, { done: !item.done }))}><i>{item.done && <Icon name="check" />}</i></button>
      ) : item.done && <span className="check"><i><Icon name="check" /></i></span>}
      {open && (
        <div className="exercise-more">
          <ol className="how">{guide.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          <p><strong>Watch</strong> {guide.watch}</p>
          <p className="hint">Trains: {guide.trains}. You need: {guide.equipment.toLowerCase()}.</p>
          {onChange && (
            <fieldset className="chips plain">
              <legend>How you do it today</legend>
              {VERSIONS.map((v) => <label key={v}><input type="radio" name={`version-${index}`} checked={item.version === v} onChange={() => onChange(setItem(workout, index, { version: v }))} />{VERSION_NAMES[v]}</label>)}
            </fieldset>
          )}
          {onChange && (item.seconds !== null || item.rest > 0) && (
            <div className="actions">
              {item.seconds !== null && <Countdown seconds={item.seconds} label="Hold" />}
              {item.rest > 0 && item.sets > 1 && <Countdown seconds={item.rest} label="Rest" />}
            </div>
          )}
        </div>
      )}
    </li>
  )
}

/** What is different in this session, the version for a tired day, and what has to happen before it gets harder. */
function Strength({ workout, lastNote, onEasier }: { workout: Workout; lastNote?: string; onEasier: () => void }) {
  const isEasier = workout.size === 'lighter'
  return (
    <>
      <p className="step-note"><strong>{isEasier ? 'Easier today' : `Step ${workout.step + 1} of ${mostStep(workout.template) + 1}`}</strong> {isEasier ? 'One set less, and the easier form of each strength exercise. Your step stays where it is.' : newAt(workout.template, workout.step)}</p>
      {lastNote && <p className="hint">You wrote last time: {lastNote}</p>}
      {!isEasier && <div className="actions"><button className="small" onClick={onEasier}>Easier, for a tired day</button></div>}
      <details className="fold">
        <summary>When it gets harder</summary>
        <div className="fold-fields">
          <ul className="criteria">
            <li>Two sessions in a row with every exercise ticked. Tick one only when your technique held until the last repetition.</li>
            <li>An effort of {TEMPLATES[workout.template].effort[1]} of 10 or less, so you had about two repetitions left.</li>
            <li>No pain. After pain, a hard day or a long break, it stays the same or goes a step back.</li>
          </ul>
          <p className="hint">Weight is optional. Choose one that you could lift three more times, and write it in the notes to find it here next time. Stop a set when your form changes, also if repetitions are left.</p>
        </div>
      </details>
    </>
  )
}

/** Yours to decide, every time. Nothing here happens by itself. */
function Choices({ workout, prescription, activity, activities, routines, onChange }: { workout: Workout; prescription: Prescription; activity: Activity; activities: Activity[]; routines: Routine[]; onChange: (next: Workout) => void }) {
  const make = (change: Change) => adapt(change, activity, { ...prescription, workout }, activities, routines)
  const isTop = workout.step >= mostStep(workout.template)
  return (
    <details className="fold">
      <summary>Change this session</summary>
      <div className="fold-fields">
        <div className="actions choices">
          {workout.run && <button className="small" disabled={workout.size === 'lighter'} onClick={() => onChange(make('less'))}>Make it lighter</button>}
          {prescription.progress.last?.workout && <button className="small" onClick={() => onChange(make('repeat'))}>Repeat the last one</button>}
          <button className="small" disabled={isTop || !prescription.canDoMore} onClick={() => onChange(make('more'))}>A step more</button>
          {canDropWalks(workout) && <button className="small" onClick={() => onChange(make('no-walks'))}>Without walks</button>}
          {activity.workout && <button className="small" onClick={() => onChange(make('usual'))}>As Cadence suggests</button>}
        </div>
        <p className="hint">{!prescription.canDoMore ? 'A step more is closed today, because of how the last days went. ' : ''}It changes only this session, and what you ticked starts again. The next ones follow how it goes.</p>
      </div>
    </details>
  )
}

export function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | undefined
    void navigator.wakeLock?.request('screen').then((l) => { lock = l }, () => {})
    return () => void lock?.release()
  }, [])
}
