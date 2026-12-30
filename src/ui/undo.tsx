import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Undo } from '../data/changeRoutine'
import { Icon } from './Icon'
import { messageOf, RECORDS_CHANGED } from './usePlan'

/** One change at a time can be taken back, on whatever screen you are by then. */
type Offer = { text: string; undo: Undo; more?: { label: string; run: () => Promise<unknown> } }
let current: Offer | null = null
const listeners = new Set<() => void>()
function show(offer: Offer | null) {
  current = offer
  listeners.forEach((tell) => tell())
}
/** `more` = one more thing that this can take, such as how long it lasted. */
export const offerUndo = (text: string, undo: Undo, more?: Offer['more']) => show({ text, undo, more })

const STAYS = 30_000

export function UndoNote() {
  const offer = useSyncExternalStore((tell) => { listeners.add(tell); return () => listeners.delete(tell) }, () => current)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setProblem('')
    if (!offer) return
    const timer = setTimeout(() => show(null), STAYS)
    return () => clearTimeout(timer)
  }, [offer])

  async function takeBack() {
    setBusy(true)
    try {
      await offer!.undo()
      show(null)
      window.dispatchEvent(new Event(RECORDS_CHANGED))
    } catch (cause) {
      setProblem(messageOf(cause))
    }
    setBusy(false)
  }
  return (
    <div aria-live="polite">
      {offer && (
        <div className="saved-note time-note">
          <span>{problem || offer.text}</span>
          <div>
            {problem === '' && offer.more && <button disabled={busy} onClick={() => { void offer.more!.run(); show(null) }}>{offer.more.label}</button>}
            {problem === '' && <button disabled={busy} onClick={() => void takeBack()}>Undo</button>}
            <button aria-label="Close this message" onClick={() => show(null)}><Icon name="close" /></button>
          </div>
        </div>
      )}
    </div>
  )
}
