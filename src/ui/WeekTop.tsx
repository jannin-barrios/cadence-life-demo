import { useState, type ReactNode } from 'react'
import { hasFacts, complete, isForWeek, reopen, type Activity } from '../domain/activity'
import { formatDate, nowInstant, weekOf, type IsoDate } from '../domain/dates'
import { OWN_TARGET, type Flag } from './Deadlines'
import { Icon } from './Icon'
import { TickBox } from './TickBox'
import type { Check } from './useCheck'
import './weekTop.css'
import { describe, stateOfActivity } from './words'

const dayOf = (date: IsoDate) => formatDate(date, { weekday: 'short', day: 'numeric' })

/** Done with one tap. It is written down on the day you tap it. */
const Tick = ({ activity, onCheck }: { activity: Activity; onCheck: Check }) => <TickBox name={activity.title} onTick={() => onCheck(complete(activity, nowInstant()))} />

/** What is already answered leaves the list. It stays one tap away, where a mistake can be taken back. */
export function ShowCompleted({ count, children }: { count: number; children: ReactNode }) {
  return count === 0 ? null : <details className="fold"><summary>Show completed ({count})</summary><ul>{children}</ul></details>
}
/** One of them. Without `onUndo`, it is corrected where it opens. */
export function SettledRow({ title, about, isDone, onOpen, onUndo, erases = false }: { title: string; about: string; isDone: boolean; /** Undo would also erase what you wrote about it, so it takes a second tap. */ erases?: boolean; onOpen: () => void; onUndo?: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  const [asked, setAsked] = useState(false)
  return (
    <li aria-label={title} className={isDone ? 'completed' : 'skipped'}>
      <button className="row-title" aria-label={`Open ${title}`} onClick={onOpen}><Icon name={isDone ? 'check' : 'dash'} /><span><strong>{title}</strong><small>{about}</small></span></button>
      {onUndo && <button className="light undo" aria-label={asked ? `Erase what you wrote about ${title}?` : `Undo ${title}`} disabled={busy} onClick={() => { if (erases && !asked) return setAsked(true); setBusy(true); void onUndo().finally(() => setBusy(false)) }}>{asked ? 'Erase what you wrote?' : 'Undo'}</button>}
    </li>
  )
}

const FEW = 3
/** The first ones that still matter, and the rest one tap away, so the hours stay near. */
export function Few<Item>({ items, isOver = () => false, row }: { items: Item[]; isOver?: (item: Item) => boolean; row: (item: Item, before?: Item) => React.ReactNode }) {
  const [showsAll, setShowsAll] = useState(false)
  const isLong = items.length > FEW + 1
  const ahead = items.filter((item) => !isOver(item)).slice(0, FEW)
  const first = ahead.length > 0 ? ahead : items.slice(0, FEW)
  const shown = isLong && !showsAll ? first : items
  return (
    <>
      <ul>{shown.map((item, i) => row(item, shown[i - 1]))}</ul>
      {isLong && <button className="link" onClick={() => setShowsAll(!showsAll)}>{showsAll ? 'Show fewer' : `Show ${items.length - first.length} more`}</button>}
    </>
  )
}

type DatesProps = { dates: IsoDate[]; today: IsoDate; flags: Flag[]; activities: Activity[]; onCheck: Check; onInspect: (activity: Activity) => void }
/** What belongs to a day and takes no hours of it: milestones and reminders. */
export function DayDates({ dates, today, flags, activities, onCheck, onInspect }: DatesProps) {
  const isWeek = dates.length > 1
  const all = dates.flatMap((date) => [
    ...flags.filter((f) => f.date === date).map((flag) => ({ key: flag.id, date, flag })),
    ...activities.filter((a) => a.plannedDate === date && a.plannedStart === null && a.status !== 'rescheduled').map((activity) => ({ key: activity.id, date, activity })),
  ])
  if (all.length === 0) return null
  const isSettled = (item: (typeof all)[number]) => ('activity' in item ? item.activity.status !== 'open' : item.flag.state === 'reached' || item.flag.state === 'notDone')
  const [items, settled] = [all.filter((item) => !isSettled(item)), all.filter(isSettled)]
  const isOver = (item: (typeof items)[number]) => dates.includes(today) && item.date < today
  return (
    <section className="day-dates" aria-label="Dates and reminders">
      <h2>{isWeek ? 'Dates' : 'All day'}</h2>
      {items.length === 0 ? <p className="hint">Nothing left to confirm.</p> : <Few items={items} isOver={isOver} row={(item, before) => {
        const day = isWeek && <time>{before?.date !== item.date && dayOf(item.date)}</time>
        if ('activity' in item) {
          const { activity: a } = item
          return <li key={item.key} className={stateOfActivity(a)}><button className="row-title" aria-label={`${a.title}, ${dayOf(a.plannedDate)}, no time, ${describe(a).toLowerCase()}`} onClick={() => onInspect(a)}>{day}<Icon name={a.category} /><strong>{a.title}</strong></button><Tick activity={a} onCheck={onCheck} /></li>
        }
        const { flag: f } = item
        return <li key={item.key} className={`deadline ${f.state}`}><button className="row-title" aria-label={`${f.name}, ${f.about.toLowerCase()}`} onClick={f.onOpen}>{day}<Icon name={f.icon} /><span><strong>{f.title}</strong>{f.about !== OWN_TARGET && <small>{f.about}</small>}</span></button>{f.onDone && <TickBox name={f.title} onTick={f.onDone} />}</li>
      }} />}
      <ShowCompleted count={settled.length}>{settled.map((item) => ('activity' in item
        ? <SettledRow key={item.key} title={item.activity.title} about={`${dayOf(item.date)}, ${describe(item.activity).toLowerCase()}`} isDone={item.activity.status === 'completed'} erases={hasFacts(item.activity)} onOpen={() => onInspect(item.activity)} onUndo={item.activity.origin === 'planned' ? () => onCheck(reopen(item.activity)) : undefined} />
        : <SettledRow key={item.key} title={item.flag.title} about={`${dayOf(item.date)}, ${item.flag.about.toLowerCase()}`} isDone={item.flag.state === 'reached'} onOpen={item.flag.onOpen} onUndo={item.flag.onUndo} />))}</ShowCompleted>
    </section>
  )
}

type TasksProps = { /** For a screen that already says "This week". */ title?: string; tasks: Activity[]; day: IsoDate; today: IsoDate; onCheck: Check; onInspect: (activity: Activity) => void }
/** What this week asks for on any day of it. What you did or set aside folds away. */
export function WeekTasks({ title = 'This week', tasks, day, today, onCheck, onInspect }: TasksProps) {
  const week = weekOf(day)
  const ofWeek = tasks.filter((a) => week.includes(a.plannedDate)).sort((a, b) => Number(a.optional) - Number(b.optional) || a.title.localeCompare(b.title))
  if (ofWeek.length === 0) return null
  const open = ofWeek.filter((a) => a.status === 'open')
  const settled = ofWeek.filter((a) => a.status !== 'open')
  const done = settled.filter((a) => a.status === 'completed').length
  const row = (a: Activity) => {
    const about = [isForWeek(a) ? '' : `${dayOf(a.plannedDate)}, ${a.plannedStart}`, a.note.split('\n')[0]!, a.optional ? 'optional' : ''].filter(Boolean).join(', ')
    return <li key={a.id} aria-label={a.title} className={stateOfActivity(a)}><Tick activity={a} onCheck={onCheck} /><button className="row-title" aria-label={`Open ${a.title}`} onClick={() => onInspect(a)}><span><strong>{a.title}</strong>{about && <small>{about}</small>}</span></button></li>
  }
  return (
    <section className="week-tasks" aria-label="Tasks of the week">
      <h2>{week.includes(today) ? title : `Week of ${formatDate(week[0]!, { day: 'numeric', month: 'long' })}`}<small>{done}/{ofWeek.length}</small></h2>
      {open.length > 0 ? <Few items={open} row={(a) => row(a)} /> : <p className="hint">{done === ofWeek.length ? 'All done.' : 'Nothing left to do.'}</p>}
      <ShowCompleted count={settled.length}>{settled.map((a) => <SettledRow key={a.id} title={a.title} about={describe(a)} isDone={a.status === 'completed'} erases={hasFacts(a)} onOpen={() => onInspect(a)} onUndo={() => onCheck(reopen(a))} />)}</ShowCompleted>
    </section>
  )
}
