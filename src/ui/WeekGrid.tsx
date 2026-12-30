import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { canRetime, isSuggested, type Activity } from '../domain/activity'
import { formatDate, type IsoDate, type IsoTime } from '../domain/dates'
import { kindOfDay, shapeOf, toTime, type Block, type Days, type Shape } from '../domain/days'
import { hoursShown, minuteOf, placeInDay } from '../domain/timeline'
import './days.css'
import { describe, describeBlock, inSentence, stateOfActivity, timeOf } from './words'
import type { Flag } from './Deadlines'
import { Icon, type IconName } from './Icon'
import { useTimeDrag } from './useTimeDrag'

type Props = {
  week: IsoDate[]
  today: IsoDate
  day: IsoDate
  now: IsoTime
  activities: Activity[]
  /** The dates of your milestones, courses and books. */
  flags?: Flag[]
  days: Days
  conflicts: Map<string, Block>
  onOpenDay: (day: IsoDate) => void
  onInspect: (activity: Activity) => void
  /** You dragged something to another time of its day. */
  onRetime?: (activity: Activity, start: IsoTime) => void
  /** What it would run into there. */
  blockAt?: (activity: Activity, start: IsoTime) => Block | null
}

/** Work, travel and breaks. A class is already there as an activity, and without a kind of day the hours are only a guess. */
const blocksToShow = ({ mode, blocks }: Shape) => blocks.filter((b) => b.why === 'travel' || b.why === 'away' || b.why === 'break' || (b.why === 'work' && mode === 'work')).filter((b) => mode !== undefined || b.place || b.why === 'away' || b.title.includes('school') || b.why === 'break')
/** "school, hours unknown". A work day that may still be a school day says so too. */
const kindOf = (days: Days, date: IsoDate, { isKnown }: Shape) => { const kind = kindOfDay(days, date); return kind && `${kind}${isKnown ? '' : ', hours unknown'}` }

type Chip = { key: string; title: string; name: string; icon: IconName; state: string; onOpen: () => void }
const MOST_CHIPS = 2

