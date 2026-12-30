import { useState, type ReactNode } from 'react'
import { changeWholeRoutine, deleteRoutine } from '../../data/changeRoutine'
import type { Repository } from '../../data/Repository'
import { isForWeek, sortForTimeline, waitingForYou } from '../../domain/activity'
import { sessionsOf } from '../../domain/annualGoal'
import { currentOf } from '../../domain/course'
import { weekOf, type IsoDate } from '../../domain/dates'
import { excusedByMode } from '../../domain/days'
import { overlaps } from '../../domain/period'
import { routinesWeek } from '../../domain/weekPlan'
import { approve, archive, canBeSuggested, createRoutine, editRoutine, isPersonalPlan, pause, reactivate, seriesList, stateOf, timingOf, type Routine, type RoutineState, type Series } from '../../domain/routine'
import { ActivityCard, type SaveActivities } from '../ActivityCard'
import { ActivityDialog, type DialogRequest } from '../ActivityDialog'
import { ActivitySheet } from '../ActivitySheet'
import { WeeklyGoals } from '../goals/WeeklyGoals'
import { Problem } from '../Problem'
import './routines.css'
import { offerUndo } from '../undo'
import { everything, usePlan, yearAround } from '../usePlan'
import { checkWith } from '../useCheck'
import { WeekTasks } from '../WeekTop'
import { Decide } from './Decide'
import { describeSchedule, shortDate } from './describe'
import { Proposals } from './Proposals'
import { RoutineArt } from './RoutineArt'
import { RoutineCard } from './RoutineCard'
import { RoutineDialog } from './RoutineDialog'
import { RoutineProgress } from './RoutineProgress'
import { describeUnplaced } from '../words'
import { WeekOfRoutines } from './WeekOfRoutines'
import { WeekScore } from './WeekScore'

type Props = { repository: Repository; top: ReactNode; today: IsoDate }

