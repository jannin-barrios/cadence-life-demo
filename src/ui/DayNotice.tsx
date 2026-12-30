import type { Activity } from '../domain/activity'
import type { IsoDate } from '../domain/dates'
import { freeGaps, shapeOf, type Days } from '../domain/days'
import { minuteOf } from '../domain/timeline'
import './days.css'
import { useNow } from './useToday'
import { describePart } from './words'

type Props = { day: IsoDate; today: IsoDate; days: Days; activities: Activity[]; onAddClass: () => void; onChangeDay: () => void }

/** What is special about this day, and the time that is left. */
export function DayNotice(props: Props) {
  return (
    <>
      <PartsOfDay {...props} />
      <SickDay {...props} />
      <FreeTime {...props} />
    </>
  )
}

/** A trip, or a day in parts: what it has, and what is still to confirm. */
function PartsOfDay({ day, today, days, onChangeDay }: Props) {
  const parts = days.partsOn(day), label = days.marks[day]?.label
  if (parts.length === 0 && !label) return null
  const isOpen = parts.some((p) => !p.isConfirmed)
  return (
    <div className={isOpen ? 'day-notice unknown' : 'day-notice'} role="note">
      <p><strong>{label ?? 'A day in parts'}</strong>{parts.length > 0 && <span className="gaps">{parts.map((p, i) => <span key={i}>{describePart(p)}</span>)}</span>}</p>
      {day >= today && <button className="light" onClick={onChangeDay}>{isOpen ? 'Confirm times' : 'Change'}</button>}
    </div>
  )
}

/** Says what a sick day changes, so you do not have to look for it. */
function SickDay({ day, today, days, onChangeDay }: Props) {
  if (days.modeOn(day) !== 'sick') return null
  return (
    <div className="day-notice" role="note">
      <p><strong>{day < today ? 'You were sick' : 'A day to rest'}</strong><span className="hint">{day < today ? 'What you recorded stays as it is.' : 'Exercise waits, and your other routines are optional.'}</span></p>
      {day >= today && <button className="light" onClick={onChangeDay}>Change</button>}
    </div>
  )
}

/** For a day of work or school: the time that is really free. When there are no classes yet, it says that the hours are unknown. */
function FreeTime({ day, today, days, activities, onAddClass }: Omit<Props, 'onChangeDay'>) {
  const now = useNow()
  const shape = shapeOf(day, days, activities)
  if (shape.mode === undefined || shape.mode === 'vacation' || shape.mode === 'sick') return null
  if (days.partsOn(day).some((p) => !p.isConfirmed)) return null // said above
  if (!shape.isKnown) {
    return (
      <div className="day-notice unknown" role="note">
        <p><strong>School hours unknown</strong><span className="hint">{day < today ? 'No classes were written down for this day.' : 'Add your classes, and Cadence finds the free time around them.'}</span></p>
        <button className="light" onClick={onAddClass}>Add class</button>
      </div>
    )
  }
  if (day < today) return null
  const gaps = freeGaps(shape, day, activities, { from: day === today ? Math.max(7 * 60, minuteOf(now)) : 7 * 60, to: 22 * 60 })
  return (
    <div className="day-notice" role="note">
      <p><strong>{gaps.length === 0 ? 'No free time left before 22:00' : 'Free time'}</strong>{gaps.length > 0 && <span className="gaps">{gaps.map((gap) => <span key={gap.from}>{gap.from} to {gap.to}</span>)}</span>}</p>
      {shape.mode === 'school' && <button className="light" onClick={onAddClass}>Add class</button>}
    </div>
  )
}
