import type { ChangedSession, SeriesPreview } from '../data/changeRoutine'
import type { Activity } from '../domain/activity'
import { formatDate, formatMinutes, type IsoDate } from '../domain/dates'
import './days.css'
import { describeBlock, inSentence } from './words'

const dayOf = (date: IsoDate) => formatDate(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const timeOf = (a: Activity) => (a.byWeek && a.plannedStart === null ? 'any day of its week' : a.plannedStart === null ? 'no time' : `${a.plannedStart}${a.plannedLatest ? ' suggested' : ''}`)
const NAMES = [['title', 'name'], ['plannedMinutes', 'length'], ['category', 'area'], ['note', 'note'], ['commitment', 'how firm it is'], ['goalId', 'weekly goal'], ['exercise', 'kind of exercise']] as const

/** "Fri 8 Jan 2027, 17:00 becomes Sat 9 Jan 2027, 12:00" */
function describe({ before, after }: ChangedSession): string {
  if (!before) return `${dayOf(after!.plannedDate)}, ${timeOf(after!)}, is added`
  if (!after) return `${dayOf(before.plannedDate)}, ${timeOf(before)}, goes away`
  const isMoved = before.plannedDate !== after.plannedDate || timeOf(before) !== timeOf(after)
  const others = NAMES.filter(([field]) => before[field] !== after[field]).map(([field, name]) =>
    field === 'plannedMinutes' && after.plannedMinutes !== null ? `now ${formatMinutes(after.plannedMinutes)}` : `new ${name}`)
  const day = `${dayOf(before.plannedDate)}, ${timeOf(before)}`
  return [isMoved ? `${day} becomes ${before.plannedDate === after.plannedDate ? timeOf(after) : `${dayOf(after.plannedDate)}, ${timeOf(after)}`}` : day, ...others].join(', ')
}
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const FEW = 3

/** Every session that a change of a series would change, before anything is saved. */
export function SeriesChanges({ preview: { sessions, staying, inTheWay, until } }: { preview: SeriesPreview }) {
  const kept = [...(staying.done > 0 ? [`${count(staying.done, 'day')} you already recorded`] : []), ...(staying.own > 0 ? [`${count(staying.own, 'day')} you changed by hand`] : [])]
  const row = (s: ChangedSession) => <li key={(s.before ?? s.after!).id}>{describe(s)}</li>
  return (
    <>
      <section className="changes" aria-label="Sessions that change">
        <h3>{count(sessions.length, 'session')} until {formatDate(until, { day: 'numeric', month: 'long', year: 'numeric' })}</h3>
        <ul className="facts-list">{sessions.slice(0, FEW).map(row)}</ul>
        {sessions.length > FEW && <details className="fold"><summary>See the other {sessions.length - FEW}</summary><ul className="facts-list">{sessions.slice(FEW).map(row)}</ul></details>}
        <p className="hint">Later ones change in the same way.</p>
      </section>
      {inTheWay.length > 0 && (
        <section className="changes" aria-label="At the same time">
          <h3>{inTheWay.length === 1 ? 'One runs into something' : `${inTheWay.length} run into something`}</h3>
          <ul className="facts-list">{inTheWay.map(({ activity, block }) => <li key={activity.id}>{dayOf(activity.plannedDate)}, {activity.plannedStart}: {inSentence(describeBlock(block))}</li>)}</ul>
          <p className="hint">You can still save it. Nothing else is moved, and you decide those days one by one.</p>
        </section>
      )}
      <p className="hint">{kept.length > 0 ? `Stays as it is: ${kept.join(' and ')}. ` : ''}The past does not change, and you can undo this right after.</p>
    </>
  )
}