/** Routines are how the goals of the year happen: what is due today, and how the week goes. The goals themselves live in Goals. */
export function RoutinesView({ repository, top, today }: Props) {
  const [editing, setEditing] = useState<Series | Routine | 'new' | null>(null) // a Routine alone is a proposal
  const [isSettingUp, setSettingUp] = useState(false)
  const [dialog, setDialog] = useState<DialogRequest | null>(null)
  const [inspected, setInspected] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const range = yearAround(today)
  const { data: plan, error, reload, change } = usePlan(repository, ...range)

  const goals = (plan?.annualGoals ?? []).filter((g) => g.year >= Number(today.slice(0, 4)))
  const all = seriesList(plan?.routines ?? [], today)
  const inState = (...states: RoutineState[]) => all.filter((s) => states.includes(stateOf(s, today)))
    .sort((a, b) => Number(stateOf(a, today) === 'paused') - Number(stateOf(b, today) === 'paused') || a.current.weekdays[0]! - b.current.weekdays[0]! || (a.current.start ?? '99').localeCompare(b.current.start ?? '99'))
  const shown = inState('active', 'paused')
  const stopped = inState('archived')
  const proposals = inState('proposed').map((s) => s.current)
  const activities = plan ? everything(plan) : []
  const ofToday = sortForTimeline(activities.filter((a) => a.routineId !== null && !isForWeek(a) && a.plannedDate === today && a.status !== 'rescheduled'))
  const waiting = waitingForYou(activities, today)
  const personal = new Set((plan?.routines ?? []).filter(isPersonalPlan).map((r) => r.id)) // kept free, but never measured
  const habits = activities.filter((a) => !personal.has(a.routineId ?? ''))
  const open = activities.find((a) => a.id === inspected)
  const week = weekOf(today)
  const asked = plan && routinesWeek(all, activities, plan.goals.filter((g) => overlaps(g, today, week[6]!)), plan.routines, week, today)

  const save: SaveActivities = (changed, shownFirst) => change(() => repository.save({ activities: changed }), shownFirst)
  const saveAll = (routines: Routine[]) => change(() => repository.save({ routines }))
  const tools = { repository, today, change }

  return (
    <div className="app routines-screen">
      <header>
        {top}
        <div className="heading">
          <h1>Routines</h1>
          <p>What you repeat, and how much you want each week.</p>
        </div>
      </header>
      <main className="wide">
        <Problem message={error} onReload={() => void reload()} />
        {plan === null && !error && <p className="hint loading">Loading your routines…</p>}
        {plan && (
          <>
            {shown.length === 0 && proposals.length === 0 && (
              <section>
                <div className="panel empty">
                  <RoutineArt title="" category="personal" />
                  <h2>No routines yet</h2>
                  <p>Add what you want to repeat. It appears on its days in Home and Calendar, and you write it down once.</p>
                </div>
              </section>
            )}
            {shown.length > 0 && (
              <div className="now-and-week">
                <div className="routines-now">
                  <section aria-label="Routines of today">
                    <h2>Today<small>{ofToday.filter((a) => a.status === 'completed').length}/{ofToday.length}</small></h2>
                    {ofToday.length === 0 ? <div className="panel"><p className="hint">No routines today. Rest is part of the plan.</p></div> : (
                      <ol className="cards">
                        {ofToday.map((activity) => (
                          <ActivityCard
                            key={activity.id} activity={activity} conflict={plan.conflicts.get(activity.id)} noTime={describeUnplaced(plan.unplaced.get(activity.id))} onSave={save}
                            onEdit={() => setDialog({ kind: 'edit', activity })} onMove={() => setDialog({ kind: 'move', activity })} onLog={() => setDialog({ kind: 'log', activity })}
                          />
                        ))}
                      </ol>
                    )}
                  </section>
                  {waiting.length > 0 && <Decide waiting={waiting} onSave={save} onLog={(activity) => setDialog({ kind: 'log', activity })} onMove={(activity) => setDialog({ kind: 'move', activity })} />}
                </div>
                <section aria-label="This week">
                  <h2>This week</h2>
                  <WeekScore series={[...shown, ...stopped].filter((s) => !isPersonalPlan(s.current) && !s.current.byWeek)} activities={activities} today={today} onInspect={(a) => setInspected(a.id)} />
                  {plan.tasks.length > 0 && <div className="week-top"><WeekTasks title="On any day of it" tasks={plan.tasks} day={today} today={today} onCheck={checkWith(repository, change)} onInspect={(a) => setInspected(a.id)} /></div>}
                </section>
              </div>
            )}
            <WeeklyGoals {...{ repository, plan, today, change }} rest={asked && asked.rows.length + asked.resting.length > 0 && <WeekOfRoutines week={asked} onOpen={(r) => (r.series ? setEditing(r.series) : setInspected(r.sessions[0]!.id))} />} />
            {proposals.length > 0 && (
              <Proposals
                proposals={proposals}
                existing={shown.map((s) => s.current)}
                weeklyGoals={plan.goals}
                onApprove={(routines) => saveAll(routines.map((r) => approve(r, today)))}
                onChange={setEditing}
                onDismiss={(routine) => change(() => repository.save({ remove: { routines: [routine] } }))}
              />
            )}
            {shown.length > 0 && (
              <section>
                <h2>Your routines<small>{shown.length}</small></h2>
                <WithoutTime series={shown} onSetUp={(series) => { setSettingUp(true); setEditing(series) }} />
                <ul className="routines">
                  {shown.map((series) => (
                    <RoutineCard
                      key={series.id}
                      {...{ series, today, activities }}
                      days={plan.days}
                      course={plan.roadmaps.filter((r) => r.routines.some((x) => x.id === series.current.id)).map(currentOf)[0] ?? null}
                      goals={plan.annualGoals}
                      onSave={save}
                      onEdit={() => setEditing(series)}
                      onMove={(activity) => setDialog({ kind: 'move', activity })}
                      onPause={() => saveAll(pause(series, today))}
                      onResume={() => saveAll(reactivate(series, today))}
                    />
                  ))}
                </ul>
              </section>
            )}
            {all.length > proposals.length && <RoutineProgress leftOut={excusedByMode(plan.routines, plan.days, activities, range[0], today).filter((a) => !personal.has(a.routineId!))} activities={habits} today={today} loadedFrom={range[0]} />}
            {stopped.length > 0 && (
              <details className="panel stopped">
                <summary>Archived routines ({stopped.length})</summary>
                <ul>
                  {stopped.map((series) => (
                    <li key={series.id} aria-label={series.current.title}>
                      <RoutineArt title={series.current.title} category={series.current.category} />
                      <p><strong>{series.current.title}</strong><span className="hint">{describeSchedule(series.current)}. {series.current.archivedOn ? `Archived on ${shortDate(series.current.archivedOn)}` : `Ended on ${shortDate(series.current.endsOn!)}`}</span></p>
                      <div className="actions">
                        <button className="light" onClick={() => void saveAll(reactivate(series, today))}>Start again</button>
                        <button className="light" onClick={() => {
                          if (deleting !== series.id) return setDeleting(series.id)
                          setDeleting(null)
                          void change(() => deleteRoutine(repository, series.parts))
                        }}>{deleting === series.id ? 'Delete? Your records stay in the calendar' : 'Delete'}</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </main>
      <button className="primary quick-add" onClick={() => setEditing('new')}>Add routine</button>

      {editing && (
        <RoutineDialog
          routine={editing === 'new' ? null : 'parts' in editing ? editing.current : editing}
          {...{ today, goals, isSettingUp }}
          weeklyGoals={plan?.goals ?? []}
          places={plan?.days.settings.places ?? []}
          onClose={() => { setEditing(null); setSettingUp(false) }}
          sessionsFor={(goal) => (editing !== 'new' && 'parts' in editing ? sessionsOf(goal, editing.parts, activities).length : 0)}
          onSave={(input, forget) => {
            if (editing === 'new') return change(() => repository.save({ routines: [createRoutine(input)] }))
            if ('parts' in editing) return change(async () => offerUndo(`${input.title.trim()}: the routine changed.`, await changeWholeRoutine(repository, editing, input, today, undefined, forget)))
            return saveAll([approve(editRoutine(editing, input), today)])
          }}
          onArchive={() => ('parts' in (editing as object) ? saveAll(archive(editing as Series, today)) : Promise.resolve(null))}
        />
      )}
      {open && !dialog && (
        <ActivitySheet plan={plan}
          activity={open} {...{ repository, today }} sameDay={activities.filter((a) => a.plannedDate === open.plannedDate)} conflict={plan?.conflicts.get(open.id)} noTime={describeUnplaced(plan?.unplaced.get(open.id))} onSave={save} onClose={() => setInspected(null)}
          onEdit={() => setDialog({ kind: 'edit', activity: open })} onMove={() => setDialog({ kind: 'move', activity: open })} onLog={() => setDialog({ kind: 'log', activity: open })}
        />
      )}
      {dialog && (
        <ActivityDialog request={dialog} tools={tools} goals={plan?.goals ?? []} onClose={() => { setDialog(null); setInspected(null) }} onSave={save} onDelete={(activity) => change(() => repository.save({ remove: { activities: [activity] } }))} />
      )}
    </div>
  )
}

/** Not a problem to solve: some routines are simply good for you. */
/** Cadence never guesses how long something takes or when you like it, so these stay at any time until you say it. */
function WithoutTime({ series, onSetUp }: { series: Series[]; onSetUp: (series: Series) => void }) {
  const waiting = series.filter(({ current: r }) => ['flexible', 'any'].includes(timingOf(r)) && !canBeSuggested(r) && !(r.start === null && r.minutes === null)) // with neither, it is a reminder
  if (waiting.length === 0) return null
  return (
    <details className="panel without-time">
      <summary>{waiting.length === 1 ? '1 routine has' : `${waiting.length} routines have`} no time to suggest</summary>
      <p className="hint">Say how long each one takes and when you like it, and Cadence finds a free moment. Any time is fine too.</p>
      <ul>
        {waiting.map((s) => {
          const { title, minutes, latest } = s.current
          return <li key={s.id}><p><strong>{title}</strong><span className="hint">Missing: {[minutes === null && 'duration', latest === null && 'time window'].filter(Boolean).join(' and ')}</span></p><button className="light" aria-label={`Set up ${title}`} onClick={() => onSetUp(s)}>Set up</button></li>
        })}
      </ul>
    </details>
  )
}
