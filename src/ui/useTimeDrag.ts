import { useEffect, useRef, useState, type PointerEvent as Press, type RefObject } from 'react'
import type { Activity } from '../domain/activity'
import type { IsoTime } from '../domain/dates'
import { toTime } from '../domain/days'
import { landing, minuteOf } from '../domain/timeline'

export type Drag = { activity: Activity; start: IsoTime }
const HOLD = 350 // ms. A finger holds first, so sliding still scrolls
const [SLIP, WANDER] = [5, 10] // pixels before a mouse drags, and before a finger is scrolling
const [EDGE, FASTEST] = [36, 6] // near the edge of what you see, the hours scroll by themselves

/** Slow at first, so a small move near the edge stays a small move. */
const speed = (inside: number) => Math.max(1, Math.round(Math.min(1, (inside / EDGE) ** 2) * FASTEST))

/** Drags something up or down in a column of hours. A click stays a click, Escape cancels, and nothing changes until you let go. */
export function useTimeDrag(scroller: RefObject<HTMLElement | null>, shown: { first: number; last: number }, onDrop?: (activity: Activity, start: IsoTime) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const stop = useRef<(() => void) | null>(null)
  const isOn = useRef(false)

  useEffect(() => {
    const grid = scroller.current!
    // It must be there before the finger comes down, or the phone would already be scrolling.
    const hold = (e: TouchEvent) => { if (isOn.current) e.preventDefault() }
    grid.addEventListener('touchmove', hold, { passive: false })
    return () => { grid.removeEventListener('touchmove', hold); stop.current?.() }
  }, [scroller])

  const grab = (activity: Activity) => (press: Press<HTMLElement>) => {
    if (!onDrop || press.button !== 0 || !press.isPrimary || stop.current) return
    const grid = scroller.current!
    const hour = parseFloat(getComputedStyle(grid).getPropertyValue('--hour'))
    const from = minuteOf(activity.plannedStart!)
    const [startX, startY, startTop, isMouse] = [press.clientX, press.clientY, grid.scrollTop, press.pointerType === 'mouse']
    let [y, at, frame] = [startY, from, 0]

    const follow = () => {
      const next = landing(from, ((y - startY + grid.scrollTop - startTop) / hour) * 60, activity.plannedMinutes ?? 0, shown)
      if (next === at) return
      at = next
      setDrag({ activity, start: toTime(at) })
    }
    const scroll = () => {
      const box = grid.getBoundingClientRect()
      const head = grid.querySelector<HTMLElement>('.day-head')?.offsetHeight ?? 0 // the names of the days stay over the hours
      const above = Math.max(box.top, 0) + head + EDGE - y
      const below = y - Math.min(box.bottom, innerHeight) + EDGE
      const push = y < startY && above > 0 ? -speed(above) : y > startY && below > 0 ? speed(below) : 0
      if (push !== 0) { grid.scrollTop += push; follow() }
      frame = requestAnimationFrame(scroll)
    }
    const begin = () => { isOn.current = true; setDrag({ activity, start: activity.plannedStart! }); frame = requestAnimationFrame(scroll) }
    const timer = isMouse ? undefined : setTimeout(begin, HOLD)

    const move = (e: PointerEvent) => {
      if (e.pointerId !== press.pointerId) return
      y = e.clientY
      const far = Math.hypot(e.clientX - startX, y - startY)
      if (!isOn.current && isMouse && far >= SLIP) begin()
      if (!isOn.current) { if (!isMouse && far > WANDER) end(); return }
      follow()
    }
    const drop = (e: PointerEvent) => {
      if (e.pointerId !== press.pointerId) return
      const dragged = isOn.current
      end()
      if (!dragged) return
      ignoreClick()
      if (at !== from) onDrop(activity, toTime(at))
    }
    const cancel = () => end()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && isOn.current) { e.preventDefault(); end(); window.addEventListener('pointerup', ignoreClick, { once: true }) } }
    const menu = (e: Event) => { if (!isMouse) e.preventDefault() } // a long press would open it
    const end = () => {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key)
      window.removeEventListener('contextmenu', menu)
      isOn.current = false
      stop.current = null
      setDrag(null)
    }
    stop.current = end
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key)
    window.addEventListener('contextmenu', menu)
  }
  return { drag, grab }
}

/** The click that follows a drag must not open what you dragged. */
function ignoreClick() {
  const ignore = (e: Event) => { e.stopPropagation(); e.preventDefault() }
  window.addEventListener('click', ignore, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', ignore, { capture: true }), 0)
}
