import { useState, type ReactNode } from 'react'
import type { Repository } from '../../data/Repository'
import type { Category } from '../../domain/activity'
import type { AnnualGoal } from '../../domain/annualGoal'
import { formatMinutes, weekOf, type IsoDate } from '../../domain/dates'
import { EXERCISES, type Exercise } from '../../domain/exercise'
import { createGoal, editGoal, MOST_SESSIONS, type Goal, type GoalInput, type SessionRule } from '../../domain/goal'
import { endToday, overlaps } from '../../domain/period'
import { MODES, type Mode } from '../../domain/routine'
import { CategoryField } from '../CategoryField'
import { Dialog, readForm } from '../Dialog'
import type { Plan } from '../usePlan'
import { GoalList } from './GoalList'

type Props = { rest?: ReactNode; repository: Repository; plan: Plan; today: IsoDate; change: (action: () => Promise<void>) => Promise<string | null> }

/** What this week asks from you: the goals you set, and then `rest`, what your routines ask for by themselves. */
export function WeeklyGoals({ rest, repository, plan, today, change }: Props) {
  const [open, setOpen] = useState<Goal | 'new' | null>(null)
  const week = weekOf(today)
  // A goal you ended this week leaves this list, but its sessions stay in your days.
  const active = plan.goals.filter((g) => overlaps(g, today, week[6]!))
  const save = (goal: Goal | 'new', input: GoalInput) => change(() => repository.save({ goals: [goal === 'new' ? createGoal(input) : editGoal(goal, input)] }))
  const end = (goal: Goal) => change(() => {
    const ended = endToday(goal, today)
    return repository.save(ended ? { goals: [ended] } : { remove: { goals: [goal] } })
  })
  return (
    <section aria-label="Goals of the week">
      <h2>How much each week<button className="link" onClick={() => setOpen('new')}>Add weekly goal</button></h2>
      {active.length === 0 && !rest && <div className="panel"><p className="hint">Set how much time or how many sessions you want each week. Then log or plan them from any day.</p></div>}
      {active.length > 0 && <GoalList goals={active} data={plan} week={week} onEdit={setOpen} />}
      {rest}
      {open && <GoalDialog {...{ today, save, end }} annualGoals={plan.annualGoals.filter((g) => g.year >= Number(today.slice(0, 4)))} goal={open} onClose={() => setOpen(null)} />}
    </section>
  )
}

type DialogProps = {
  goal: Goal | 'new'
  annualGoals: AnnualGoal[]
  today: IsoDate
  onClose: () => void
  save: (goal: Goal | 'new', input: GoalInput) => Promise<string | null>
  end: (goal: Goal) => Promise<string | null>
}

