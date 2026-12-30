import { useState } from 'react'
import { logExtra, recordFacts, type Activity } from '../../domain/activity'
import { nowInstant, type IsoDate } from '../../domain/dates'
import { formatTime, readTime } from '../../domain/workout/pace'
import type { Repository } from '../../data/Repository'
import { Dialog, readForm } from '../Dialog'
import { useDoubt } from '../useDoubt'

const DISTANCES = { '5': '5 km', '10': '10 km', '21.1': 'Half marathon', '42.2': 'Marathon' }

/** A race is an activity like the others, whose log also says its official time. */
export function RaceDialog({ race, repository, today, onClose, onSave, onDelete }: { race: Activity | null; repository: Repository; today: IsoDate; onClose: () => void; onSave: (activity: Activity) => Promise<string | null>; onDelete: (activity: Activity) => Promise<string | null> }) {
  const doubtAbout = useDoubt(repository, today)
  const km = race?.log.distance === undefined ? '10' : String(race.log.distance)
  const [distance, setDistance] = useState(km in DISTANCES ? km : 'other')
  return (
    <Dialog title={race ? 'Race result' : 'Add a race result'} onClose={onClose} danger={race ? { label: 'Delete', confirm: 'Delete for good?', run: () => onDelete(race) } : undefined}
      onSubmit={async (form) => {
        const { text, numberOrNull } = readForm(form)
        const seconds = readTime(text('time'))
        if (seconds === null || seconds < 60) return 'Write the finish time like 52:30, or 1:58:20 with hours.'
        const length = distance === 'other' ? numberOrNull('km') : Number(distance)
        if (length === null) return 'Write the distance.'
        if (seconds / length < 120 || seconds / length > 1800) return 'Check the distance and the time: together they give a pace that is not possible.'
        const now = nowInstant()
        const base = race ? { ...race, title: text('title').trim(), plannedDate: race.origin === 'extra' ? text('date') : race.plannedDate } : { ...logExtra({ title: text('title'), category: 'movement', exercise: 'running', note: '', plannedDate: text('date'), plannedStart: null, plannedMinutes: null, goalId: null }, now), tracking: 'run' as const }
        const result = recordFacts(base, { minutes: Math.max(1, Math.round(seconds / 60)), partial: false, completedOn: text('date'), log: { ...base.log, distance: length, race: seconds } }, now)
        return await doubtAbout(result, race) ?? onSave(result)
      }}>
      <label>Race<input name="title" defaultValue={race?.title} maxLength={200} required autoComplete="off" placeholder="City 10K" /></label>
      <div className="row">
        <label>Distance<select value={distance} onChange={(e) => setDistance(e.target.value)}>{Object.entries(DISTANCES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}<option value="other">Another one</option></select></label>
        {distance === 'other' && <label>Kilometres<input name="km" type="number" inputMode="decimal" min={0.4} max={500} step={0.01} defaultValue={race?.log.distance} required /></label>}
      </div>
      <div className="row">
        <label>Date<input name="date" type="date" max={today} defaultValue={race?.completedOn ?? ''} required /></label>
        <label>Finish time<input name="time" inputMode="text" placeholder="52:30 or 1:58:20" defaultValue={race?.log.race === undefined ? '' : formatTime(race.log.race)} required autoComplete="off" /></label>
      </div>
      <p className="hint">Use the official time. A race from the last six months can set target paces. An older one stays as your history.</p>
    </Dialog>
  )
}
