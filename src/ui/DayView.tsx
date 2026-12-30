import { useRef, useState, type ReactNode } from 'react'
import type { Repository } from '../data/Repository'
import { complete, logExtra, logMinutes, partOfDay, PARTS_OF_DAY, sortForTimeline, summariseDay, upNext, type Activity } from '../domain/activity'
import { formatDate, formatMinutes, nowInstant, weekOf, type IsoDate } from '../domain/dates'
import { ActivityCard, type SaveActivities } from './ActivityCard'
import { kindOfDay } from '../domain/days'
import { DayNotice } from './DayNotice'
import { ActivitySheet } from './ActivitySheet'
import { hasWorkout } from './movement/words'
import { ActivityDialog, type DialogRequest } from './ActivityDialog'
import { takesLinks } from '../domain/goal'
import { GoalList } from './goals/GoalList'
import { ReadingHint } from './reading/ReadingHint'
import { sendSquare } from './motion'
import { ModeDialog } from './ModeDialog'
import { Problem } from './Problem'
import { TimesToDecide } from './TimesToDecide'
import { DayDates, WeekTasks } from './WeekTop'
import { checkWith } from './useCheck'
import { useDates } from './useDates'
import { everything, usePlan, withActivities } from './usePlan'
import { useRetime } from './useRetime'
import { useNow } from './useToday'
import { WeekGrid } from './WeekGrid'
import { WeekStrip } from './WeekStrip'
import { describeUnplaced } from './words'
import './calendar.css'
import { FlagRow } from './Deadlines'

const SHAPES = ['List', 'Hours'] as const
let lastShape: (typeof SHAPES)[number] = 'List' // it stays as you left it while Cadence is open

type Props = { repository: Repository; top: ReactNode; switcher: ReactNode; today: IsoDate; day: IsoDate; onSelectDay: (day: IsoDate) => void; onOpenGoal: (goalId: string) => void; onOpenBook: (bookId: string) => void }

