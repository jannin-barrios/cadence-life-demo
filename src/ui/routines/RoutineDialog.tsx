import { useState } from 'react'
import type { Category } from '../../domain/activity'
import type { AnnualGoal } from '../../domain/annualGoal'
import type { IsoDate } from '../../domain/dates'
import type { Place } from '../../domain/days'
import type { Movement } from '../../domain/exercise'
import { takesLinks, type Goal } from '../../domain/goal'
import { LONGEST_INTERVAL, MODES, timingOf, type Mode, type Priority, type Routine, type RoutineInput, type Timing } from '../../domain/routine'
import { TRACKING, type Tracking } from '../../domain/tracking'
import { isRun, TEMPLATES, type TemplateKey } from '../../domain/workout/workout'
import { CategoryField } from '../CategoryField'
import { Dialog, readForm } from '../Dialog'
import { COMMITMENT_NAMES } from '../words'
import { TURNS, weekdayName } from './describe'

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7]
const PRIORITY_NAMES: Record<Priority, string> = { high: 'Important', normal: 'Normal', low: 'If there is time' }
const TIMINGS: Record<Timing, { name: string; hint: string }> = {
  flexible: { name: 'Flexible', hint: 'Cadence suggests a free moment that begins inside this window, around your classes, work, meals and plans. It is confirmed only when you accept it.' },
  fixed: { name: 'Fixed time', hint: 'Always at this time. Cadence never moves it, and tells you when something else takes it.' },
  any: { name: 'Any time', hint: 'A reminder of its day, above the hours. It takes no time from your plan.' },
  week: { name: 'Once a week', hint: 'On the day you like. It waits in the list of the week, and takes no hours unless you give it some.' },
}
/** Only shortcuts to fill in the two fields. */
const WINDOWS = { Morning: ['07:00', '11:00'], Afternoon: ['13:30', '17:00'], Evening: ['18:00', '20:30'], 'All day': ['07:00', '20:30'] } as const
const REMINDERS = [10, 20, 30, 60, 120]

type Props = {
  routine: Routine | null // null adds a new one
  /** Opened to give it a time, so it starts on Flexible. */
  isSettingUp?: boolean
  today: IsoDate
  goals: AnnualGoal[]
  places: Place[]
  weeklyGoals: Goal[]
  onClose: () => void
  /** How many sessions of this routine a goal counts. */
  sessionsFor: (goal: AnnualGoal) => number
  /** `forget` are goals it stops helping that also lose the sessions already done. */
  onSave: (input: RoutineInput, forget: string[]) => Promise<string | null>
  onArchive: () => Promise<string | null>
}

