import { useState } from 'react'
import { loadDays } from '../data/loadDays'
import type { Repository } from '../data/Repository'
import { isWorthAsking, markDays, previewDays, settle, withMarks, type Choices, type MarkChange, type Preview } from '../domain/dayChange'
import { addDays, datesBetween, formatDate, type IsoDate } from '../domain/dates'
import { LONGEST_LABEL, type DayMark, type DayPart, type Days } from '../domain/days'
import { DAY_KINDS } from '../domain/routine'
import { Changes } from './Changes'
import { Dialog, readForm } from './Dialog'
import { PartsFields } from './PartsFields'
import { UsualWeekDialog } from './UsualWeekDialog'
import { useNow } from './useToday'

type Props = {
  repository: Repository
  day: IsoDate
  today: IsoDate
  days: Days
  onClose: () => void
  /** Runs the change and draws the screen again. */
  change: (action: () => Promise<void>) => Promise<string | null>
}

/** The kind of one day or of several. It first shows what would change, and saves only when you confirm. */
export function ModeDialog({ repository, day, today, days, onClose, change }: Props) {
  const [editsWeek, setEditsWeek] = useState(false)
  const [step, setStep] = useState<{ preview: Preview; marks: MarkChange } | null>(null)
  const [choices, setChoices] = useState<Choices>({})
  const [excusePast, setExcusePast] = useState(false)
  const [parts, setParts] = useState<DayPart[]>(days.marks[day]?.parts ?? [])
  const [label, setLabel] = useState(days.marks[day]?.label ?? '')
  const [hasParts] = useState(parts.length > 0 || label !== '') // it opens by itself only at the beginning
  const now = useNow()
  const usual = days.usualOn(day)
  const initial = (days.marks[day]?.mode ?? (usual ? 'usual' : 'none')) as DayMark['mode'] | 'usual'

  if (editsWeek) return <UsualWeekDialog {...{ repository, today, change, onClose }} />

  const save = (preview: Preview, marks: MarkChange) => change(async () => {
    await repository.save({ activities: settle(preview, choices, excusePast), marks })
  })

  return (
    <Dialog
      title={step ? 'What changes' : 'What kind of day is it?'}
      submitLabel={step ? 'Confirm' : 'Continue'}
      busyLabel={step ? undefined : 'Checking…'}
      onBack={step ? () => setStep(null) : undefined}
      onClose={onClose}
      onSubmit={async (form) => {
        if (step) return save(step.preview, step.marks)
        const { text } = readForm(form)
        const [from, to] = [text('from'), text('to')]
        const mode = text('mode')
        const load = await loadDays(repository, addDays(from < today ? from : today, -1), addDays(to < today ? today : to, 9))
        const marks = markDays(load.days, from, to, mode === 'usual' ? (parts.length > 0 || label.trim() !== '' ? usual! : null) : (mode as DayMark['mode']), today, { label, parts })
        if (Object.keys({ ...marks.set, ...marks.clear }).length === 0) return null
        const preview = previewDays(load.days, withMarks(load.days, marks), datesBetween(from, to), { ...load, today, now })
        setChoices({})
        setExcusePast(preview.isSick) // being sick is a good reason. You still see it, and you can say no
        if (!isWorthAsking(preview)) return save(preview, marks)
        setStep({ preview, marks })
        return 'stay'
      }}
    >
      {step && <Changes preview={step.preview} {...{ choices, excusePast }} onChoices={setChoices} onExcusePast={setExcusePast} />}
      <div className="stack" hidden={step !== null}>
        <p>Work keeps its hours free, school follows the classes in your calendar, and vacation makes routines optional. On a sick day exercise waits too. You see what changes before it is saved.</p>
        <fieldset className="chips">
          <legend>Kind of day</legend>
          {DAY_KINDS.map((mode) => <label key={mode}><input type="radio" name="mode" value={mode} defaultChecked={mode === initial} />{mode}</label>)}
          <label><input type="radio" name="mode" value="none" defaultChecked={initial === 'none'} />No mode</label>
          {usual && <label><input type="radio" name="mode" value="usual" defaultChecked={initial === 'usual'} />As usual: {usual}</label>}
        </fieldset>
        <div className="row">
          <label>First day<input name="from" type="date" defaultValue={day} required /></label>
          <label>Last day<input name="to" type="date" defaultValue={day} required /></label>
        </div>
        <details className="fold" open={hasParts}>
          <summary>A trip, or a day in parts</summary>
          <div className="fold-fields">
            <p className="hint">For a day that is not all of one kind, such as work in the morning and a journey after it. It is saved on every day chosen above. While a time is not confirmed, Cadence suggests nothing on that day. It never removes what you planned.</p>
            <label>Name (optional)<input value={label} maxLength={LONGEST_LABEL} onChange={(e) => setLabel(e.target.value)} autoComplete="off" /></label>
            <PartsFields parts={parts} onChange={setParts} />
          </div>
        </details>
        {days.marks[day]?.countsAs && <p className="hint">{formatDate(day, { weekday: 'long' })} was changed after it was over, so its numbers still follow the kind of day it had.</p>}
        <button type="button" className="link" onClick={() => setEditsWeek(true)}>Your usual week and hours</button>
      </div>
    </Dialog>
  )
}
