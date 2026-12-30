import { useRef } from 'react'
import { nowExact } from '../domain/dates'
import { idFrom } from '../domain/sameOne'

/**
 * What one open form writes. Every try of it gives its records the same id and the same moment, so when only the answer was lost,
 * trying again finds them there instead of writing them twice.
 */
export function useOnce() {
  const kept = useRef({ at: '', ids: new Map<string, string>() })
  return {
    /** The moment of the first try. */
    at: () => (kept.current.at ||= nowExact()),
    /**
     * @param part tells the records of one form apart.
     * @param stored what is there now. The same thing written on two devices at the same moment, from the same records, gets the same id, and one is kept.
     * Once it is stored, writing it again is another record.
     */
    as: <T extends { id: string; recordedAt?: string }>(record: T, part = '', stored?: { id: string }[]): T => {
      const { ids } = kept.current
      const says = { ...record, id: undefined, recordedAt: undefined }
      if (!ids.has(part)) ids.set(part, stored ? idFrom(part, JSON.stringify(says), ...stored.map((r) => r.id).sort()) : crypto.randomUUID())
      return { ...record, id: ids.get(part)! }
    },
    /** The others: what an earlier try of this form may have saved is left out. */
    others: <T extends { id: string }>(list: T[]): T[] => list.filter((record) => ![...kept.current.ids.values()].includes(record.id)),
  }
}

/** Asks once before something that looks like a slip. Saying the same a second time means that you mean it. */
export function useSure() {
  const asked = useRef('')
  return (about: string, question: string): string | null => {
    if (asked.current === about) return null
    asked.current = about
    return question
  }
}

const A_SECOND_TAP = 350 // milliseconds
const SAME_PLACE = 24 // pixels
let finger = { x: 0, y: 0 }
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => { finger = { x: e.clientX, y: e.clientY } }, { capture: true, passive: true })
  window.addEventListener('keydown', () => { finger = { x: NaN, y: NaN } }, { capture: true, passive: true }) // a key has no place: it answers for what has the focus
}

/**
 * For buttons that write at once. While one is being saved it does nothing more. A second tap in the same place right after the first is the same gesture:
 * the list may have moved by then, so it would answer for another line.
 */
export function useTaps() {
  const busy = useRef(new Set<string>())
  const last = useRef<typeof finger | null>(null)
  return (name: string, action: () => Promise<unknown>) => {
    if (busy.current.has(name) || (last.current && Math.hypot(finger.x - last.current.x, finger.y - last.current.y) < SAME_PLACE)) return
    const place = finger
    last.current = place
    setTimeout(() => { if (last.current === place) last.current = null }, A_SECOND_TAP)
    busy.current.add(name)
    void action().finally(() => busy.current.delete(name))
  }
}
