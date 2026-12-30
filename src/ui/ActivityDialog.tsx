import { useEffect, useState, type ReactNode } from 'react'
import { previewSeries, type SeriesPreview } from '../data/changeRoutine'
import { loadDays } from '../data/loadDays'
import type { Repository } from '../data/Repository'
import {
  COMMITMENTS, editActivity, hasDistance, isSuggested, lastDayOf, logExtra, logMinutes, moveTo, planActivity, recordFacts,
  type Activity, type ActivityInput, type Category, type Commitment,
} from '../domain/activity'
import { previewDays, settle, type Choices, type Preview } from '../domain/dayChange'
import { addDays, datesBetween, formatDate, nowInstant, weekOf, type IsoDate, type IsoTime } from '../domain/dates'
import type { Movement } from '../domain/exercise'
import { takesLinks, type Goal } from '../domain/goal'
import { suggestion, type Routine, type SeriesPatch, type SeriesScope } from '../domain/routine'
import { CategoryField } from './CategoryField'
import { Changes } from './Changes'
import { Dialog, readForm } from './Dialog'
import { factsFrom, LogFields } from './LogFields'
import { MoveFields } from './MoveFields'
import { SeriesChanges } from './SeriesChanges'
import { offerUndo } from './undo'
import { useDoubt } from './useDoubt'
import { isLedByTeacher, prescriptionFor } from '../domain/workout/progress'
import { useTraining } from './movement/useTraining'
import { messageOf } from './usePlan'
import { useNow } from './useToday'
import { COMMITMENT_NAMES } from './words'

export type DialogRequest =
  | { kind: 'add'; day: IsoDate; canLog: boolean; category?: Category; happened?: boolean; goal?: { goal: Goal; happened: boolean }; isClass?: boolean }
  | { kind: 'edit'; activity: Activity; repeat?: SeriesPatch } // repeat = what to do in every session from this one on. It opens with the sessions that change
  | { kind: 'move'; activity: Activity; sameDay?: boolean } // sameDay = only its time is in question
  | { kind: 'log'; activity: Activity }

/** What the forms need besides the activity itself. `change` is for changing a whole routine, so adding something new works without it. */
export type Tools = { repository: Repository; today: IsoDate; change?: (action: () => Promise<void>) => Promise<string | null> }
/** How far a change to one day of a routine goes. */
type Scope = 'one' | SeriesScope

type Props = {
  request: DialogRequest
  tools: Tools
  goals: Goal[]
  onClose: () => void
  onSave: (changed: Activity[]) => Promise<string | null>
  onDelete: (activity: Activity) => Promise<string | null>
}

const TITLES = { add: 'New activity', edit: 'Edit activity', move: 'Reschedule', log: 'How it went' }