/** The few things every routine needs come first. The rest waits under one fold, with values that work. */
export function RoutineDialog({ routine, isSettingUp = false, today, goals, places, weeklyGoals: allWeekly, sessionsFor, onClose, onSave, onArchive }: Props) {
  const [repeats, setRepeats] = useState(routine?.monthWeek != null ? `month-${routine.monthWeek}` : routine?.everyDays != null ? 'days' : String(routine?.everyWeeks ?? 1))
  const [weekdays, setWeekdays] = useState(routine?.everyDays != null ? [] : routine?.weekdays ?? [])
  const [modes, setModes] = useState<readonly Mode[]>(routine?.modes ?? MODES)
  const [helps, setHelps] = useState(routine?.annualGoalIds ?? [])
  const separated = goals.filter((g) => routine?.annualGoalIds.includes(g.id) && !helps.includes(g.id)).map((goal) => ({ goal, sessions: sessionsFor(goal) })).filter(({ sessions }) => sessions > 0)
  const [timing, setTiming] = useState<Timing>(routine && !isSettingUp ? timingOf(routine) : 'flexible')
  const [start, setStart] = useState(routine?.start ?? '')
  const [latest, setLatest] = useState(routine?.latest ?? '')
  const [category, setCategory] = useState<Category>(routine?.category ?? 'personal')
  const [template, setTemplate] = useState<TemplateKey | ''>(routine?.workout?.template ?? '')
  const byDays = repeats === 'days'
  const weeklyGoals = allWeekly.filter(takesLinks)
  const monthWeek = repeats.startsWith('month-') ? Number(repeats.slice(6)) : null
  const isWeekly = timing === 'week'
  const isProposal = routine?.proposed ?? false
  return (
    <Dialog
      title={isProposal ? 'Change and approve' : routine ? 'Edit routine' : 'New routine'}
      submitLabel={isProposal ? 'Approve' : 'Save'}
      onClose={onClose}
      danger={routine && !isProposal ? { label: 'Archive', confirm: 'Archive from today?', run: onArchive } : undefined}
      onSubmit={async (form) => {
        const { text, textOrNull, numberOrNull, all } = readForm(form)
        const modes = all('mode') as Mode[]
        return onSave({
          title: text('title'), category: text('category') as Category, exercise: textOrNull('exercise') as Movement | null, note: text('note'),
          byWeek: isWeekly, steps: isWeekly ? text('steps').split('\n') : [],
          weekdays: byDays || isWeekly ? WEEKDAYS : weekdays, monthWeek: isWeekly ? null : monthWeek, everyWeeks: byDays || monthWeek !== null ? 1 : Number(repeats), everyDays: byDays && !isWeekly ? numberOrNull('everyDays') ?? 0 : null,
          start: textOrNull('start'), latest: textOrNull('latest'), minutes: numberOrNull('minutes'),
          startsOn: text('startsOn'), endsOn: textOrNull('endsOn'), modes, commitment: text('commitment') as RoutineInput['commitment'],
          // An empty field means as usual.
          variants: Object.fromEntries(modes.map((mode) => [mode, { title: text(`title-${mode}`), start: textOrNull(`start-${mode}`) ?? undefined, minutes: numberOrNull(`minutes-${mode}`) ?? undefined }])),
          // A goal from an earlier year is not in the form, so its link is kept as it was.
          annualGoalIds: [...(routine?.annualGoalIds.filter((id) => !goals.some((g) => g.id === id)) ?? []), ...helps.filter((id) => goals.some((g) => g.id === id))],
          placeId: textOrNull('place'), goalId: textOrNull('goal'), priority: text('priority') as Priority, remindMinutes: numberOrNull('remind'), tracking: text('tracking') as Tracking,
          workout: template === '' ? null : { template, pacesFrom: isRun(template) ? textOrNull('pacesFrom') : null },
        }, separated.map(({ goal }) => goal.id).filter((id) => !all('keep').includes(id)))
      }}
    >
      {routine && !isProposal && <p className="hint">Changes apply from today. Past days, and days you already recorded or edited, stay as they are.</p>}
      <label>What<input name="title" defaultValue={routine?.title} maxLength={200} required autoFocus={!routine} autoComplete="off" /></label>
      <CategoryField initial={routine?.category} exercise={{ initial: routine?.exercise ?? null }} onChange={setCategory} />
      {category === 'movement' && (
        <>
          <label>
            Workout
            <select value={template} onChange={(e) => setTemplate(e.target.value as TemplateKey | '')}>
              <option value="">None: you or your teacher decide</option>
              {(Object.keys(TEMPLATES) as TemplateKey[]).map((key) => <option key={key} value={key}>{TEMPLATES[key].name}</option>)}
            </select>
          </label>
          {template !== '' && <p className="hint">{TEMPLATES[template].about} Cadence then shows what to do in each session.</p>}
          {template !== '' && isRun(template) && <label>Target paces from (optional)<input name="pacesFrom" type="date" defaultValue={routine?.workout?.pacesFrom ?? ''} /><span className="hint">Before that day, and without a day, it goes by effort only.</span></label>}
        </>
      )}
      <label>
        Repeats
        <select value={repeats} onChange={(e) => setRepeats(e.target.value)}>
          <option value="1">Every week</option>
          {[2, 3, 4, 6, 8].map((weeks) => <option key={weeks} value={weeks}>Every {weeks} weeks, from the week of its first day</option>)}
          {routine && ![1, 2, 3, 4, 6, 8].includes(routine.everyWeeks) && <option value={routine.everyWeeks}>Every {routine.everyWeeks} weeks</option>}
          {(!isWeekly || byDays) && <option value="days">{isWeekly ? 'Every week, on any day' : 'Every few days'}</option>}
          {!isWeekly && TURNS.map((turn, i) => <option key={turn} value={`month-${i + 1}`}>Every month: the {turn.toLowerCase()} one, such as the {turn.toLowerCase()} Friday</option>)}
        </select>
      </label>
      {isWeekly ? null : byDays ? (
        <label>Days from one to the next<input name="everyDays" type="number" inputMode="numeric" min={2} max={LONGEST_INTERVAL} defaultValue={routine?.everyDays ?? 3} required /></label>
      ) : (
        <fieldset className="chips days">
          <legend>Days <button type="button" className="link" onClick={() => setWeekdays(weekdays.length === 7 ? [] : WEEKDAYS)}>{weekdays.length === 7 ? 'None' : 'Every day'}</button></legend>
          {WEEKDAYS.map((day) => (
            <label key={day}>
              <input type="checkbox" checked={weekdays.includes(day)} onChange={() => setWeekdays(weekdays.includes(day) ? weekdays.filter((d) => d !== day) : [...weekdays, day])} />
              {weekdayName(day)}
            </label>
          ))}
        </fieldset>
      )}
      <fieldset className="chips plain">
        <legend>When</legend>
        {(Object.keys(TIMINGS) as Timing[]).map((key) => <label key={key}><input type="radio" name="timing" value={key} checked={key === timing} onChange={() => setTiming(key)} />{TIMINGS[key].name}</label>)}
      </fieldset>
      <p className="hint">{TIMINGS[timing].hint}</p>
      {isWeekly && <label>What to do each week (optional)<textarea name="steps" rows={4} defaultValue={routine?.steps.join('\n')} /><span className="hint">One line for each week, in this order and then again from the first.</span></label>}
      {timing === 'fixed' && <label>Starts at<input name="start" type="time" value={start} onChange={(e) => setStart(e.target.value)} required /></label>}
      {timing === 'flexible' && (
        <>
          <div className="row">
            <label>Begins between<input name="start" type="time" value={start} onChange={(e) => setStart(e.target.value)} required /></label>
            <label>And<input name="latest" type="time" value={latest} onChange={(e) => setLatest(e.target.value)} required /></label>
          </div>
          <div className="actions" role="group" aria-label="Usual windows">
            {Object.entries(WINDOWS).map(([name, [from, to]]) => <button key={name} type="button" className="light" onClick={() => { setStart(from); setLatest(to) }}>{name}</button>)}
          </div>
        </>
      )}
      <label>{timing === 'flexible' ? 'Minutes it takes' : 'Minutes it takes (optional)'}<input name="minutes" type="number" inputMode="numeric" min={1} max={1440} defaultValue={routine?.minutes ?? ''} required={timing === 'flexible'} /></label>
      {places.length > 0 && (
        <label>
          Where (optional)
          <select name="place" defaultValue={places.some((p) => p.id === routine?.placeId) ? routine!.placeId! : ''}>
            <option value="">At home, or nowhere special</option>
            {places.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.minutes} min each way</option>)}
          </select>
        </label>
      )}
      {goals.length > 0 && (
        <fieldset className="chips plain">
          <legend>Helps with</legend>
          {goals.map((g) => <label key={g.id}><input type="checkbox" name="annualGoal" checked={helps.includes(g.id)} onChange={() => setHelps(helps.includes(g.id) ? helps.filter((id) => id !== g.id) : [...helps, g.id])} />{g.title}</label>)}
        </fieldset>
      )}
      {separated.map(({ goal, sessions }) => <label key={goal.id} className="tick"><input type="checkbox" name="keep" value={goal.id} defaultChecked /><span>"{goal.title}" keeps {sessions === 1 ? 'the session' : `the ${sessions} sessions`} already done</span></label>)}
      <details className="fold">
        <summary>More about it</summary>
        <div className="fold-fields">
          <label>What to write down after it<select name="tracking" defaultValue={routine?.tracking ?? 'simple'}>{(Object.keys(TRACKING) as Tracking[]).filter((key) => key !== 'water' || routine?.tracking === 'water').map((key) => <option key={key} value={key}>{TRACKING[key].name}</option>)}</select></label>
          <label>
            It counts for this weekly goal
            <select name="goal" defaultValue={routine?.goalId ?? ''}>
              <option value="">None</option>
              {weeklyGoals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
              {routine?.goalId && !weeklyGoals.some((g) => g.id === routine.goalId) && <option value={routine.goalId}>A goal that ended</option>}
            </select>
          </label>
          <fieldset className="chips plain">
            <legend>Priority</legend>
            {(Object.keys(PRIORITY_NAMES) as Priority[]).map((key) => <label key={key}><input type="radio" name="priority" value={key} defaultChecked={key === (routine?.priority ?? 'normal')} />{PRIORITY_NAMES[key]}</label>)}
          </fieldset>
          <label>How firm is it<select name="commitment" defaultValue={routine?.commitment ?? 'flexible'}>{(['flexible', 'confirmed', 'paid'] as const).map((c) => <option key={c} value={c}>{COMMITMENT_NAMES[c]}</option>)}</select></label>
          <label>
            Reminder
            <select name="remind" defaultValue={routine?.remindMinutes ?? ''}>
              <option value="">None</option>
              {REMINDERS.map((minutes) => <option key={minutes} value={minutes}>{minutes < 60 ? `${minutes} minutes` : minutes === 60 ? '1 hour' : `${minutes / 60} hours`} before</option>)}
            </select>
          </label>
          <p className="hint">Home shows it when the time is near. Cadence cannot send alerts to your phone yet.</p>
          <fieldset className="chips">
            <legend>On these kinds of day</legend>
            {MODES.map((mode) => <label key={mode}><input type="checkbox" name="mode" value={mode} checked={modes.includes(mode)} onChange={() => setModes(MODES.filter((m) => (m === mode ? !modes.includes(m) : modes.includes(m))))} />{mode}</label>)}
          </fieldset>
          {!isWeekly && MODES.filter((mode) => modes.includes(mode)).map((mode) => {
            const variant = routine?.variants[mode]
            return (
              <details key={mode} className="fold">
                <summary>{variant ? `Different on ${mode} days` : `Another version for ${mode} days`}</summary>
                <div className="fold-fields">
                  <label>Name on {mode} days<input name={`title-${mode}`} defaultValue={variant?.title} maxLength={200} placeholder="As usual" autoComplete="off" /></label>
                  <div className="row">
                    <label>Start on {mode} days<input name={`start-${mode}`} type="time" defaultValue={variant?.start ?? ''} /></label>
                    <label>Minutes on {mode} days<input name={`minutes-${mode}`} type="number" inputMode="numeric" min={1} max={1440} defaultValue={variant?.minutes ?? ''} placeholder="As usual" /></label>
                  </div>
                  <p className="hint">What you leave empty stays as usual.</p>
                </div>
              </details>
            )
          })}
          <div className="row">
            <label>First day<input name="startsOn" type="date" defaultValue={isProposal && routine!.startsOn < today ? today : routine?.startsOn ?? today} required /></label>
            <label>Last day (optional)<input name="endsOn" type="date" defaultValue={routine?.endsOn ?? ''} /></label>
          </div>
          <label>Description (optional)<textarea name="note" rows={2} defaultValue={routine?.note} /></label>
        </div>
      </details>
    </Dialog>
  )
}