function GoalDialog({ goal, annualGoals, today, onClose, save, end }: DialogProps) {
  const existing = goal === 'new' ? null : goal
  const [counts, setCounts] = useState<'time' | 'sessions'>(existing?.sessions ? 'sessions' : 'time')
  const [category, setCategory] = useState<Category>(existing?.category ?? 'personal')
  const [partial, setPartial] = useState(existing?.sessions?.countsPartial ?? false)
  const usual = existing?.weeklyMinutes ?? null
  const [hours, setHours] = useState(usual === null ? '' : String(Math.floor(usual / 60)))
  const [minutes, setMinutes] = useState(usual === null ? '' : String(usual % 60))
  const total = Number(hours) * 60 + Number(minutes)
  return (
    <Dialog
      title={existing ? 'Edit weekly goal' : 'New weekly goal'}
      onClose={onClose}
      danger={existing ? { label: 'End', confirm: 'End from today?', run: () => end(existing) } : undefined}
      onSubmit={async (form) => {
        const { text, textOrNull, numberOrNull, all } = readForm(form)
        return save(goal, {
          title: text('title'),
          category: text('category') as Category,
          weeklyMinutes: counts === 'time' ? total : null,
          sessions: counts === 'time' ? null : { target: numberOrNull('target') ?? 0, exercises: all('exercises') as Exercise[], shortest: numberOrNull('shortest'), countsPartial: partial },
          sessionMinutes: counts === 'time' ? numberOrNull('session') : null,
          startsOn: text('startsOn'),
          endsOn: textOrNull('endsOn'),
          modes: all('mode') as Mode[],
          // A goal of an earlier year is not in the form, so its link stays as it was.
          annualGoalIds: [...(existing?.annualGoalIds.filter((id) => !annualGoals.some((g) => g.id === id)) ?? []), ...all('helps')],
        })
      }}
    >
      <label>What<input name="title" defaultValue={existing?.title} maxLength={200} required autoFocus={!existing} autoComplete="off" /></label>
      <CategoryField initial={existing?.category} onChange={setCategory} />
      <fieldset className="chips plain">
        <legend>What it counts</legend>
        <label><input type="radio" name="counts" checked={counts === 'time'} onChange={() => setCounts('time')} />Time</label>
        <label><input type="radio" name="counts" checked={counts === 'sessions'} onChange={() => setCounts('sessions')} />Completed sessions</label>
      </fieldset>
      {counts === 'sessions' && <SessionFields rule={existing?.sessions ?? null} isMovement={category === 'movement'} partial={partial} onPartial={setPartial} />}
      {counts === 'time' && <>
      <div className="row">
        <label>Hours a week<input type="number" inputMode="numeric" min={0} max={168} value={hours} onChange={(e) => setHours(e.target.value)} /></label>
        <label>and minutes<input type="number" inputMode="numeric" min={0} max={59} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
      </div>
      <label>
        Usual session in minutes (optional)
        <input name="session" type="number" inputMode="numeric" min={1} max={1440} defaultValue={existing?.sessionMinutes ?? ''} />
      </label>
      {total > 0 && <p className="hint">{formatMinutes(total)} each week. With a usual session, you can log one in a single tap.</p>}
      <fieldset className="chips">
        <legend>For these kinds of day</legend>
        {MODES.map((mode) => <label key={mode}><input type="checkbox" name="mode" value={mode} defaultChecked={existing?.modes.includes(mode) ?? true} />{mode}</label>)}
      </fieldset>
      <p className="hint">A week with fewer of those days asks for less.</p>
      </>}
      {annualGoals.length > 0 && (
        <>
          <fieldset className="chips plain">
            <legend>Helps with</legend>
            {annualGoals.map((g) => <label key={g.id}><input type="checkbox" name="helps" value={g.id} defaultChecked={existing?.annualGoalIds.includes(g.id) ?? false} />{g.title}</label>)}
          </fieldset>
          <p className="hint">That goal then shows this week too, and its milestones can count these sessions.</p>
        </>
      )}
      <div className="row">
        <label>First day<input name="startsOn" type="date" defaultValue={existing?.startsOn ?? today} required /></label>
        <label>Last day (optional)<input name="endsOn" type="date" defaultValue={existing?.endsOn ?? ''} /></label>
      </div>
    </Dialog>
  )
}

/** A minimum is only offered, never applied without you seeing it. */
const SHORT = 20

function SessionFields({ rule, isMovement, partial, onPartial }: { rule: SessionRule | null; isMovement: boolean; partial: boolean; onPartial: (partial: boolean) => void }) {
  return (
    <>
      <label>Sessions a week, at least<input name="target" type="number" inputMode="numeric" min={1} max={MOST_SESSIONS} defaultValue={rule?.target ?? ''} required /></label>
      <p className="hint">Every week asks for the same, also on vacation. Only what you complete counts, once each.</p>
      {isMovement && (
        <>
          <fieldset className="chips plain">
            <legend>Kinds of exercise that count</legend>
            {Object.entries(EXERCISES).map(([key, name]) => <label key={key}><input type="checkbox" name="exercises" value={key} defaultChecked={rule?.exercises.includes(key as Exercise) ?? false} />{name}</label>)}
          </fieldset>
          <p className="hint">They count from any routine, and still count for their other goals. Physical recovery and getting around never do. With none chosen, only what you link to this goal counts.</p>
        </>
      )}
      <label>Shortest session that counts, in minutes{!partial && ' (optional)'}<input name="shortest" type="number" inputMode="numeric" min={1} max={1440} defaultValue={rule ? rule.shortest ?? '' : SHORT} required={partial} /></label>
      <label className="tick"><input type="checkbox" checked={partial} onChange={() => onPartial(!partial)} /><span>One done only in part counts too, if it was at least that long</span></label>
    </>
  )
}
