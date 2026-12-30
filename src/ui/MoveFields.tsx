import { useState } from 'react'
import type { Repository } from '../data/Repository'
import { lastDayOf, type Activity } from '../domain/activity'
import { addDays, datesBetween, formatDate, formatMinutes, type IsoDate } from '../domain/dates'
import { blockInTheWay, shapeOf } from '../domain/days'
import { clashes, freeSlots, timesOn } from '../domain/slots'
import { usePlan } from './usePlan'
import { useNow } from './useToday'
import { describeBlock } from './words'

const dayName = (date: IsoDate, today: IsoDate) => (date === today ? 'Today' : date === addDays(today, 1) ? 'Tomorrow' : formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' }))
/** Half of it, to the nearest 5 minutes. */
const shorterThan = (minutes: number) => Math.max(5, Math.round(minutes / 10) * 5)

/** Another moment for one activity: free ones that Cadence found, or any other you prefer. */
export function MoveFields({ activity, isChoosing, repository, today }: { activity: Activity; isChoosing: boolean; repository: Repository; today: IsoDate }) {
  const { byWeek } = activity
  const isMissed = lastDayOf(activity) < today
  const [date, setDate] = useState(byWeek ? (activity.plannedDate > today ? activity.plannedDate : today) : isMissed ? today : isChoosing ? activity.plannedDate : addDays(activity.plannedDate, 1))
  const [start, setStart] = useState(activity.plannedStart ?? '')
  const [minutes, setMinutes] = useState(activity.plannedMinutes === null ? '' : String(activity.plannedMinutes))
  const now = useNow()
  const { data: plan } = usePlan(repository, addDays(today, -1), addDays(activity.plannedDate > today ? activity.plannedDate : today, 8))
  const around = addDays(activity.plannedDate, -3) // the days before and after it
  const length = minutes === '' ? null : Number(minutes)
  const slots = plan === null ? [] : isChoosing
    ? [...timesOn(activity, plan, today, now, length), ...freeSlots(activity, plan, today, now, length, activity.plannedDate).filter((s) => s.date !== activity.plannedDate).slice(0, 2)]
    : freeSlots(activity, plan, today, now, length, around > today ? around : today)
  const inTheWay = plan ? clashes(activity, date, start || null, plan.activities, length) : []
  const shape = plan && shapeOf(date, plan.days, plan.activities)
  const block = shape && start && blockInTheWay({ ...activity, status: 'open', plannedStart: start, plannedMinutes: length }, shape)
  const first = isChoosing && !isMissed ? activity.plannedDate : around > today ? around : today
  const unknown = plan ? datesBetween(first, addDays(first, 6)).filter((d) => !shapeOf(d, plan.days, plan.activities).isKnown) : []
  const planned = activity.plannedMinutes
  const shorter = planned !== null && planned >= 15 ? shorterThan(planned) : null

  return (
    <>
      <p>
        <strong>{activity.title}</strong>, planned for{' '}
        {byWeek && activity.plannedStart === null ? `the week of ${formatDate(activity.plannedDate, { day: 'numeric', month: 'long' })}` : formatDate(activity.plannedDate, { weekday: 'long', day: 'numeric', month: 'long' })}{isChoosing && activity.plannedStart !== null && ` at ${activity.plannedStart}`}. {byWeek ? 'Any day of a week is fine. Give it a start only if you want it among the hours.' : isChoosing ? 'Pick a free moment, or type your own.' : 'That day keeps a note that it moved.'}
      </p>
      {slots.length > 0 && (
        <fieldset className="chips plain">
          <legend>Free moments</legend>
          {slots.map((slot) => (
            <label key={`${slot.date} ${slot.start}`}>
              <input type="radio" name="slot" checked={slot.date === date && slot.start === start} onChange={() => { setDate(slot.date); setStart(slot.start) }} />
              {dayName(slot.date, today)}, {slot.start}
            </label>
          ))}
        </fieldset>
      )}
      <p className="hint">
        {plan === null ? 'Looking for free moments…' : slots.length === 0 ? 'No free moment this week keeps your plans, your rest and your hours of work and class. Choose one yourself, or skip it: nothing piles up.'
          : 'They leave your plans, a rest day around the same training, your work and your classes, with travel and breaks.'}
        {unknown.length > 0 && ` Left out, because their classes or travel hours are not known yet: ${unknown.map((d) => dayName(d, today)).join(', ')}.`}
      </p>
      <div className="row">
        <label>New date<input name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <label>Start (optional)<input name="start" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
      </div>
      <label>Planned minutes<input name="minutes" type="number" inputMode="numeric" min={1} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
      {shorter !== null && (
        <button type="button" className="link" onClick={() => setMinutes(String(length === shorter ? planned : shorter))}>
          {length === shorter ? `Back to ${formatMinutes(planned!)}` : `Make it shorter: ${formatMinutes(shorter)}`}
        </button>
      )}
      {block && inTheWay.length === 0 && <p className="hint" role="status">{describeBlock(block)}.</p>}
      {shape && !shape.isKnown && <p className="hint" role="status">The hours of that day are not known yet, so it may not be free.</p>}
      {inTheWay.length > 0 && <p className="hint" role="status">At the same time as {inTheWay.map((a) => `${a.title}, ${a.plannedStart}`).join(' and ')}. That stays where it is.</p>}
    </>
  )
}
