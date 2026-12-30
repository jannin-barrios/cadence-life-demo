import { useState, type ReactNode } from 'react'
import type { Repository } from '../../data/Repository'
import { isExpected, sortForTimeline, type Activity } from '../../domain/activity'
import { addDays, formatDate, formatMinutes, weekOf, type IsoDate } from '../../domain/dates'
import { exerciseOf, isExercise, MOVEMENTS } from '../../domain/exercise'
import { GUIDES, type ExerciseKey } from '../../domain/workout/library'
import { formatPace, formatTime, paceFor, racesOf, type Kind, type Race } from '../../domain/workout/pace'
import { expectedKm, GOOD_NEEDED, planOf, prescriptionFor, progressOf, trendOf } from '../../domain/workout/progress'
import { minutesOf, mostStep, prescribe, TEMPLATES, type TemplateKey } from '../../domain/workout/workout'
import type { SaveActivities } from '../ActivityCard'
import { ActivityDialog, type DialogRequest } from '../ActivityDialog'
import { ActivitySheet } from '../ActivitySheet'
import { Icon } from '../Icon'
import { Problem } from '../Problem'
import { usePlan } from '../usePlan'
import { describe, describeUnplaced, timeOf } from '../words'
import { ExerciseDialog } from './ExerciseDialog'
import { Figure } from './Figure'
import './movement.css'
import { RaceDialog } from './RaceDialog'
import { useTraining, type Training } from './useTraining'
import { describeRun, hasWorkout } from './words'

const WEEKS_BACK = 4
const FACES: Record<TemplateKey, ExerciseKey | 'run'> = { 'easy-run': 'run', 'long-run': 'run', 'core-lines': 'reverse-crunch', 'balance-turns': 'passe' }
const dayName = (date: IsoDate, today: IsoDate) => (date === today ? 'Today' : date === addDays(today, 1) ? 'Tomorrow' : formatDate(date, { weekday: 'long' }))

/** What to do next, how the week goes, and where the running plan is. Everything is read from the activities you already have. */
export function MovementView({ repository, top, today }: { repository: Repository; top: ReactNode; today: IsoDate }) {
  const [openedId, setOpenedId] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogRequest | null>(null)
  const [guide, setGuide] = useState<ExerciseKey | null>(null)
  const [race, setRace] = useState<Race | 'new' | null>(null)
  const { data: plan, error, reload, change } = usePlan(repository, addDays(weekOf(today)[0]!, -7 * WEEKS_BACK), addDays(today, 13))
  const { data: training, reload: again } = useTraining(repository, today)
  const save: SaveActivities = async (changed, shown) => { const problem = await change(() => repository.save({ activities: changed }), shown); void again(false, true); return problem }

  const moves = (plan?.activities ?? []).filter((a) => a.category === 'movement' && a.status !== 'rescheduled')
  const opened = moves.find((a) => a.id === openedId)
  const week = weekOf(today)
  const inOrder = (list: Activity[]) => sortForTimeline(list).sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))
  const ofWeek = inOrder(moves.filter((a) => week.includes(a.plannedDate)))
  const next = inOrder(moves.filter((a) => a.status === 'open' && a.plannedDate >= today)).find((a) => hasWorkout(a, plan!.routines) && planOf(a, plan!.routines))

  return (
    <div className="app movement-screen">
      <header>
        {top}
        <div className="heading"><h1>Movement</h1><p className="date">What to do, and how it goes</p></div>
      </header>
      <main>
        <Problem message={error} onReload={() => void reload()} />
        {(plan === null || training === null) && !error && <p className="hint loading">Loading your sessions…</p>}
        {plan && training && (
          <>
            {next
              ? <Next activity={next} training={training} sameDay={plan.activities.filter((a) => a.plannedDate === next.plannedDate)} today={today} onOpen={() => setOpenedId(next.id)} />
              : <div className="panel empty"><Icon name="movement" /><h2>No workouts yet</h2><p>Open a routine of exercise in Routines and choose its workout. Cadence then tells you what to do each time.</p></div>}
            <div className="movement-halves">
              <div>
                <Week activities={ofWeek} {...{ training, today }} onOpen={setOpenedId} />
                <Results activities={moves} {...{ training, today }} />
              </div>
              <Running {...{ training, today }} onRace={setRace} />
            </div>
            <section>
              <h2>Exercises<small>{Object.keys(GUIDES).length}</small></h2>
              <ul className="library">
                {(Object.keys(GUIDES) as ExerciseKey[]).map((key) => <li key={key}><button onClick={() => setGuide(key)}><Figure of={key} /><strong>{GUIDES[key].name}</strong><span className="hint">{GUIDES[key].trains}</span></button></li>)}
              </ul>
            </section>
          </>
        )}
      </main>
      <button className="primary quick-add" onClick={() => setDialog({ kind: 'add', day: today, canLog: true, category: 'movement' })}>Add a session</button>

      {opened && plan && !dialog && (
        <ActivitySheet plan={plan} activity={opened} {...{ repository, today }} sameDay={plan.activities.filter((a) => a.plannedDate === opened.plannedDate)} conflict={plan.conflicts.get(opened.id)} noTime={describeUnplaced(plan.unplaced.get(opened.id))} onSave={save}
          onEdit={() => setDialog({ kind: 'edit', activity: opened })} onMove={() => setDialog({ kind: 'move', activity: opened })} onLog={() => setDialog({ kind: 'log', activity: opened })} onClose={() => setOpenedId(null)} />
      )}
      {dialog && <ActivityDialog request={dialog} tools={{ repository, today, change }} goals={plan?.goals ?? []} onClose={() => { setDialog(null); setOpenedId(null) }} onSave={save} onDelete={(activity) => change(() => repository.save({ remove: { activities: [activity] } }))} />}
      {guide && <ExerciseDialog exercise={guide} onClose={() => setGuide(null)} />}
      {race && training && (
        <RaceDialog race={race === 'new' ? null : training.activities.find((a) => a.id === race.id) ?? null} {...{ repository, today }} onClose={() => setRace(null)} onSave={(activity) => save([activity])}
          onDelete={async (activity) => { const problem = await change(() => repository.save({ remove: { activities: [activity] } })); void again(false, true); return problem }} />
      )}
    </div>
  )
}

