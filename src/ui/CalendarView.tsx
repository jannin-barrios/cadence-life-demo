import { useState, type ReactNode } from 'react'
import type { Repository } from '../data/Repository'
import { addDays, addMonths, formatDate, monthGrid, weekOf, type IsoDate } from '../domain/dates'
import { changeWholeRoutine, type Undo } from '../data/changeRoutine'
import { kindOfDay } from '../domain/days'
import { inputOf, seriesList } from '../domain/routine'
import { ActivityDialog, type DialogRequest } from './ActivityDialog'
import { ActivitySheet } from './ActivitySheet'
import type { SaveActivities } from './ActivityCard'
import './calendar.css'
import { MonthGrid } from './MonthGrid'
import { MonthNav } from './MonthNav'
import { Problem } from './Problem'
import { TimesToDecide } from './TimesToDecide'
import { offerUndo } from './undo'
import { DayDates, WeekTasks } from './WeekTop'
import { checkWith } from './useCheck'
import { useDates } from './useDates'
import { everything, usePlan, withActivities } from './usePlan'
import { useRetime } from './useRetime'
import { useNow } from './useToday'
import { WeekGrid } from './WeekGrid'
import { describeUnplaced } from './words'

type Props = {
  repository: Repository
  top: ReactNode
  switcher: ReactNode
  shown: 'Week' | 'Month'
  today: IsoDate
  day: IsoDate
  onSelectDay: (day: IsoDate) => void
  onOpenDay: (day: IsoDate) => void
  onOpenGoal: (goalId: string) => void
  onOpenBook: (bookId: string) => void
}

/** The week and the month. Both read the same plan as the day does, so a change in one shows in all of them. */
export function CalendarView({ repository, top, switcher, shown, today, day, onSelectDay, onOpenDay, onOpenGoal, onOpenBook }: Props) {
  const [inspected, setInspected] = useState<string | null>(null) // its id, so the sheet follows the saved version
  const [dialog, setDialog] = useState<DialogRequest | null>(null)
  const now = useNow()
  const isWeek = shown === 'Week'
  const dates = isWeek ? weekOf(day) : monthGrid(day)
  const { data: plan, error, reload, change } = usePlan(repository, dates[0]!, dates.at(-1)!)

  const retime = useRetime({ repository, plan, today, change, onRepeat: (activity, start) => setDialog({ kind: 'edit', activity, repeat: { start } }) })

  // A moved activity shows on its new day only.
  const activities = (plan?.activities ?? []).filter((a) => a.status !== 'rescheduled')
  const dated = useDates({ repository, plan, today, change, onOpenGoal, onOpenBook })
  const { flags } = dated
  const open = plan ? everything(plan).find((a) => a.id === inspected) : undefined
  const save: SaveActivities = (changed, shownFirst) => change(() => repository.save({ activities: changed }), shownFirst, shownFirst ? undefined : withActivities(changed))
  const check = checkWith(repository, change)
  const step = (direction: 1 | -1) => onSelectDay(isWeek ? addDays(day, 7 * direction) : addMonths(day, direction))
  const isPresent = isWeek ? dates.includes(today) : day.slice(0, 7) === today.slice(0, 7)
  const short = (date: IsoDate) => formatDate(date, { day: 'numeric', month: 'short' })

  return (
    <div className="app calendar">
      <header>
        {top}
        <div className="heading">
          <h1>{formatDate(day, { month: 'long' })}</h1>
          <p className="date">{isWeek ? `${short(dates[0]!)} to ${short(dates[6]!)}` : formatDate(day, { year: 'numeric' })}</p>
          <MonthNav
            onPrevious={() => step(-1)}
            onNext={() => step(1)}
            todayLabel={isWeek ? 'This week' : 'This month'}
            onToday={isPresent ? undefined : () => onSelectDay(today)}
          />
        </div>
        {switcher}
      </header>
      <main className="wide">
        <Problem message={error} onReload={() => void reload()} />
        {isWeek && plan === null && !error && <p className="hint loading">Loading your week…</p>}
        {isWeek && plan && <TimesToDecide {...{ plan, today }} suggestionsOf={dates} onSave={save} onChoose={(activity) => setDialog({ kind: 'move', activity, sameDay: true })} onMoveAway={(activity) => setDialog({ kind: 'move', activity })}
          onEveryWeek={(times) => change(async () => {
            const all = seriesList(plan.routines, today)
            const undone: Undo[] = []
            for (const { activity, start } of times) {
              const series = all.find((s) => s.parts.some((r) => r.id === activity.routineId))!
              undone.push(await changeWholeRoutine(repository, series, { ...inputOf(series.current), start, latest: null }, today))
            }
            offerUndo('These times are now fixed every week.', async () => { for (const undo of undone) await undo() })
          })} />}
        {isWeek && plan && (
          <div className="week-top">
            <DayDates today={today} dates={dates} {...{ flags, activities }} onCheck={check} onInspect={(a) => setInspected(a.id)} />
            <WeekTasks tasks={plan.tasks} {...{ day, today }} onCheck={check} onInspect={(a) => setInspected(a.id)} />
          </div>
        )}
        {isWeek && plan && <WeekGrid week={dates} flags={flags} {...{ today, day, now, onOpenDay }} activities={retime.withMove(activities)} onRetime={retime.drop} blockAt={retime.blockAt} days={plan.days} conflicts={plan.conflicts} onInspect={(a) => setInspected(a.id)} />}
        {!isWeek && (
          <MonthGrid grid={dates} nameOf={(date) => plan ? (plan.days.marks[date]?.label ?? kindOfDay(plan.days, date)) : undefined} isLoading={plan === null} {...{ today, day, activities, onOpenDay }} onSelect={onSelectDay} onInspect={(a) => setInspected(a.id)} flags={flags} />
        )}
      </main>
      {isWeek && retime.note}
      <button className="primary quick-add" onClick={() => setDialog({ kind: 'add', day, canLog: day <= today })}>Add activity</button>

      {open && !dialog && (
        <ActivitySheet plan={plan}
          activity={open}
          {...{ repository, today, onOpenGoal }}
          sameDay={activities.filter((a) => a.plannedDate === open.plannedDate)}
          conflict={plan?.conflicts.get(open.id)}
          noTime={describeUnplaced(plan?.unplaced.get(open.id))}
          onSave={save}
          onEdit={() => setDialog({ kind: 'edit', activity: open })}
          onMove={() => setDialog({ kind: 'move', activity: open })}
          onLog={() => setDialog({ kind: 'log', activity: open })}
          onClose={() => setInspected(null)}
        />
      )}
      {dated.sheets}
      {dialog && (
        <ActivityDialog
          request={dialog}
          tools={{ repository, today, change }}
          goals={plan?.goals ?? []}
          onClose={() => { setDialog(null); setInspected(null) }}
          onSave={save}
          onDelete={(activity) => change(() => repository.save({ remove: { activities: [activity] } }))}
        />
      )}
    </div>
  )
}
