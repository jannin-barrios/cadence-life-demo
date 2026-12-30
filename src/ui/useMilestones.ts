import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { canProve, markProven, type Reached } from '../data/markProven'
import type { Repository } from '../data/Repository'
import { dateInParis, nowInstant } from '../domain/dates'
import { messageOf, RECORDS_CHANGED } from './usePlan'

const STAYS = 10_000

/**
 * The same repository for every screen, which also looks at your milestones after each change that could prove one.
 * It never holds a change back: what you did is saved first, and the screen you see is read again if a milestone was marked.
 */
export function useMilestones(stored: Repository) {
  const [reached, setReached] = useState<Reached[]>([])
  const looking = useRef<'no' | 'yes' | 'again'>('no') // one look at a time, so two quick changes never write the same line twice

  /** `isQuiet` = you did nothing just now, so the mark waits for you in Goals and nothing interrupts. */
  const look = useCallback(async (isQuiet = false) => {
    if (looking.current !== 'no') return void (looking.current = 'again')
    do {
      looking.current = 'yes'
      try {
        const found = await markProven(stored, dateInParis(), nowInstant())
        if (found.length > 0) {
          if (!isQuiet) setReached((before) => [...before, ...found])
          window.dispatchEvent(new Event(RECORDS_CHANGED))
        }
      } catch (cause) {
        console.warn(messageOf(cause)) // without a connection. The next change, or the next time you open it, tries again
      }
    } while ((looking.current as string) === 'again')
    looking.current = 'no'
  }, [stored])

  useEffect(() => { void look(true) }, [look])
  useEffect(() => {
    if (reached.length === 0) return
    const timer = setTimeout(() => setReached([]), STAYS)
    return () => clearTimeout(timer)
  }, [reached])

  const repository = useMemo<Repository>(() => ({
    ...stored,
    async save(changes) { await stored.save(changes); if (canProve(changes)) void look() },
    async restore(data) { await stored.restore(data); void look(true) },
  }), [stored, look])

  return { repository, reached, clear: useCallback(() => setReached([]), []) }
}