/** Seven columns against the clock, or only one for a day. What belongs to a day without an hour stays under its name, never at an invented hour. A phone shows three days at a time and slides to the others. */
export function WeekGrid({ week, today, day, now, activities, flags = [], days, conflicts, onOpenDay, onInspect, onRetime, blockAt }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const isDay = week.length === 1
  const ofDay = (date: IsoDate) => activities.filter((a) => a.plannedDate === date)
  const shapes = week.map((date) => shapeOf(date, days, activities))
  const kinds = week.map((date, i) => kindOf(days, date, shapes[i]!))
  const columns = week.map((date) => placeInDay(ofDay(date)))
  const { first, last } = hoursShown(columns.flat())
  const hours = Array.from({ length: last - first }, (_, i) => first + i)
  const at = (minutes: number) => minutes / 60 - first
  const { drag, grab } = useTimeDrag(scroller, { first, last }, onRetime)
  const inTheWay = drag && blockAt?.(drag.activity, drag.start)
  const span = (a: Activity, start: IsoTime) => (a.plannedMinutes ? `${start} to ${toTime(Math.min(minuteOf(start) + a.plannedMinutes, 24 * 60))}` : start)

  // Starts at the chosen day and, for this week, near the present hour.
  useLayoutEffect(() => {
    const grid = scroller.current!
    const column = grid.querySelector<HTMLElement>(`[data-date="${day}"]`)
    const axis = grid.querySelector<HTMLElement>('.hour-names')!
    const earliest = Math.min(...columns.flat().map((slot) => slot.from), 9 * 60)
    const from = week.includes(today) ? Math.min(minuteOf(now) - 90, 17 * 60) : earliest - 30
    grid.scrollTo({ left: (column?.offsetLeft ?? 0) - axis.offsetWidth, top: Math.max(0, at(from)) * (axis.offsetHeight / hours.length) })
    // Only when another week is shown: after a change, it must stay where you were looking.
  }, [week[0]])

  // More hours above must not push away what you are looking at.
  const firstBefore = useRef(first)
  useLayoutEffect(() => {
    const grid = scroller.current!
    grid.scrollTop += (firstBefore.current - first) * parseFloat(getComputedStyle(grid).getPropertyValue('--hour'))
    firstBefore.current = first
  }, [first])

  const event = (a: Activity, style?: CSSProperties, long = false) => (
    <button
      key={a.id}
      className={`event ${a.category} ${stateOfActivity(a)}${(drag?.activity.id === a.id ? inTheWay : conflicts.has(a.id)) ? ' in-conflict' : ''}${long ? '' : ' short'}${style && onRetime && canRetime(a) ? ' movable' : ''}${drag?.activity.id === a.id ? ' dragging' : ''}`}
      style={style}
      onPointerDown={style && onRetime && canRetime(a) ? grab(a) : undefined}
      aria-label={`${a.title}, ${timeOf(a).toLowerCase()}, ${describe(a).toLowerCase()}${conflicts.has(a.id) ? `, ${inSentence(describeBlock(conflicts.get(a.id)!))}` : ''}`}
      onClick={() => onInspect(a)}
    >
      <strong><Icon name={a.status === 'completed' ? 'check' : a.category} />{a.title}</strong>
      {drag?.activity.id === a.id ? <time>{span(a, drag.start)}</time> : long && <time>{timeOf(a)}{isSuggested(a) && ' suggested'}</time>}
    </button>
  )

  /** They only open what the list above can tick, so nothing can be answered in two places. */
  const chipsOf = (date: IsoDate): Chip[] => [
    ...flags.filter((f) => f.date === date).map((f) => ({ key: f.id, title: f.title, name: f.name, icon: f.state === 'reached' ? 'check' as const : f.icon, state: f.state, onOpen: f.onOpen })),
    ...ofDay(date).filter((a) => a.plannedStart === null).map((a) => ({ key: a.id, title: a.title, name: a.title, icon: a.status === 'completed' ? 'check' as const : a.category, state: stateOfActivity(a), onOpen: () => onInspect(a) })),
  ]
  const allDay = (date: IsoDate) => {
    const chips = chipsOf(date)
    const shown = chips.length > MOST_CHIPS + 1 ? chips.slice(0, MOST_CHIPS) : chips
    return chips.length > 0 && (
      <div className="all-day" role="group" aria-label={`All day on ${formatDate(date, { weekday: 'long' })}`}>
        {shown.map((c) => <button key={c.key} className={c.state} aria-label={`${c.name}, all day on ${formatDate(date, { weekday: 'long' })}`} onClick={c.onOpen}><Icon name={c.icon} /><span>{c.title}</span></button>)}
        {chips.length > shown.length && <button className="rest" aria-label={`${chips.length - shown.length} more on ${formatDate(date, { weekday: 'long' })}`} onClick={() => onOpenDay(date)}>{chips.length - shown.length} more</button>}
      </div>
    )
  }

  return (
    <>
    <div className={`week-grid${isDay ? ' one-day' : ''}${drag ? ' is-dragging' : ''}`} ref={scroller} style={{ '--hours': hours.length } as CSSProperties}>
      {!isDay && <span className="corner" />}
      {!isDay && week.map((date, i) => (
        <div key={date} data-date={date} className="day-head">
        <button
          className="day-name-in-week"
          aria-current={date === today ? 'date' : undefined}
          aria-label={`Open ${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}${kinds[i] ? `, ${kinds[i]!.replace(/^[^,]+/, '$& day')}` : ''}${days.marks[date]?.label ? `, ${days.marks[date]!.label}` : ''}`}
          onClick={() => onOpenDay(date)}
        >
          {formatDate(date, { weekday: 'short' })}<strong>{formatDate(date, { day: 'numeric' })}</strong>
          {days.marks[date]?.label && <span className="day-label">{days.marks[date]!.label}</span>}{kinds[i] && <span className={shapes[i]!.isKnown ? 'kind' : 'kind unknown'}>{kinds[i]}</span>}
        </button>
        {allDay(date)}
        </div>
      ))}
      <div className="hour-names" aria-hidden="true">
        {hours.map((hour) => <time key={hour}>{String(hour).padStart(2, '0')}:00</time>)}
      </div>
      {week.map((date, i) => (
        <div key={date} className={date === today ? 'day-column is-today' : 'day-column'} role="group" aria-label={formatDate(date, { weekday: 'long' })}>
          {blocksToShow(shapes[i]!).map((block) => (
            <span key={`${block.why} ${block.from}`} className={`hours-block ${block.why}`} aria-hidden="true" style={{ '--from': Math.max(0, at(block.from)), '--length': (block.to - Math.max(block.from, first * 60)) / 60 } as CSSProperties}>{(block.why === 'work' || block.why === 'away') && <small>{block.title}</small>}</span>
          ))}
          {columns[i]!.map((slot) => {
            const { lane, lanes } = slot
            const isDragged = slot.activity.id === drag?.activity.id
            const from = isDragged ? Math.min(minuteOf(drag!.start), 24 * 60 - (slot.to - slot.from)) : slot.from
            const to = from + slot.to - slot.from
            const style = { '--from': at(from), '--length': (to - from) / 60, left: `${(lane / lanes) * 100}%`, width: `${100 / lanes}%` } as CSSProperties
            return event(slot.activity, style, to - from >= 45)
          })}
          {date === today && at(minuteOf(now)) >= 0 && <i className="now-line" style={{ '--from': at(minuteOf(now)) } as CSSProperties} />}
        </div>
      ))}
    </div>
    {drag && <p className="saved-note time-note" aria-hidden="true"><span><strong>{span(drag.activity, drag.start)}</strong>{inTheWay && ` ${describeBlock(inTheWay)}`}</span></p>}
    </>
  )
}
