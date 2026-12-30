import { useState } from 'react'
import './weekTop.css'

/** Done with one tap. */
export function TickBox({ name, onTick }: { name: string; onTick: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  return <button className="tick-box" aria-label={`Done: ${name}`} disabled={busy} onClick={() => { setBusy(true); void onTick().finally(() => setBusy(false)) }}><i /></button>
}
