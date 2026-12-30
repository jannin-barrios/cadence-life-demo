import { MOST_PARTS, PART_KINDS, type DayPart } from '../domain/days'

const NAMES: Record<DayPart['kind'], string> = { work: 'Work', travel: 'Journey', away: 'Away from home' }

/** The stretches of a mixed day, such as work in the morning and a journey after it. A time left empty means from the beginning, or until the end. */
export function PartsFields({ parts, onChange }: { parts: DayPart[]; onChange: (parts: DayPart[]) => void }) {
  const change = (at: number, more: Partial<DayPart>) => onChange(parts.map((part, i) => (i === at ? { ...part, ...more } : part)))
  return (
    <>
      {parts.map((part, i) => (
        <div key={i} className="day-part" role="group" aria-label={`Part ${i + 1}`}>
          <label>What<select value={part.kind} onChange={(e) => change(i, { kind: e.target.value as DayPart['kind'] })}>{PART_KINDS.map((kind) => <option key={kind} value={kind}>{NAMES[kind]}</option>)}</select></label>
          <div className="row">
            <label>From<input type="time" value={part.from ?? ''} onChange={(e) => change(i, { from: e.target.value || null })} /></label>
            <label>To<input type="time" value={part.to ?? ''} onChange={(e) => change(i, { to: e.target.value || null })} /></label>
          </div>
          <label className="tick"><input type="checkbox" checked={part.isConfirmed} onChange={(e) => change(i, { isConfirmed: e.target.checked })} /><span>These times are confirmed</span></label>
          <button type="button" className="light" aria-label={`Remove part ${i + 1}`} onClick={() => onChange(parts.filter((_, at) => at !== i))}>Remove</button>
        </div>
      ))}
      {parts.length < MOST_PARTS && <button type="button" className="link" onClick={() => onChange([...parts, { kind: 'travel', from: null, to: null, isConfirmed: false }])}>Add a part of the day</button>}
    </>
  )
}
