import { isExpected, sortForTimeline, type Activity } from '../domain/activity'
import { stateOfActivity } from './words'

const RADIUS = 42
const WIDTH = 11
/** Lengths are in hundredths of the circle. The round ends stick out, so the space between parts includes them. */
const ROUND_ENDS = (WIDTH / (2 * Math.PI * RADIUS)) * 100
const SPACE = 2

/** The day as a circle: one part for each planned activity, in the colour of its area. It fills in when you do it. */
export function ProgressRing({ activities, done, planned }: { activities: Activity[]; done: number; planned: number }) {
  const parts = sortForTimeline(activities.filter(isExpected))
  const each = 100 / parts.length
  const isRound = each > ROUND_ENDS + SPACE + 1
  const length = parts.length === 1 ? 100 : each - SPACE - (isRound ? ROUND_ENDS : 0)
  return (
    <svg className="ring" viewBox="0 0 100 100" role="img" aria-label={`${done} of ${planned} planned activities done`}>
      <g fill="none" strokeWidth={WIDTH} strokeLinecap={isRound && parts.length > 1 ? 'round' : 'butt'} transform="rotate(-90 50 50)">
        {parts.length === 0 && <circle className="part" cx="50" cy="50" r={RADIUS} />}
        {parts.map((a, i) => (
          <circle
            key={a.id}
            className={`part ${a.category} ${stateOfActivity(a)}`}
            cx="50" cy="50" r={RADIUS} pathLength={100}
            strokeDasharray={`${length} ${100 - length}`}
            strokeDashoffset={-(i * each + (each - length) / 2)}
          />
        ))}
      </g>
      <text x="50" y="52" textAnchor="middle" className="ring-number">{done}</text>
      <text x="50" y="67" textAnchor="middle" className="ring-of">of {planned}</text>
    </svg>
  )
}