export function ActivityDialog({ request, tools, goals, onClose, onSave, onDelete }: Props) {
  const [routines, setRoutines] = useState<Routine[]>([])
  const repeat = request.kind === 'edit' ? request.repeat : undefined
  const [scope, setScope] = useState<Scope>(repeat ? 'following' : 'one')
  const [ofSeries, setOfSeries] = useState<{ preview: SeriesPreview; patch: SeriesPatch } | null>(null)
  const [problem, setProblem] = useState('')
  const [step, setStep] = useState<{ preview: Preview; save: Activity[] } | null>(null) // what a change of classes runs into
  const [choices, setChoices] = useState<Choices>({})
  const now = useNow()
  const { repository, today, change } = tools
  const doubtAbout = useDoubt(repository, today)
  useEffect(() => {
    if (request.kind === 'edit' && request.activity.routineDate !== null) void repository.listRoutines().then(setRoutines, () => setRoutines([])) // without them, only this day can change
  }, [repository])
  const lookAhead = async (activity: Activity, patch: SeriesPatch, scope: SeriesScope) => {
    const preview = await previewSeries(repository, { activity, patch, scope, today, now })
    setOfSeries({ preview, patch })
    return preview
  }
  useEffect(() => {
    if (request.kind === 'edit' && repeat) lookAhead(request.activity, repeat, 'following').catch((cause: unknown) => setProblem(messageOf(cause)))
    // Only once, when it opens.
  }, [])
  // After a workout, the form asks for what the next one depends on.
  const logged = request.kind === 'log' ? request.activity : null
  const { data: training } = useTraining(logged?.category === 'movement' ? repository : null, today)
  const workout = logged && training ? prescriptionFor(logged, training.activities, training.routines)?.workout ?? null : null
  const isLesson = logged !== null && training !== null && isLedByTeacher(logged, training.routines)
  const routine = request.kind === 'edit' ? routines.find((r) => r.id === request.activity.routineId) : undefined

  const isChoosing = request.kind === 'move' && (request.sameDay === true || isSuggested(request.activity))
  // Deleting one day of a routine would only make the routine suggest it again.
  const canDelete = request.kind === 'edit' && request.activity.routineDate === null
  return (
    <Dialog
      title={step || ofSeries || repeat ? 'What changes' : request.kind === 'add' && request.isClass ? 'New class' : isChoosing ? 'Choose a time' : TITLES[request.kind]}
      submitLabel={step || ofSeries || repeat ? 'Confirm' : isChoosing ? 'Use this time' : request.kind === 'move' ? 'Reschedule' : 'Save'}
      onBack={step ? () => setStep(null) : ofSeries && !repeat ? () => setOfSeries(null) : undefined}
      onClose={onClose}
      onSubmit={async (form) => {
        if (step) return onSave([...step.save, ...settle(step.preview, choices, false)])
        if (ofSeries && change) return change(async () => {
          const { preview } = ofSeries
          const undo = await preview.save()
          offerUndo(`${(preview.sessions[0]?.after ?? preview.sessions[0]?.before)!.title}: ${preview.scope === 'all' ? 'the entire series changed' : 'this one and all future ones changed'}.`, undo)
        })
        if (repeat) return problem || 'Still looking at the sessions ahead.'
        if (scope === 'one' || !routine || !change || request.kind !== 'edit') {
          const changed = request.kind === 'log' ? [factsFrom(request.activity, form, workout, isLesson)] : changesFrom(request, form)
          const doubt = request.kind === 'move' ? null : await doubtAbout(changed[0]!, request.kind === 'add' ? null : request.activity)
          if (doubt) return doubt
          const preview = await previewClasses(tools, changed, request.kind === 'add' ? null : request.activity, now)
          if (preview === null || preview.affected.length === 0) return onSave(changed)
          setChoices({})
          setStep({ preview, save: changed })
          return 'stay'
        }
        const { activity } = request
        const typed = inputFrom(form)
        const weekday = readForm(form).numberOrNull('weekday')
        const rule = suggestion(routine, activity.routineDate!)
        // What you did not touch must not become the rule for every day. If you touched nothing, this day as it is becomes the rule.
        const patch = [patchOf(typed, activity, routine, weekday), patchOf(typed, rule, routine, weekday)].find((p) => Object.keys(p).length > 0)
        if (!patch) return 'Nothing is different yet. Change something first.'
        const preview = await lookAhead(activity, patch, scope)
        if (preview.sessions.length > 0) return 'stay'
        setOfSeries(null)
        return 'No session ahead would change.'
      }}
      danger={canDelete && !step && !ofSeries ? { label: 'Delete', confirm: 'Delete for good?', run: () => onDelete(request.activity) } : undefined}
    >
      {step && <p>Nothing firm moves by itself. Decide what happens with what is now in the way.</p>}
      {step && <Changes preview={step.preview} choices={choices} onChoices={setChoices} excusePast={false} onExcusePast={() => {}} />}
      {ofSeries && <SeriesChanges preview={ofSeries.preview} />}
      {repeat && !ofSeries && <p className="hint" role="status">{problem || 'Looking at the sessions ahead…'}</p>}
      <div className="stack" hidden={step !== null || ofSeries !== null || repeat !== undefined}>
      {request.kind === 'move' && <MoveFields activity={request.activity} isChoosing={isChoosing} {...tools} />}
      {request.kind === 'log' && training && <LogFields activity={request.activity} {...{ today, workout, isLesson }} />}
      {(request.kind === 'add' || request.kind === 'edit') && (
        <ActivityFields request={request} today={today} goals={goals} scope={scope}>
          {routine && request.kind === 'edit' && request.activity.status === 'open' && <ScopeField scope={scope} onChange={setScope} routine={routine} hasFollowing={lastDayOf({ ...request.activity, plannedDate: request.activity.routineDate!, plannedStart: null }) >= today} />}
        </ActivityFields>
      )}
      </div>
    </Dialog>
  )
}