function Next({ activity, training, sameDay, today, onOpen }: { activity: Activity; training: Training; sameDay: Activity[]; today: IsoDate; onOpen: () => void }) {
  const { workout, why } = prescriptionFor(activity, training.activities, training.routines, sameDay)!
  const km = expectedKm(workout)
  return (
    <section className="panel next-workout" aria-label="Next workout">
      <Figure of={FACES[workout.template]} />
      <div>
        <p className="when">{dayName(activity.plannedDate, today)}{activity.plannedStart && ` at ${activity.plannedStart}`}</p>
        <h2>{activity.title}</h2>
        <p>{workout.run ? describeRun(workout.run) : `${workout.items.length} exercises`}, {minutesOf(workout)} minutes in all{km && `, about ${km.km[0]} to ${km.km[1]} km ${km.of}`}</p>
        <p className="hint">{why}</p>
        <button className="primary" onClick={onOpen}>See the workout</button>
      </div>
    </section>
  )
}

/** Only what really happened counts, and recovery is good without being a session. */
function Week({ activities, training, today, onOpen }: { activities: Activity[]; training: Training; today: IsoDate; onOpen: (id: string) => void }) {
  const kindOf = (a: Activity) => exerciseOf(a, training.routines)
  const isSession = (a: Activity) => { const kind = kindOf(a); return kind === null || isExercise(kind) }
  const done = activities.filter((a) => a.status === 'completed' && isSession(a))
  const minutes = done.reduce((sum, a) => sum + (a.actualMinutes ?? 0), 0)
  const recovery = activities.some((a) => a.status === 'completed' && kindOf(a) === 'recovery')
  return (
    <section>
      <h2>This week<small>{done.length} {done.length === 1 ? 'session' : 'sessions'} done{minutes > 0 && `, ${formatMinutes(minutes)}`}</small></h2>
      {activities.length === 0 ? <p className="hint">Nothing planned this week.</p> : (
        <ol className="cards week-moves">
          {activities.map((a) => {
            const kind = kindOf(a)
            return (
              <li key={a.id} className={`card ${a.status}`}>
                <button className="title" onClick={() => onOpen(a.id)}>{a.title}</button>
                <p className="meta"><span>{dayName(a.plannedDate, today)}{a.plannedStart && a.status === 'open' && `, ${timeOf(a)}`}</span>{a.status !== 'open' && <strong>{describe(a)}</strong>}{kind && <span>{MOVEMENTS[kind]}</span>}{!isSession(a) && <span>not counted as a session</span>}</p>
              </li>
            )
          })}
        </ol>
      )}
      {recovery && <p className="hint">Physical recovery is good for you, and it is never one of your sessions.</p>}
    </section>
  )
}

