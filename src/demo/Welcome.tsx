import type { CSSProperties } from 'react'
import { brand } from '../brand'
import { NiniSignature } from '../nini/NiniSignature'
import type { View } from '../ui/App'
import { Icon, type IconName } from '../ui/Icon'
import { Logo } from '../ui/Logo'

/** Each part of life: where it opens, what there is to see, and its hours in the drawing, as [start, length] in hundredths of the day. */
const PARTS: { name: string; opens: View; icon: IconName; area: string; about: string; hours: [number, number][] }[] = [
  { name: 'Planning', opens: 'Calendar', icon: 'calendar', area: 'work', about: 'Hours, tasks of the week, reminders', hours: [[6, 13], [38, 20], [76, 9]] },
  { name: 'Goals', opens: 'Goals', icon: 'goals', area: 'learning', about: 'The routines that move each one', hours: [[17, 9], [38, 11], [58, 14]] },
  { name: 'Money', opens: 'Money', icon: 'money', area: 'money', about: 'Income, bills and what is left', hours: [[24, 6], [38, 7], [68, 6]] },
  { name: 'Food', opens: 'Food', icon: 'food', area: 'food', about: 'A week of meals, one shopping list', hours: [[8, 5], [38, 9], [82, 10]] },
  { name: 'Movement', opens: 'Movement', icon: 'movement', area: 'movement', about: 'Workouts and a running plan', hours: [[2, 9], [38, 16], [62, 8]] },
  { name: 'Reading', opens: 'Reading', icon: 'learning', area: 'learning', about: 'Your books, and when each one may end', hours: [[14, 7], [38, 6], [88, 10]] },
]

/** What a visitor meets first. Every part opens its own screen, so the overview is also the way in. */
export function Welcome({ where, onExplore }: { where: string; onExplore: (first: View) => void }) {
  return (
    <main className="welcome">
      <div className="welcome-top"><Logo /><NiniSignature opening /></div>
      <div className="welcome-words">
        <h1>{brand.tagline.replace(/\.$/, '')}</h1>
        <p>A personal life operating system that brings together planning, goals, money, food, movement and reading.</p>
        <button className="primary" onClick={() => onExplore('Home')}>Explore the demo</button>
        <p className="hint welcome-note"><span>Interactive demo</span> · <span>Fictional data</span> · <span>No account required</span></p>
      </div>
      <section className="welcome-parts" aria-label="What to explore">
        <ul>
          {PARTS.map(({ name, opens, icon, area, about, hours }, i) => (
            <li key={name}>
              <button onClick={() => onExplore(opens)}>
                <Icon name={icon} />
                <span><strong>{name}</strong><small>{about}</small></span>
                <Icon name="forward" />
                {/* A day for each part. They arrive out of step, and settle on the same moment. */}
                <i className={`lane ${area}`} aria-hidden="true" style={{ '--off': [-9, 13, -15, 8, -11, 17][i] } as CSSProperties}>
                  {hours.map(([start, length]) => <b key={start} className={start === 38 ? 'now' : undefined} style={{ left: `${start}%`, width: `${length}%` }} />)}
                </i>
              </button>
            </li>
          ))}
        </ul>
        <p className="hint">Change anything. {where}</p>
      </section>
    </main>
  )
}
