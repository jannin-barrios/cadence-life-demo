import { useState } from 'react'
import type { Activity } from '../../domain/activity'
import { tally, weeklyTrend } from '../../domain/consistency'
import { addDays, addMonths, formatDate, formatMinutes, monthRange, weekOf, type IsoDate } from '../../domain/dates'
import { MonthNav } from '../MonthNav'

const WEEKS_OF_TREND = 8
const SPANS = ['Week', 'Month'] as const

/** The plan beside what happened, for a week or a month. Skipping, resting and moving are neutral everywhere. */
export function RoutineProgress({ activities, leftOut, today, loadedFrom }: { activities: Activity[]; leftOut: Activity[]; today: IsoDate; loadedFrom: IsoDate }) {
  const [span, setSpan] = useState<(typeof SPANS)[number]>('Week')
  const [day, setDay] = useState(today)
  const week = weekOf(day)
  const { from, to } = span === 'Week' ? { from: week[0]!, to: week[6]! } : monthRange(day)
  const step = (by: 1 | -1) => setDay(span === 'Week' ? addDays(day, 7 * by) : addMonths(monthRange(day).from, by))
  const isPresent = from <= today && to >= today
  const previous = span === 'Week' ? addDays(from, -7) : addMonths(from, -1)
  const sum = tally(activities, from, to, today)
  // Sessions that your usual week had, and that a day you chose left out.
  const excused = sum.excused + leftOut.filter((a) => a.plannedDate >= from && a.plannedDate <= to).length
  const ids = [...new Set(activities.flatMap((a) => a.routineId ?? []))]
  const trend = weeklyTrend(ids, activities, today, WEEKS_OF_TREND)
  const parts = [
    { key: 'done', name: 'Done', count: sum.done }, { key: 'in-part', name: 'Done in part', count: sum.partial }, { key: 'to-come', name: 'Still to come', count: sum.toCome },
    { key: 'no-record', name: 'No record', count: sum.noRecord }, { key: 'not-done', name: 'Not done', count: sum.notDone }, { key: 'skipped', name: 'Skipped', count: sum.skipped },
    { key: 'excused', name: 'Excused', count: excused }, { key: 'optional', name: 'Optional, on a day off', count: sum.optional },
  ].filter((part) => part.count > 0)
  const longest = Math.max(sum.plannedMinutes, sum.actualMinutes, 1)

  return (
    <section aria-label="Plan and reality">
      <h2>Plan and reality</h2>
      <div className="panel reality">
        <div className="reality-top">
          <div className="switch" role="group" aria-label="Period">{SPANS.map((name) => <button key={name} aria-pressed={name === span} onClick={() => { setSpan(name); setDay(today) }}>{name}</button>)}</div>
          <MonthNav onPrevious={() => step(-1)} onNext={() => step(1)} isFirst={previous < loadedFrom} isLast={isPresent} />
        </div>
        <p className="hint">{span === 'Week' ? `${formatDate(from, { day: 'numeric', month: 'long' })} to ${formatDate(to, { day: 'numeric', month: 'long' })}` : formatDate(from, { month: 'long', year: 'numeric' })}</p>
        {sum.planned + sum.moved + excused === 0 ? <p>No routines in this period.</p> : (
          <div className="reality-grid">
            <div>
              <p className="figure">{sum.done + sum.partial}<span> of {sum.planned} planned {sum.planned === 1 ? 'session' : 'sessions'}</span></p>
              <div className="outcome" aria-hidden="true">{parts.map((part) => <i key={part.key} className={part.key} style={{ flexGrow: part.count }} />)}</div>
              <ul className="outcome-key">{parts.map((part) => <li key={part.key}><i className={part.key} />{part.name}<strong>{part.count}</strong></li>)}{sum.moved > 0 && <li><i className="moved" />Moved to another day<strong>{sum.moved}</strong></li>}</ul>
            </div>
            <dl className="durations">
              <div><dt>Time planned</dt><dd>{formatMinutes(sum.plannedMinutes)}</dd><i style={{ transform: `scaleX(${sum.plannedMinutes / longest})` }} /></div>
              <div className="actual"><dt>Time it took</dt><dd>{formatMinutes(sum.actualMinutes)}</dd><i style={{ transform: `scaleX(${sum.actualMinutes / longest})` }} /></div>
              <p className="hint">Only the sessions you timed.{sum.untimed > 0 && ` ${sum.untimed} done without a duration.`}</p>
            </dl>
            <div>
              <h3>The last {WEEKS_OF_TREND} weeks</h3>
              <ol className="trend">
                {trend.map(({ week: monday, done, expected }) => (
                  <li key={monday} aria-label={`Week of ${formatDate(monday, { day: 'numeric', month: 'long' })}: ${expected === 0 ? 'nothing expected' : `${done} of ${expected} done`}`}>
                    <span><i style={{ transform: `scaleY(${expected === 0 ? 0 : done / expected})` }} /></span><small aria-hidden="true">{formatDate(monday, { day: 'numeric', month: 'numeric' })}</small>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
        <p className="hint">Rest, illness, what you skip on purpose, and sessions excused by the kind of day are left out of the count. This is about following the plan. Your goals have their own progress.</p>
      </div>
    </section>
  )
}