export function DayView({ repository, top, switcher, today, day, onSelectDay, onOpenGoal, onOpenBook }: Props) {
  const [dialog, setDialog] = useState<DialogRequest | 'mode' | null>(null)
  const [openedId, setOpenedId] = useState<string | null>(null) // its id, so the sheet follows the saved version
  const [shape, setShape] = useState(lastShape)
  const now = useNow()
  const week = weekOf(day)
  const { data: plan, error, reload, change } = usePlan(repository, week[0]!, week[6]!)

  const retime = useRetime({ repository, plan, today, change, onRepeat: (activity, start) => setDialog({ kind: 'edit', activity, repeat: { start } }) })
  const movedFrom = useRef<DOMRect | null>(null)

  const save: SaveActivities = (changed, shown) => change(() => repository.save({ activities: changed }), shown, shown ? undefined : withActivities(changed))
  const check = checkWith(repository, change)
  const saveDialog: SaveActivities = async (changed) => {
    const problem = await save(changed)
    if (problem === null && dialog !== 'mode' && dialog?.kind === 'move' && changed[1]) sendSquare(movedFrom.current, changed[1].plannedDate)
    return problem
  }
  const ofDay = (plan?.activities ?? []).filter((a) => a.plannedDate === day)
  const dated = useDates({ repository, plan, today, change, onOpenGoal, onOpenBook })
  const { flags } = dated
  const due = flags.filter((f) => f.date === day)
  const stillOpen = day === today ? flags.filter((f) => f.state === 'passed') : [] // today also says what is waiting for another day
  const opened = plan ? everything(plan).find((a) => a.id === openedId) : undefined
  const next = day === today ? upNext(ofDay, now) : null
  const rest = sortForTimeline(ofDay.filter((a) => a !== next))
  const mode = plan ? kindOfDay(plan.days, day) : undefined
  const isByHour = shape === 'Hours' && plan !== null && ofDay.length > 0

  const card = (activity: Activity, highlight?: 'Now' | 'Up next') => (
    <ActivityCard
      key={activity.id}
      activity={activity}
      highlight={highlight}
      conflict={plan?.conflicts.get(activity.id)}
      noTime={describeUnplaced(plan?.unplaced.get(activity.id))}
      onSave={save}
      onEdit={() => setDialog({ kind: 'edit', activity })}
      onMove={() => {
        movedFrom.current = document.activeElement?.closest('li')?.getBoundingClientRect() ?? null
        setDialog({ kind: 'move', activity })
      }}
      onLog={() => setDialog({ kind: 'log', activity })}
      onWorkout={plan && hasWorkout(activity, plan.routines) ? () => setOpenedId(activity.id) : undefined}
    />
  )

  return (
    <div className="app">
      <header>
        {top}
        <div className="heading">
          <h1>{day === today ? 'Today' : formatDate(day, { weekday: 'long' })}</h1>
          <p className="date">{formatDate(day, { weekday: day === today ? 'long' : undefined, day: 'numeric', month: 'long', year: 'numeric' })}</p>
          {plan && <button className="mode" onClick={() => setDialog('mode')}>{mode ? `${mode} day` : 'Set mode'}</button>}
        </div>
        {switcher}
        <WeekStrip day={day} today={today} activities={plan?.activities ?? []} onSelect={onSelectDay} />
        {ofDay.length > 0 && <Summary activities={ofDay} />}
      </header>

      <main key={day}>
        <Problem message={error} onReload={() => void reload()} />
        {plan === null && !error && <p className="hint loading">Loading your day…</p>}
        {plan !== null && (
          <>
            <DayNotice {...{ today }} day={day} days={plan.days} activities={plan.activities} onChangeDay={() => setDialog('mode')} onAddClass={() => setDialog({ kind: 'add', day: day, canLog: day <= today, isClass: true })} />
            {day >= today && <ReadingHint {...{ repository, day }} days={plan.days} activities={ofDay} />}
            <TimesToDecide {...{ plan, today }} onSave={save} onChoose={(activity) => setDialog({ kind: 'move', activity, sameDay: true })} />
            {due.length + stillOpen.length > 0 && (
              <section aria-label="Milestone dates">
                <ul className="panel agenda">
                  {due.map((f) => <FlagRow key={f.id} flag={f} />)}
                  {stillOpen.map((f) => <FlagRow key={f.id} flag={f} isEarlier />)}
                </ul>
              </section>
            )}
            <div className="week-top">
              {isByHour && <DayDates today={today} dates={[day]} flags={[]} activities={ofDay} onCheck={check} onInspect={(a) => setOpenedId(a.id)} />}
              <WeekTasks tasks={plan.tasks} {...{ day, today }} onCheck={check} onInspect={(a) => setOpenedId(a.id)} />
            </div>
            {ofDay.length > 0 && (
              <div className="switch list-or-hours" role="group" aria-label="Show the day as">
                {SHAPES.map((name) => <button key={name} aria-pressed={name === shape} onClick={() => { lastShape = name; setShape(name) }}>{name}</button>)}
              </div>
            )}
            {ofDay.length + due.length === 0 && (
              <div className="panel empty">
                <h2>Nothing here yet</h2>
                <p>Add something you plan to do{day <= today ? ', or log something that already happened' : ''}.</p>
              </div>
            )}
            {isByHour && (
              <WeekGrid week={[day]} {...{ today, day, now }} activities={retime.withMove(ofDay.filter((a) => a.status !== 'rescheduled'))} days={plan.days} conflicts={plan.conflicts} onOpenDay={onSelectDay} onInspect={(a) => setOpenedId(a.id)} onRetime={retime.drop} blockAt={retime.blockAt} />
            )}
            {!isByHour && next && <ol>{card(next, next.plannedStart! <= now ? 'Now' : 'Up next')}</ol>}
            {!isByHour && PARTS_OF_DAY.map((part) => {
              const items = rest.filter((a) => partOfDay(a) === part)
              return items.length > 0 && (
                <section key={part}>
                  <h2>{part}<small>{items.filter((a) => a.status === 'completed').length}/{items.length}</small></h2>
                  <ol className="cards">{items.map((a) => card(a))}</ol>
                </section>
              )
            })}
            {plan.goals.length > 0 && (
              <section>
                <h2>Weekly goals</h2>
                <GoalList
                  goals={plan.goals}
                  data={plan}
                  week={week}
                  onLog={day > today ? undefined : (goal) => {
                    // It counts kinds of exercise, so the form asks for the kind and nothing is linked.
                    if (!takesLinks(goal)) return setDialog({ kind: 'add', day, canLog: true, category: goal.category, happened: true })
                    // With a usual length, one tap logs a session. Without one, the form asks how long it took.
                    // A session that was already planned for it is the one you did, so it is never written down twice.
                    const planned = sortForTimeline(ofDay).find((a) => a.goalId === goal.id && a.status === 'open')
                    if (planned && goal.sessionMinutes === null) return setDialog({ kind: 'log', activity: planned })
                    if (planned) return void save([logMinutes(complete(planned, nowInstant()), goal.sessionMinutes)])
                    if (goal.sessionMinutes === null) return setDialog({ kind: 'add', day, canLog: true, goal: { goal, happened: true } })
                    void save([logExtra({
                      title: goal.title, category: goal.category, note: '', plannedDate: day,
                      plannedStart: null, plannedMinutes: goal.sessionMinutes, goalId: goal.id,
                    }, nowInstant())])
                  }}
                  onPlan={(goal) => setDialog({ kind: 'add', day, canLog: day <= today, ...(takesLinks(goal) ? { goal: { goal, happened: false } } : { category: goal.category }) })}
                />
              </section>
            )}
          </>
        )}
      </main>

      {isByHour && retime.note}
      {dated.sheets}
      <button className="primary quick-add" onClick={() => setDialog({ kind: 'add', day, canLog: day <= today })}>
        Add activity
      </button>

      {opened && plan && !dialog && (
        <ActivitySheet plan={plan}
          activity={opened}
          {...{ repository, today, onOpenGoal }}
          sameDay={plan.activities.filter((a) => a.plannedDate === opened.plannedDate)}
          conflict={plan.conflicts.get(opened.id)}
          noTime={describeUnplaced(plan.unplaced.get(opened.id))}
          onSave={save}
          onEdit={() => setDialog({ kind: 'edit', activity: opened })}
          onMove={() => setDialog({ kind: 'move', activity: opened })}
          onLog={() => setDialog({ kind: 'log', activity: opened })}
          onClose={() => setOpenedId(null)}
        />
      )}
      {dialog === 'mode' && plan && <ModeDialog {...{ repository, today, change }} day={day} days={plan.days} onClose={() => setDialog(null)} />}
      {dialog !== null && dialog !== 'mode' && (
        <ActivityDialog
          request={dialog}
          tools={{ repository, today, change }}
          goals={plan?.goals ?? []}
          onClose={() => setDialog(null)}
          onSave={saveDialog}
          onDelete={(activity) => change(() => repository.save({ remove: { activities: [activity] } }))}
        />
      )}
    </div>
  )
}

function Summary({ activities }: { activities: Activity[] }) {
  const s = summariseDay(activities)
  return (
    <dl className="metrics">
      <div>
        <dt>Completed</dt>
        <dd>{s.plannedDone} of {s.planned}</dd>
        {s.extras > 0 && <dd className="hint">{s.extras} unplanned</dd>}
      </div>
      <div>
        <dt>Planned time</dt>
        <dd>{formatMinutes(s.plannedMinutes)}</dd>
      </div>
      <div>
        <dt>Logged time</dt>
        <dd>{formatMinutes(s.loggedMinutes)}</dd>
        {s.doneWithoutDuration > 0 && <dd className="hint">{s.doneWithoutDuration} not timed</dd>}
      </div>
      <div className="progress" aria-hidden="true">
        {Array.from({ length: s.planned }, (_, i) => <i key={i} className={i < s.plannedDone ? 'on' : undefined} />)}
      </div>
    </dl>
  )
}