/** When a class appears or gets other hours, this finds what it runs into. For anything else there is nothing to ask. */
async function previewClasses({ repository, today }: Tools, changed: Activity[], original: Activity | null, now: IsoTime): Promise<Preview | null> {
  const isAhead = (a: Activity) => a.commitment === 'class' && a.status === 'open' && a.plannedDate >= today
  const classes = changed.filter(isAhead)
  if (classes.length === 0) return null
  const dates = [...classes, ...(original && isAhead(original) ? [original] : [])].map((a) => a.plannedDate).sort()
  const [from, to] = [dates[0]!, dates.at(-1)!]
  const load = await loadDays(repository, addDays(today, -1), addDays(to, 9))
  const ids = changed.map((a) => a.id)
  return previewDays(load.days, load.days, datesBetween(from, to), { ...load, today, now, storedAfter: [...load.stored.filter((a) => !ids.includes(a.id)), ...changed], except: ids })
}

/** Turns what was typed into the activities to save. The rules themselves live in src/domain. */
function changesFrom(request: Exclude<DialogRequest, { kind: 'log' }>, form: FormData): Activity[] {
  const { text, textOrNull, numberOrNull } = readForm(form)
  if (request.kind === 'move') return moveTo(request.activity, text('date'), textOrNull('start'), numberOrNull('minutes'))

  const input = inputFrom(form)
  if (request.kind === 'add') {
    if (text('when') !== 'happened') return [planActivity(input)]
    const distance = numberOrNull('distance')
    return [recordFacts(logExtra(input, nowInstant()), { minutes: input.plannedMinutes, partial: false, completedOn: input.plannedDate, log: distance === null ? {} : { distance } }, nowInstant())]
  }

  const activity = onItsDay(request.activity)
  // An unplanned activity has no planned duration, so its form only asks for the real one.
  const edited = editActivity(activity, activity.origin === 'extra' ? { ...input, plannedMinutes: null } : input)
  return [activity.status === 'completed' ? logMinutes(edited, numberOrNull('actual')) : edited]
}

/** The one day of something unplanned is the day it happened, which older versions could leave behind. */
const onItsDay = (a: Activity): Activity => (a.origin === 'extra' && a.completedOn !== null ? { ...a, plannedDate: a.completedOn } : a)

function inputFrom(form: FormData): ActivityInput {
  const { text, textOrNull, numberOrNull } = readForm(form)
  return {
    title: text('title'),
    category: text('category') as Category,
    note: text('note'),
    plannedDate: text('date'),
    plannedStart: textOrNull('start'),
    plannedMinutes: numberOrNull('minutes'),
    goalId: textOrNull('goal'),
    exercise: textOrNull('exercise') as Movement | null,
    commitment: text('commitment') as Commitment,
    byWeek: text('byWeek') === 'on',
  }
}

