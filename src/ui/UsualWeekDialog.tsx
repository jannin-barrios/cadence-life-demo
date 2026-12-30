import { useEffect, useState } from 'react'
import { loadDays } from '../data/loadDays'
import type { Repository } from '../data/Repository'
import { isWorthAsking, previewDays, settle, withSettings, type Choices, type Preview } from '../domain/dayChange'
import { addDays, datesBetween, formatDate, weekOf, type IsoDate } from '../domain/dates'
import { cleanDaySettings, usualWeekOn, withUsualWeek, type DaySettings, type Place } from '../domain/days'
import { MODES, type Mode } from '../domain/routine'
import { Changes } from './Changes'
import './days.css'
import { Dialog, readForm } from './Dialog'
import { messageOf } from './usePlan'
import { useNow } from './useToday'

const DAYS_CHECKED = 28
const NO_DAYS: (Mode | null)[] = Array(7).fill(null)

type Props = { repository: Repository; today: IsoDate; onClose: () => void; change: (action: () => Promise<void>) => Promise<string | null> }

/** The kind that each weekday normally has, and the hours around it. The past keeps the week it had. */
export function UsualWeekDialog({ repository, today, onClose, change }: Props) {
  const [settings, setSettings] = useState<DaySettings | null>(null)
  const [problem, setProblem] = useState('')
  const [step, setStep] = useState<{ preview: Preview; settings: DaySettings } | null>(null)
  const [choices, setChoices] = useState<Choices>({})
  const [places, setPlaces] = useState<Place[]>([])
  const now = useNow()
  useEffect(() => { repository.daySettings().then((loaded) => { setSettings(loaded); setPlaces(loaded.places) }, (cause) => setProblem(messageOf(cause))) }, [repository])

  const save = (preview: Preview, changed: DaySettings) => change(async () => {
    await repository.save({ activities: settle(preview, choices, false), daySettings: changed })
  })
  const inForce = settings && ([...settings.weeks].sort((a, b) => a.from.localeCompare(b.from)).at(-1) ?? null) // also one that starts later
  const days = inForce?.days ?? NO_DAYS

  return (
    <Dialog
      title={step ? 'What changes' : 'Your usual week'}
      submitLabel={step ? 'Confirm' : 'Continue'}
      busyLabel={step ? undefined : 'Checking…'}
      onBack={step ? () => setStep(null) : undefined}
      onClose={onClose}
      onSubmit={async (form) => {
        if (step) return save(step.preview, step.settings)
        if (!settings) return problem || 'Your week is still loading.'
        const { text, textOrNull, numberOrNull } = readForm(form)
        const from = text('from')
        const chosen = days.map((_, i) => (textOrNull(`day-${i}`) as Mode | null))
        const hours: DaySettings = cleanDaySettings({
          ...settings, workStart: text('workStart'), workEnd: text('workEnd'), workCommute: numberOrNull('workCommute') ?? 0,
          schoolCommute: numberOrNull('schoolCommute') ?? 0, classBreak: numberOrNull('classBreak') ?? 0, mealStart: textOrNull('mealStart'), mealEnd: textOrNull('mealEnd'),
          places: places.map(({ id }) => ({ id, name: text(`place-${id}`).trim(), minutes: numberOrNull(`minutes-${id}`) ?? 0 })),
        })
        const isSame = (usualWeekOn(settings, from)?.days ?? NO_DAYS).join() === chosen.join() && !settings.weeks.some((week) => week.from > from)
        const changed = isSame ? hours : withUsualWeek(hours, chosen, from)
        const last = addDays(from, DAYS_CHECKED - 1)
        const load = await loadDays(repository, addDays(today, -1), addDays(last, 9))
        const preview = previewDays(load.days, withSettings(load.days, changed), datesBetween(from, last), { ...load, today, now })
        setChoices({})
        if (!isWorthAsking(preview)) return save(preview, changed)
        setStep({ preview, settings: changed })
        return 'stay'
      }}
    >
      {problem && <p role="alert" className="error">{problem}</p>}
      {step && <p>In the four weeks from {formatDate(step.settings.weeks.at(-1)?.from ?? today, { day: 'numeric', month: 'long' })}. Days you chose yourself, and everything before, stay as they are.</p>}
      {step && <Changes preview={step.preview} choices={choices} onChoices={setChoices} excusePast={false} onExcusePast={() => {}} />}
      {settings && (
        <div className="stack" hidden={step !== null}>
          <p>Each day starts with its usual kind. A work day with classes in your calendar becomes a school day by itself. You can always change one day, or several, from Home or Calendar.</p>
          <div className="usual-week">
            {weekOf(today).map((date, i) => {
              const name = formatDate(date, { weekday: 'long' })
              return (
                <label key={name}>
                  {name}
                  <select name={`day-${i}`} defaultValue={days[i] ?? ''}><option value="">Not set</option>{MODES.map((mode) => <option key={mode} value={mode}>{mode[0]!.toUpperCase() + mode.slice(1)}</option>)}</select>
                </label>
              )
            })}
          </div>
          <label>Starts on<input name="from" type="date" min={today} defaultValue={inForce && inForce.from > today ? inForce.from : today} required /></label>
          <h3>Work</h3>
          <div className="row">
            <label>Work starts<input name="workStart" type="time" defaultValue={settings.workStart} required /></label>
            <label>Work ends<input name="workEnd" type="time" defaultValue={settings.workEnd} required /></label>
          </div>
          <label>Minutes to get to work, each way<input name="workCommute" type="number" inputMode="numeric" min={0} max={240} defaultValue={settings.workCommute || ''} placeholder="None" /></label>
          <h3>School</h3>
          <p className="hint">School has no fixed hours here. Cadence reads the classes in your calendar on each date, with the gaps between them. A school day without classes stays unknown.</p>
          <div className="row">
            <label>Minutes to get to school<input name="schoolCommute" type="number" inputMode="numeric" min={0} max={240} defaultValue={settings.schoolCommute || ''} placeholder="None" /></label>
            <label>Break around a class<input name="classBreak" type="number" inputMode="numeric" min={0} max={240} defaultValue={settings.classBreak || ''} placeholder="None" /></label>
          </div>
          <h3>Other places</h3>
          <p className="hint">Somewhere your routines take you. Choose the place in the routine, and Cadence keeps the way there and back free.</p>
          {places.map((place, i) => (
            <div key={place.id} className="place" role="group" aria-label={`Place ${i + 1}`}>
              <label>Place<input name={`place-${place.id}`} defaultValue={place.name} maxLength={60} required autoComplete="off" /></label>
              <label>Minutes, each way<input name={`minutes-${place.id}`} type="number" inputMode="numeric" min={0} max={240} defaultValue={place.minutes || ''} required /></label>
              <button type="button" className="light" aria-label={`Remove ${place.name || `place ${i + 1}`}`} onClick={() => setPlaces(places.filter((p) => p.id !== place.id))}>Remove</button>
            </div>
          ))}
          {places.length < 20 && <button type="button" className="link" onClick={() => setPlaces([...places, { id: crypto.randomUUID(), name: '', minutes: 0 }])}>Add a place</button>}
          <h3>Meal</h3>
          <div className="row">
            <label>Keep free from<input name="mealStart" type="time" defaultValue={settings.mealStart ?? ''} /></label>
            <label>until<input name="mealEnd" type="time" defaultValue={settings.mealEnd ?? ''} /></label>
          </div>
          <p className="hint">Cadence offers no free moments then. Leave both empty to use that time too.</p>
        </div>
      )}
    </Dialog>
  )
}
