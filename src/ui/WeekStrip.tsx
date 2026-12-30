import type { CSSProperties } from 'react'
import type { Activity } from '../domain/activity'
import { addDays, formatDate, weekdayOf, weekOf, type IsoDate } from '../domain/dates'

type Props = {
  day: IsoDate
  today: IsoDate
  onSelect: (day: IsoDate) => void
  activities?: Activity[]
  /** What to say about a day instead of its open activities. A day with a note gets a dot. */
  noteOf?: (day: IsoDate) => string | null
}

export function WeekStrip({ day, today, activities = [], noteOf, onSelect }: Props) {
  return (
    <nav aria-label="Choose a day" className="week" style={{ '--at': weekdayOf(day) - 1 } as CSSProperties}>
      <button className="arrow" aria-label="Previous week" onClick={() => onSelect(addDays(day, -7))}>‹</button>
      {weekOf(day).map((date) => {
        const open = activities.filter((a) => a.plannedDate === date && a.status === 'open').length
        const note = noteOf ? noteOf(date) : open > 0 ? `${open} open` : null
        const name = formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })
        return (
          <button
            key={date}
            data-date={date}
            className={date === today ? 'day is-today' : 'day'}
            aria-current={date === day ? 'date' : undefined}
            aria-label={noteOf ? [name, note].filter(Boolean).join(', ') : `${name}, ${open} open`}
            onClick={() => onSelect(date)}
          >
            <span>{formatDate(date, { weekday: 'short' })}</span>
            <strong>{formatDate(date, { day: 'numeric' })}</strong>
            {(date === today || note !== null) && <i />}
          </button>
        )
      })}
      <button className="arrow" aria-label="Next week" onClick={() => onSelect(addDays(day, 7))}>›</button>
      {day !== today && <button className="quiet back" onClick={() => onSelect(today)}>Back to today</button>}
    </nav>
  )
}