/** What is different from one version of a session, as a rule for its series. */
function patchOf(typed: ActivityInput, was: Activity, routine: Routine, weekday: number | null): SeriesPatch {
  const start = typed.plannedStart !== was.plannedStart && !routine.byWeek
  return {
    ...(typed.title.trim() === was.title ? {} : { title: typed.title }),
    ...(typed.category === was.category ? {} : { category: typed.category }),
    ...((typed.exercise ?? null) === (was.exercise ?? routine.exercise) ? {} : { exercise: typed.exercise ?? null }),
    ...(typed.note.trim() === was.note || routine.steps.length > 0 ? {} : { note: typed.note }),
    ...((typed.goalId ?? null) === was.goalId ? {} : { goalId: typed.goalId ?? null }),
    ...(typed.commitment === was.commitment || typed.commitment === 'class' ? {} : { commitment: typed.commitment }),
    ...(typed.plannedMinutes === was.plannedMinutes ? {} : { minutes: typed.plannedMinutes }),
    ...(start ? { start: typed.plannedStart } : {}),
    ...(weekday === null || weekday === routine.weekdays[0] ? {} : { weekdays: [weekday] }),
  }
}

const SCOPES: Record<Scope, string> = { one: 'This occurrence only', following: 'This and all future occurrences', all: 'Entire series' }
const DAY_NAMES = weekOf('2027-01-04').map((date) => formatDate(date, { weekday: 'long' }))

function ScopeField({ scope, onChange, hasFollowing, routine }: { scope: Scope; onChange: (scope: Scope) => void; hasFollowing: boolean; routine: Routine }) {
  const hasOneDay = routine.weekdays.length === 1 && routine.everyDays === null && !routine.byWeek
  return (
    <div className="stack">
      <fieldset className="chips plain">
        <legend>What changes</legend>
        {(Object.keys(SCOPES) as Scope[]).filter((s) => s !== 'following' || hasFollowing).map((s) => (
          <label key={s}><input type="radio" name="scope" checked={s === scope} onChange={() => onChange(s)} />{SCOPES[s]}</label>
        ))}
      </fieldset>
      {scope !== 'one' && hasOneDay && <label>Day of the week<select name="weekday" defaultValue={routine.weekdays[0]}>{DAY_NAMES.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}</select></label>}
      {scope !== 'one' && <p className="hint">{scope === 'all' ? 'From today on. ' : ''}You see every session that changes before it is saved. What you recorded, and days you changed by hand, stay as they are.{hasOneDay || routine.byWeek ? '' : ' To change its days of the week, open Routines.'}{routine.steps.length > 0 ? ' What to do each week is in Routines.' : ''}</p>}
    </div>
  )
}

