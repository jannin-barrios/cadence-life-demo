import { sortForTimeline, type Activity } from '../domain/activity'
import { formatDate, type IsoDate } from '../domain/dates'
import { FlagRow, type Flag } from './Deadlines'
import { AreaTag } from './Area'
import { describe, stateOfActivity } from './words'

type Props = {
  grid: IsoDate[]
  today: IsoDate
  day: IsoDate
  activities: Activity[]
  nameOf: (date: IsoDate) => string | undefined
  isLoading: boolean
  onSelect: (day: IsoDate) => void
  onOpenDay: (day: IsoDate) => void
  onInspect: (activity: Activity) => void
  flags: Flag[]
}

const SHOWN_PER_DAY = 3

/** The whole month, and what is on the day you tapped. */
export function MonthGrid({ grid, today, day, activities, nameOf, isLoading, onSelect, onOpenDay, onInspect, flags }: Props) {
  const ofDay = (date: IsoDate) => sortForTimeline(activities.filter((a) => a.plannedDate === date))
  const chosen = ofDay(day)
  const due = flags.filter((f) => f.date === day)
  return (
    <div className="month-and-day">
      <div className="panel month-card">
        <ol className="month" aria-busy={isLoading}>
          {grid.slice(0, 7).map((date) => (
            <li key={`name-${date}`} className="weekday" aria-hidden="true">{formatDate(date, { weekday: 'short' })}</li>
          ))}
          {grid.map((date) => {
            const items = ofDay(date)
            const dated = flags.filter((f) => f.date === date)
            const left = SHOWN_PER_DAY - Math.min(dated.length, SHOWN_PER_DAY) // milestones first: they are few, and they last the whole day
            const more = items.length + dated.length - SHOWN_PER_DAY
            const mode = nameOf(date)
            const label = `${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${items.length} ${items.length === 1 ? 'activity' : 'activities'}${dated.length > 0 ? `, ${dated.length} ${dated.length === 1 ? 'milestone date' : 'milestone dates'}` : ''}${mode ? `, ${mode} day` : ''}`
            return (
              <li key={date}>
                <button
                  className={date.slice(0, 7) === day.slice(0, 7) ? 'cell' : 'cell outside'}
                  aria-current={date === today ? 'date' : undefined}
                  aria-pressed={date === day}
                  aria-label={label}
                  onClick={() => onSelect(date)}
                >
                  <span className="cell-top"><strong>{formatDate(date, { day: 'numeric' })}</strong>{mode && <small>{mode}</small>}</span>
                  {dated.slice(0, SHOWN_PER_DAY).map((f) => (
                    <span key={f.id} className={`in-month deadline ${f.area} ${f.state}`}><i /><span>{f.title}</span></span>
                  ))}
                  {items.slice(0, left).map((a) => (
                    <span key={a.id} className={`in-month ${a.category} ${stateOfActivity(a)}`}><i /><span>{a.title}</span></span>
                  ))}
                  {more > 0 && <small>+{more}</small>}
                </button>
              </li>
            )
          })}
        </ol>
        <p className="legend" aria-hidden="true">
          <span className="in-month open"><i />Planned</span>
          <span className="in-month open suggested"><i />Suggested</span>
          <span className="in-month completed"><i />Done</span>
          <span className="in-month skipped"><i />Skipped or not done</span>
          <span className="in-month deadline open"><i />Milestone date</span>
        </p>
      </div>
      {!isLoading && (
        <section aria-label="Chosen day">
          <h2>{formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}<button className="link" onClick={() => onOpenDay(day)}>Open day</button></h2>
          {chosen.length + due.length === 0 && <div className="panel"><p className="hint">Nothing on this day.</p></div>}
          {chosen.length + due.length > 0 && (
            <ul className="panel agenda">
              {due.map((f) => <FlagRow key={f.id} flag={f} />)}
              {chosen.map((a) => (
                <li key={a.id}>
                  <button className={a.status} onClick={() => onInspect(a)}>
                    <time>{a.plannedStart ?? 'Any time'}</time>
                    <span><strong>{a.title}</strong><span className="meta"><AreaTag area={a.category} /><span>{describe(a)}</span></span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
