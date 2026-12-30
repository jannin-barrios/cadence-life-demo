import type { CSSProperties, MouseEvent } from 'react'
import { CATEGORIES, sortForTimeline, type Activity } from '../domain/activity'
import type { IsoTime } from '../domain/dates'
import { describe, stateOfActivity, timeOf } from './words'

type Props = { activities: Activity[]; now: IsoTime; chosen: Activity | null; onChoose: (activity: Activity) => void }

const DAY_ENDS = 24
const hourOf = (time: IsoTime) => Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60

/**
 * The day drawn like a music sequencer: one line for each area of life, one block for each activity.
 * An activity for any time of the day is a thin line across the whole of it.
 */
export function Rhythm({ activities, now, chosen, onChoose }: Props) {
  const shown = sortForTimeline(activities.filter((a) => a.status !== 'rescheduled'))
  const timed = shown.filter((a) => a.plannedStart !== null)
  const dayStarts = Math.floor(Math.min(6, hourOf(now), ...timed.map((a) => hourOf(a.plannedStart!))))
  const share = (hours: number) => (hours / (DAY_ENDS - dayStarts)) * 100
  const at = (time: IsoTime) => share(hourOf(time) - dayStarts)

  /** Several activities without a time share their line equally. */
  function place(a: Activity) {
    if (a.plannedStart !== null) {
      const left = at(a.plannedStart)
      return { left, width: Math.min(100 - left, Math.max(2.4, share((a.plannedMinutes ?? 30) / 60))) }
    }
    const line = shown.filter((other) => other.category === a.category && other.plannedStart === null)
    return { left: (line.indexOf(a) / line.length) * 100, width: 100 / line.length - 0.8 }
  }

  /** The blocks are small, so a tap anywhere chooses the nearest one. */
  function chooseNearest(event: MouseEvent<HTMLDivElement>) {
    if (event.detail === 0) return // from a keyboard: the block itself was chosen
    const distance = (block: Element) => {
      const box = block.getBoundingClientRect()
      const across = Math.max(box.left - event.clientX, 0, event.clientX - box.right)
      return Math.hypot(across, 2 * (event.clientY - (box.top + box.height / 2)))
    }
    const blocks = [...event.currentTarget.querySelectorAll('.beat')]
    const nearest = blocks.sort((a, b) => distance(a) - distance(b))[0]
    const activity = shown.find((a) => a.id === nearest?.getAttribute('data-id'))
    if (activity) onChoose(activity)
  }

  return (
    <div className="rhythm">
      <ul aria-hidden="true">{CATEGORIES.map((category) => <li key={category}>{category}</li>)}</ul>
      <div className="beats" role="group" aria-label="Your day, by area" onClick={chooseNearest}>
        {shown.map((a, i) => {
          const { left, width } = place(a)
          return (
            <button
              key={a.id}
              data-id={a.id}
              className={`beat ${a.category} ${stateOfActivity(a)}${a.plannedStart === null ? ' any-time' : ''}`}
              style={{ left: `${left}%`, width: `${width}%`, '--track': CATEGORIES.indexOf(a.category), '--order': i } as CSSProperties}
              aria-label={`${a.title}, ${timeOf(a).toLowerCase()}, ${describe(a).toLowerCase()}`}
              aria-pressed={a.id === chosen?.id}
              onClick={(event) => { if (event.detail === 0) onChoose(a) }}
            />
          )
        })}
        <i className="playhead" style={{ left: `${at(now)}%` }} />
      </div>
      <div className="hours" aria-hidden="true">
        {[8, 12, 16, 20].map((hour) => <span key={hour} style={{ left: `${share(hour - dayStarts)}%` }}>{String(hour).padStart(2, '0')}</span>)}
      </div>
    </div>
  )
}
