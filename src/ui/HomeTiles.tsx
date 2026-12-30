import { useEffect, useRef } from 'react'
import { isSuggested, sortForTimeline, type Activity } from '../domain/activity'
import { addDays, datesBetween, formatDate, formatMinutes, weekOf, type IsoDate } from '../domain/dates'
import { exerciseOf, NOT_TRAINING } from '../domain/exercise'
import type { Goal } from '../domain/goal'
import { areaByDay } from '../domain/home'
import { overlaps } from '../domain/period'
import type { Routine } from '../domain/routine'
import type { Due } from '../domain/scheduled'
import { Icon } from './Icon'
import { planned } from './ScheduledPayments'
import type { Plan } from './usePlan'
import { weekOfGoal, type WeekOfGoal } from './weekOfGoal'
import { describe, stateOfActivity, timeOf } from './words'

/** The cards that Home shows on every size of screen. */
export const DAYS_AHEAD = 7

/** Blocks that stand for an amount. The ones that were just added land one after another. */
function Blocks({ count, of = count }: { count: number; of?: number }) {
  const before = useRef(count)
  useEffect(() => {
    before.current = count
  }, [count])
  return Array.from({ length: Math.max(count, of) }, (_, i) => (
    <i key={i} className={i >= count ? undefined : i >= before.current ? 'on lands' : 'on'} style={{ animationDelay: `${Math.max(0, i - before.current) * 50}ms` }} />
  ))
}

type ShownGoal = WeekOfGoal & { goal: Goal }
const MINUTES_IN_A_BLOCK = 10
const NEXT_SESSIONS = 3

/** What this week asks for, which may be less than usual, or nothing. */
export const goalsOfTheWeek = (plan: Plan, today: IsoDate): ShownGoal[] => {
  const week = weekOf(today)
  return plan.goals.filter((goal) => overlaps(goal, week[0]!, week[6]!)).map((goal) => ({ goal, ...weekOfGoal(goal, plan, week) })).filter(({ target }) => target > 0)
}

export function Movement({ activities: all, routines, goals, today, onOpen }: { activities: Activity[]; routines: Routine[]; goals: ShownGoal[]; today: IsoDate; onOpen: () => void }) {
  const week = weekOf(today)
  // Recovery and getting around are good, but they are not sessions.
  const activities = all.filter((a) => a.category === 'movement' && !((exerciseOf(a, routines) ?? '') in NOT_TRAINING))
  const days = areaByDay(activities, 'movement', week)
  const total = (read: (day: (typeof days)[number]) => number) => days.reduce((sum, day) => sum + read(day), 0)
  const inWeek = activities.filter((a) => week.includes(a.plannedDate))
  const done = inWeek.filter((a) => a.status === 'completed').length
  const open = total((day) => day.open)
  const minutes = total((day) => day.minutes)
  const ofMovement = goals.filter(({ goal }) => goal.category === 'movement')
  const ahead = sortForTimeline(inWeek.filter((a) => a.status === 'open' && a.plannedDate >= today))
    .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate)).slice(0, NEXT_SESSIONS)

  return (
    <section className="tile movement">
      <h2>Movement this week<button className="link" onClick={onOpen}>Open Calendar</button></h2>
      <p className="figure">{done}<span> of {done + open} {done + open === 1 ? 'session' : 'sessions'}{minutes > 0 && `, ${formatMinutes(minutes)} logged`}</span></p>
      <ol className="columns">
        {days.map((day) => (
          <li key={day.date} aria-current={day.date === today ? 'date' : undefined} aria-label={`${formatDate(day.date, { weekday: 'long' })}: ${formatMinutes(day.minutes)} logged, ${day.untimed} done without a duration, ${day.open} planned`}>
            <span className="stack-of-blocks">
              <Blocks count={Math.round(day.minutes / MINUTES_IN_A_BLOCK)} />
              {Array.from({ length: day.untimed }, (_, i) => <i key={`untimed-${i}`} className="untimed" />)}
              {Array.from({ length: day.open }, (_, i) => <i key={`open-${i}`} className="ahead" />)}
            </span>
            <span aria-hidden="true">{formatDate(day.date, { weekday: 'short' })}</span>
          </li>
        ))}
      </ol>
      <p className="hint">{minutes > 0 ? 'A solid block is 10 minutes. ' : ''}An outline is a planned session.</p>
      {(ofMovement.length > 0 || ahead.length > 0) && (
        <ul className="lines">
          {ofMovement.map(({ goal, text, done, target }) => (
            <li key={goal.id}>
              <strong>{goal.title}</strong><span>{text}</span>
              <span className="meter"><i style={{ transform: `scaleX(${Math.min(1, done / target)})` }} /></span>
            </li>
          ))}
          {ahead.map((a) => <li key={a.id}><strong>{a.title}</strong><span>{a.plannedDate === today ? 'Today' : formatDate(a.plannedDate, { weekday: 'short' })}</span></li>)}
        </ul>
      )}
    </section>
  )
}

const SHOWN_PER_DAY = 3

/** The next seven days side by side, payments included. */
export function WeekAhead({ activities, dues, today, onOpenDay, onOpen }: { activities: Activity[]; dues: Due[]; today: IsoDate; onOpenDay: (day: IsoDate) => void; onOpen: () => void }) {
  const days = datesBetween(today, addDays(today, DAYS_AHEAD - 1)).map((date) => ({
    date,
    payments: dues.filter((due) => due.date === date),
    items: sortForTimeline(activities.filter((a) => a.plannedDate === date && a.status !== 'rescheduled')),
  }))
  const isEmpty = days.every((day) => day.items.length + day.payments.length === 0)
  return (
    <section className="tile week-ahead" aria-label="The next 7 days">
      <h2>The next {DAYS_AHEAD} days<button className="link" onClick={onOpen}>Open Calendar</button></h2>
      {isEmpty && <p className="hint">Nothing planned for the next {DAYS_AHEAD} days.</p>}
      {!isEmpty && (
        <ol>
          {days.map(({ date, payments, items }) => (
            <li key={date}>
              <button aria-label={`Open ${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}`} aria-current={date === today ? 'date' : undefined} onClick={() => onOpenDay(date)}>
                {date === today ? 'Today' : formatDate(date, { weekday: 'short' })}<strong>{formatDate(date, { day: 'numeric' })}</strong>
              </button>
              {payments.map((due) => <p key={due.payment.id} className="mini money"><strong><Icon name="money" />{due.payment.name}</strong><span>{planned(due.payment)}</span></p>)}
              {items.slice(0, SHOWN_PER_DAY).map((a) => <p key={a.id} className={`mini ${a.category} ${stateOfActivity(a)}`}><strong><Icon name={a.status === 'completed' ? 'check' : a.category} />{a.title}</strong><span>{a.status === 'open' ? `${timeOf(a)}${isSuggested(a) ? ', suggested' : ''}` : describe(a)}</span></p>)}
              {items.length > SHOWN_PER_DAY && <p className="hint">{items.length - SHOWN_PER_DAY} more</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