const KINDS: { kind: Kind; name: string; about: string }[] = [
  { kind: 'easy', name: 'Easy', about: 'Effort 3 to 4. Most of your running.' },
  { kind: 'long', name: 'Long', about: 'Effort 3 to 5. A little slower than easy.' },
  { kind: 'faster', name: 'Faster', about: 'Effort 6 to 8. Only for later, and only if you choose it.' },
]
function Running({ training: { activities, routines }, today, onRace }: { training: Training; today: IsoDate; onRace: (race: Race | 'new') => void }) {
  const running = routines.filter((r) => r.workout && TEMPLATES[r.workout.template].kind === 'run' && r.archivedOn === null && !r.proposed)
  const races = racesOf(activities, routines)
  if (running.length === 0) return null
  const pacesFrom = running.map((r) => r.workout!.pacesFrom).filter((d) => d !== null).sort()[0] ?? null
  const hasPaces = pacesFrom !== null && today >= pacesFrom
  return (
    <section>
      <h2>Your running plan</h2>
      <div className="panel running-plan">
        {running.map((r) => {
          const { template } = r.workout!
          const { step, good, why } = progressOf(template, activities, routines, addDays(today, 1))
          return (
            <div key={r.id} className="ladder">
              <h3>{r.title}<small>{minutesOf(prescribe(template, step))} min</small></h3>
              <p>{describeRun(prescribe(template, step).run!)}</p>
              <span className="rungs" role="img" aria-label={`Step ${step + 1} of ${mostStep(template) + 1}`}>{Array.from({ length: mostStep(template) + 1 }, (_, i) => <i key={i} className={i < step ? 'past' : i === step ? 'now' : undefined} />)}</span>
              <p className="hint">{why}{step < mostStep(template) && good > 0 && ` ${good} of ${GOOD_NEEDED} good ones.`}</p>
            </div>
          )
        })}
        <p className="hint">A step comes after {GOOD_NEEDED} comfortable sessions, never after a date. A missed one changes nothing, and nothing is added to make up for it.</p>
      </div>

      <div className="panel paces">
        <h3>Target paces</h3>
        {!hasPaces && <p className="hint">{pacesFrom === null ? 'This plan goes by effort only.' : `Until ${formatDate(pacesFrom, { day: 'numeric', month: 'long' })} you run by time and effort. Write down your distance and minutes, because your paces will come from them.`}</p>}
        {hasPaces && KINDS.map(({ kind, name, about }) => {
          const withWalks = kind !== 'faster' && prescribe(kind === 'long' ? 'long-run' : 'easy-run', progressOf(kind === 'long' ? 'long-run' : 'easy-run', activities, routines, addDays(today, 1)).step).run!.walk > 0
          const { range, missing } = paceFor(kind, withWalks, today, activities, routines)
          return (
            <details key={kind} className="pace">
              <summary><strong>{name}</strong><span>{range ? `${formatPace(range.from)} to ${formatPace(range.to)} min per km` : 'Not yet'}</span></summary>
              <p className="hint">{about} {range ? range.why : missing}{range?.about === 'main' && ' It is an average with the walks included.'}{range?.about === 'whole' && ' It is an average of whole sessions, warm-up included.'}</p>
            </details>
          )
        })}
        <h3>Races<button className="link" onClick={() => onRace('new')}>Add a result</button></h3>
        {races.length === 0 && <p className="hint">None yet. With the distance, the date and the finish time of a past race, Cadence can compare your paces with it.</p>}
        <ul className="races">
          {races.map((r) => <li key={r.id}><button onClick={() => onRace(r)}><strong>{r.title}</strong><span>{r.km} km in {formatTime(r.seconds)}</span><span className="hint">{formatDate(r.date, { day: 'numeric', month: 'short', year: 'numeric' })}, {formatPace(Math.round(r.seconds / r.km))} per km</span></button></li>)}
        </ul>
      </div>
    </section>
  )
}

/** Doing what you planned and getting better are two questions, so they get two answers. */
function Results({ activities, training, today }: { activities: Activity[]; training: Training; today: IsoDate }) {
  const from = addDays(weekOf(today)[0]!, -7 * WEEKS_BACK)
  const kindOf = (a: Activity) => exerciseOf(a, training.routines)
  const planned = activities.filter((a) => a.plannedDate >= from && a.plannedDate < today && isExpected(a) && !a.optional && kindOf(a) !== 'recovery' && kindOf(a) !== 'commute')
  const done = planned.filter((a) => a.status === 'completed').length
  const { longest, easy } = trendOf(training.activities, training.routines, today, Number(today.slice(0, 4)))
  return (
    <section>
      <h2>How it goes</h2>
      <dl className="panel results">
        <div><dt>Doing what you planned</dt><dd>{planned.length === 0 ? 'Nothing planned yet' : `${done} of ${planned.length} sessions`}</dd><dd className="hint">Since {formatDate(from, { day: 'numeric', month: 'long' })}. It says how steady you are, not how fit.</dd></div>
        <div><dt>Longest run this year</dt><dd>{longest ? `${longest.km} km` : 'No distance yet'}</dd>{longest && <dd className="hint">{formatDate(longest.date, { day: 'numeric', month: 'long' })}</dd>}</div>
        <div><dt>Easy pace, at the same effort</dt><dd>{easy ? `${formatPace(easy.before)}, now ${formatPace(easy.now)}` : 'Not enough runs yet'}</dd><dd className="hint">{easy ? 'Whole easy runs of the last four weeks, against the eight before.' : 'It needs two easy runs in each period, with distance, minutes and effort.'}</dd></div>
      </dl>
    </section>
  )
}