function ActivityFields({ request, today, goals: all, scope, children }: { request: Extract<DialogRequest, { kind: 'add' | 'edit' }>; today: IsoDate; goals: Goal[]; scope: Scope; children?: ReactNode }) {
  const activity = request.kind === 'edit' ? onItsDay(request.activity) : null
  const goals = all.filter(takesLinks)
  // Opened from a goal, the form starts filled in with that goal's details.
  const fromGoal = request.kind === 'add' ? request.goal : undefined
  const [happened, setHappened] = useState(fromGoal?.happened ?? (request.kind === 'add' && request.happened) ?? false)
  const [commitment, setCommitment] = useState<Commitment>(activity?.commitment ?? (request.kind === 'add' && request.isClass ? 'class' : 'flexible'))
  const isClass = commitment === 'class'
  const firstCategory = activity?.category ?? fromGoal?.goal.category ?? (request.kind === 'add' ? request.isClass ? 'learning' : request.category : undefined)
  const [category, setCategory] = useState(firstCategory)
  const [exercise, setExercise] = useState(activity?.exercise ?? null)
  const isRoutine = activity !== null && activity.routineId !== null
  const [byWeek, setByWeek] = useState(activity?.byWeek ?? false)
  const hasNoDay = byWeek && !happened && !isClass
  // A moved activity points at its copy, so its own date is history and stays fixed.
  const dateIsHistory = activity?.status === 'rescheduled'

  return (
    <>
      {children}
      {request.kind === 'add' && request.canLog && (
        <fieldset className="choice">
          <legend className="visually-hidden">Plan or log</legend>
          <label><input type="radio" name="when" value="plan" checked={!happened} onChange={() => setHappened(false)} />Plan it</label>
          <label><input type="radio" name="when" value="happened" checked={happened} onChange={() => setHappened(true)} />It happened</label>
        </fieldset>
      )}
      <label>
        What
        <input name="title" defaultValue={activity?.title ?? fromGoal?.goal.title} maxLength={200} required autoFocus={request.kind === 'add' && !fromGoal} autoComplete="off" />
      </label>
      <CategoryField initial={firstCategory} onChange={setCategory} exercise={{ initial: exercise, onChange: setExercise }} />
      <div className="row">
        <label hidden={scope !== 'one'}>
          {hasNoDay ? 'A day of its week' : 'Date'}
          <input name="date" type="date" defaultValue={activity?.plannedDate ?? (request.kind === 'add' ? request.day : '')} readOnly={dateIsHistory} max={happened || (activity?.origin === 'extra' && activity.status === 'completed') ? today : undefined} required />
        </label>
        <label hidden={scope !== 'one' && byWeek}>
          {isClass ? 'Starts at' : 'Start (optional)'}
          <input name="start" type="time" required={isClass} defaultValue={activity?.plannedStart ?? ''} />
        </label>
      </div>
      {!isRoutine && !happened && !isClass && activity?.origin !== 'extra' && <label className="tick"><input type="checkbox" name="byWeek" checked={byWeek} onChange={(e) => setByWeek(e.target.checked)} />Any day of that week is fine</label>}
      {isRoutine && byWeek && <input type="hidden" name="byWeek" value="on" />}
      {hasNoDay && scope === 'one' && <p className="hint">Without a start it waits in the list of its week and takes no hours.</p>}
      <div className="row">
        {activity?.origin !== 'extra' && (
          <label>
            {happened ? 'Minutes it took' : isClass ? 'Minutes it lasts' : 'Planned minutes'}
            <input name="minutes" type="number" required={isClass} inputMode="numeric" min={1} max={1440} defaultValue={activity?.plannedMinutes ?? fromGoal?.goal.sessionMinutes ?? ''} autoFocus={!!fromGoal} />
          </label>
        )}
        {happened && category === 'movement' && hasDistance(exercise) && <label>Distance, km<input name="distance" type="number" inputMode="decimal" min={0.01} max={500} step={0.01} /></label>}
        {activity?.status === 'completed' && (
          <label>
            Minutes it took
            <input name="actual" type="number" inputMode="numeric" min={1} max={1440} defaultValue={activity.actualMinutes ?? ''} />
          </label>
        )}
      </div>
      <label>
        How firm is it
        <select name="commitment" value={commitment} onChange={(e) => setCommitment(e.target.value as Commitment)}>
          {COMMITMENTS.filter((c) => c !== 'class' || !activity?.routineId).map((c) => <option key={c} value={c}>{COMMITMENT_NAMES[c]}</option>)}
        </select>
      </label>
      {commitment !== 'flexible' && <p className="hint">{isClass ? 'A school day takes its hours from its classes. Add each one, also two on the same day.' : 'Cadence never moves or hides it without asking you.'}</p>}
      {(goals.length > 0 || activity?.goalId) && (
        <label>
          Counts towards (optional)
          <select name="goal" defaultValue={activity?.goalId ?? fromGoal?.goal.id ?? ''}>
            <option value="">No goal</option>
            {goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
            {activity?.goalId && !goals.some((g) => g.id === activity.goalId) && <option value={activity.goalId}>A goal that ended</option>}
          </select>
        </label>
      )}
      <label>
        Note (optional)
        <textarea name="note" rows={2} defaultValue={activity?.note} />
      </label>
    </>
  )
}
