import { useEffect, useState } from 'react'
import { useWakeLock } from './WorkoutPanel'
import { formatSeconds } from './words'

/** One tap starts it and another one stops it. The screen stays on while it runs. */
export function Countdown({ seconds, label }: { seconds: number; label: string }) {
  const [endsAt, setEndsAt] = useState<number | null>(null)
  return endsAt === null
    ? <button type="button" className="small" onClick={() => setEndsAt(Date.now() + seconds * 1000)}>{label} {formatSeconds(seconds)}</button>
    : <Running key={endsAt} endsAt={endsAt} label={label} onEnd={() => setEndsAt(null)} />
}

function Running({ endsAt, label, onEnd }: { endsAt: number; label: string; onEnd: () => void }) {
  const left = () => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
  const [shown, setShown] = useState(left)
  useWakeLock()
  useEffect(() => {
    const timer = setInterval(() => {
      setShown(left())
      if (left() > 0) return
      navigator.vibrate?.(200)
      onEnd()
    }, 200)
    return () => clearInterval(timer)
  }, [endsAt])
  return <button type="button" className="small running" onClick={onEnd} aria-label={`Stop ${label.toLowerCase()}`}>{label} <time>{shown}</time></button>
}
