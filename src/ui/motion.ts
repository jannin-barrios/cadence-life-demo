import type { RefObject } from 'react'
import { flushSync } from 'react-dom'

const lessMotion = matchMedia('(prefers-reduced-motion: reduce)')

/**
 * Redraws the screen so that cards which change place glide to the new one.
 * Each card has its own `view-transition-name`. The timing is in styles.css.
 * Without support, with Reduce Motion, or behind an open sheet, the change is instant.
 */
export async function moveCards(redraw: () => void): Promise<void> {
  if (!document.startViewTransition || lessMotion.matches || document.querySelector('dialog[open]')) return redraw()
  const transition = document.startViewTransition(() => flushSync(redraw))
  // A second tap may cut the animation short. The screen is still redrawn, so that is not a problem.
  transition.ready.catch(() => {})
  transition.finished.catch(() => {})
  await transition.updateCallbackDone
}

/** Letters and digits only, because CSS does not accept every id as a name. */
export const cardName = (id: string) => `card-${id.replace(/\W/g, '')}`

/** Waits for the animations that the next redraw starts inside an element, and never for long. With Reduce Motion there are none. */
export async function finished(element: RefObject<HTMLElement | null>): Promise<void> {
  if (lessMotion.matches) return
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
  await wait(30) // time for the redraw
  const animations = element.current?.getAnimations({ subtree: true }) ?? []
  await Promise.race([Promise.allSettled(animations.map((animation) => animation.finished)), wait(600)])
}

/** After rescheduling, Nini's square travels from the activity to its new day in the week. */
export function sendSquare(from: DOMRect | null, date: string): void {
  const day = document.querySelector(`.week [data-date="${date}"]`)
  if (!from || !day || lessMotion.matches) return
  const to = day.getBoundingClientRect()
  if (to.top < 0 || from.top > innerHeight) return // it would fly to or from somewhere you cannot see
  const square = document.createElement('i')
  square.className = 'travelling'
  square.ariaHidden = 'true'
  document.body.append(square)
  square.animate(
    [
      { transform: `translate(${from.left + 20}px, ${from.top + 24}px)`, opacity: 0 },
      { opacity: 1, offset: 0.12 },
      { transform: `translate(${to.left + to.width / 2 - 7}px, ${to.bottom - 14}px) scale(0.4)`, opacity: 1 },
    ],
    { duration: 480, delay: 120, easing: 'cubic-bezier(0.76, 0, 0.24, 1)', fill: 'both' },
  ).finished.finally(() => square.remove())
}
