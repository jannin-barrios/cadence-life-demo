import { useState, type ReactNode } from 'react'
import type { Category } from '../../domain/activity'
import { createAnnualGoal, editAnnualGoal, readMilestones, type AnnualGoal, type AnnualGoalInput, type Measure } from '../../domain/annualGoal'
import { consistencyOf } from '../../domain/consistency'
import { formatDate, type IsoDate } from '../../domain/dates'
import { seriesList, stateOf, type Routine } from '../../domain/routine'
import { CategoryField } from '../CategoryField'
import { Dialog, readForm } from '../Dialog'
import { Icon } from '../Icon'
import { describeRecent, onTrackText, recentFrom } from '../routines/describe'
import { RoutineArt } from '../routines/RoutineArt'
import { describeProgress, type Data } from './standing'

const SQUARES = 24

/** A goal drawn with Nini's squares: each one is a share of the year's target, or one milestone, and it lights up when you get there. */
export function GoalCover({ goal, data, children }: { goal: AnnualGoal; data: Data; children?: ReactNode }) {
  const progress = describeProgress(goal, data)
  const count = goal.measure === 'milestones' ? goal.milestones.length : SQUARES
  const filled = progress ? Math.floor(progress.share * count + 1e-9) : 0
  return (
    <div className={`cover ${goal.category}${progress ? '' : ' unmeasured'}`}>
      <div className="title-row"><h3>{goal.title}</h3>{children}</div>
      {progress && <span className="squares" aria-hidden="true">{Array.from({ length: count }, (_, i) => <i key={i} className={i < filled ? 'on' : undefined} />)}</span>}
      {!progress && <Icon name={goal.category} />}
      <p><strong>{goal.achievedOn ? 'Achieved' : progress?.text ?? 'Not measured'}</strong><span>{goal.achievedOn ? formatDate(goal.achievedOn, { day: 'numeric', month: 'short', year: 'numeric' }) : goal.year}</span></p>
    </div>
  )
}

/** The routines that help a goal now, paused ones too. */
export const helpingOf = (goal: AnnualGoal, routines: Routine[], today: IsoDate) =>
  seriesList(routines, today).filter((s) => ['active', 'paused'].includes(stateOf(s, today)) && s.current.annualGoalIds.includes(goal.id))

export function Branches({ goal, routines, activities, today }: Data & { goal: AnnualGoal; today: IsoDate }) {
  const helping = helpingOf(goal, routines, today)
  if (helping.length === 0) return <p className="hint">{goal.measure === 'milestones' ? 'It needs no routine. Its milestones are yours to confirm.' : 'No routine is linked to it yet.'}</p>
  return (
    <ul className="branches" aria-label="Routines that help">
      {helping.map((s) => {
        const recent = consistencyOf(s.parts.map((r) => r.id), activities, recentFrom(today), today)
        return (
          <li key={s.id}>
            <RoutineArt title={s.current.title} category={s.current.category} />
            <p><strong>{s.current.title}</strong><span className="hint">{onTrackText(recent) && <strong className="on-track">{onTrackText(recent)}</strong>}{describeRecent(recent)}</span></p>
          </li>
        )
      })}
    </ul>
  )
}

type DialogProps = {
  goal: AnnualGoal | 'new'
  position: number // the place of a new one
  today: IsoDate
  onClose: () => void
  onSave: (goal: AnnualGoal) => Promise<string | null>
  onDelete: (goal: AnnualGoal) => Promise<string | null>
}

export function AnnualGoalDialog({ goal, position, today, onClose, onSave, onDelete }: DialogProps) {
  const existing = goal === 'new' ? null : goal
  const [measure, setMeasure] = useState<Measure>(existing?.measure ?? 'sessions')
  const target = existing?.target ?? null
  const kept = existing?.milestones ?? []
  const isNewList = measure === 'milestones' && kept.length === 0
  return (
    <Dialog
      title={existing ? 'Edit annual goal' : 'New annual goal'}
      onClose={onClose}
      danger={existing ? { label: 'Delete', confirm: 'Delete for good?', run: () => onDelete(existing) } : undefined}
      onSubmit={async (form) => {
        const { text, numberOrNull } = readForm(form)
        const typed = numberOrNull('target')
        const input: AnnualGoalInput = {
          title: text('title'), category: text('category') as Category, note: text('note'), year: Number(text('year')), measure,
          countsWater: form.has('countsWater'),
          milestones: isNewList ? readMilestones(text('milestones'), []) : kept, achievedOn: existing?.achievedOn ?? null,
          target: typed === null || measure === 'none' || measure === 'milestones' ? null : measure === 'minutes' ? Math.round(typed * 60) : typed,
        }
        return onSave(existing ? editAnnualGoal(existing, input) : createAnnualGoal(input, position))
      }}
    >
      <label>What<input name="title" defaultValue={existing?.title} maxLength={200} required autoFocus={!existing} autoComplete="off" /></label>
      <CategoryField initial={existing?.category} />
      <label>
        How it is measured
        <select value={measure} onChange={(e) => setMeasure(e.target.value as Measure)}>
          <option value="sessions">Completed sessions</option>
          <option value="minutes">Logged hours</option>
          <option value="milestones">Milestones</option>
          <option value="none">Not measured</option>
        </select>
      </label>
      <div className="row">
        {(measure === 'sessions' || measure === 'minutes') && (
          <label key={measure}>
            {measure === 'minutes' ? 'Hours this year' : 'Sessions this year'}
            <input name="target" type="number" inputMode="decimal" min={measure === 'minutes' ? 0.5 : 1} step={measure === 'minutes' ? 0.5 : 1} required
              defaultValue={target === null || measure !== existing?.measure ? '' : measure === 'minutes' ? target / 60 : target} />
          </label>
        )}
        <label>Year<input name="year" type="number" inputMode="numeric" min={2000} max={2200} defaultValue={existing?.year ?? Number(today.slice(0, 4))} required /></label>
      </div>
      {isNewList && <label>Milestones, one on each line<textarea name="milestones" rows={4} required /></label>}
      {kept.length > 0 && measure !== 'milestones' && <p role="status">Measured this way it has no milestones. Once you save, its {kept.length} and their history are gone.</p>}
      <p className="hint">{measure === 'none' ? 'Cadence shows which routines help, without a number.' : measure === 'milestones' ? isNewList ? 'Afterwards, open each one to say how it is checked: by you, or from your own records.' : 'Its milestones change from the page of the goal, one by one, so each keeps its history.' : 'It counts what you complete in the routines linked to it. Link them from each routine.'}</p>
      <label className="tick"><input type="checkbox" name="countsWater" defaultChecked={existing?.countsWater} />Show the days I reach my water target</label>
      <label>Why it matters (optional)<textarea name="note" rows={2} defaultValue={existing?.note} /></label>
    </Dialog>
  )
}
