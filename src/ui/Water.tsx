import { useCallback, useState } from 'react'
import type { Repository } from '../data/Repository'
import { correctWater, drink } from '../data/water'
import { formatDate, type IsoDate } from '../domain/dates'
import { addWater, levelOn, litres, MOST_WATER, QUICK_ADDS, setWater, TARGETS, waterOn, type WaterDay } from '../domain/water'
import { Dialog, readForm } from './Dialog'
import { Icon } from './Icon'
import { Problem } from './Problem'
import { offerUndo } from './undo'
import { useStored } from './usePlan'
import './water.css'

/** What the list will be, worked out from what is shown by then, so two quick glasses show as two. */
const withDay = (make: (days: WaterDay[]) => WaterDay) => (days: WaterDay[]) => { const own = make(days); return [...days.filter((d) => d.date !== own.date), own] }

/** The water you wrote down. The card on Home and its line in the Daily Checklist read this same list, so they can never say two things. */
export function useWater(repository: Repository, today: IsoDate) {
  const stored = useStored(useCallback(() => repository.listWater(), [repository]))
  const [editing, setEditing] = useState<IsoDate | null>(null)
  return {
    ...stored,
    editing, edit: setEditing,
    add: (date: IsoDate, ml: number) => stored.change(async () => {
      await drink(repository, date, ml, today)
      offerUndo(`${ml} ml of water added`, () => drink(repository, date, -ml, today))
    }, undefined, withDay((days) => addWater(days, date, ml, today))),
    correct: (date: IsoDate, to: Pick<WaterDay, 'ml' | 'targetMl'>, seen: number) => stored.change(() => correctWater(repository, date, to, seen, today), undefined, withDay((days) => setWater(days, date, to.ml, to.targetMl, today))),
  }
}
export type Water = ReturnType<typeof useWater>

/** How it goes, in words. */
export const describeWater = ({ ml, targetMl }: Pick<WaterDay, 'ml' | 'targetMl'>) => `${litres(ml)} of ${litres(targetMl)}`

/** Today's water: how much, and one tap for a glass or a bottle. It lives on Home and nowhere else. */
export function TodaysWater({ water, today }: { water: Water; today: IsoDate }) {
  const { ml, targetMl, isReached } = levelOn(water.data ?? [], today)
  return (
    <section className={isReached ? 'tile water reached' : 'tile water'} aria-label="Today's Water">
      <h2><Icon name="water" />Today’s Water</h2>
      {water.data === null ? (water.error ? <Problem message={water.error} onReload={() => void water.reload()} /> : <p className="hint">Looking at your day…</p>) : (
        <>
          <p className="water-now">
            <strong className="figure" aria-live="polite">{litres(ml)}</strong>
            <span>of {litres(targetMl)}</span>
            <small>{isReached ? <><Icon name="check" />Target reached</> : `${litres(targetMl - ml)} to go`}</small>
          </p>
          <div className="water-level" role="progressbar" aria-label="Water today" aria-valuemin={0} aria-valuemax={targetMl} aria-valuenow={Math.min(ml, targetMl)} aria-valuetext={describeWater({ ml, targetMl })}>
            <i style={{ transform: `scaleX(${Math.min(1, ml / targetMl)})` }} />
          </div>
          <div className="water-adds">
            {/* Every tap is a glass, however quick. It shows at once and is saved behind it, and a slip has its Undo. */}
            {QUICK_ADDS.map((amount) => <button key={amount} className="water-add" aria-label={`Add ${amount} ml of water`} onClick={() => void water.add(today, amount)}><Icon name="add" />{amount} ml</button>)}
            <button className="light" aria-label="Correct today's water or its target" onClick={() => water.edit(today)}>Edit</button>
          </div>
          <Problem message={water.error} onReload={() => void water.reload()} />
        </>
      )}
    </section>
  )
}

/** The whole amount of a day and its target. For a slip, another size of glass, or a day you forgot. */
export function WaterDialog({ water, today }: { water: Water; today: IsoDate }) {
  const date = water.editing
  if (date === null || water.data === null) return null
  const { targetMl } = levelOn(water.data, date)
  const ml = waterOn(water.data, date)?.ml ?? 0
  return (
    <Dialog
      title={date === today ? 'Today’s water' : `Water on ${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}`}
      onClose={() => water.edit(null)}
      onSubmit={async (form) => {
        const { numberOrNull } = readForm(form)
        return water.correct(date, { ml: numberOrNull('ml') ?? 0, targetMl: numberOrNull('target') ?? targetMl }, ml)
      }}
    >
      <div className="row">
        <label>Amount, ml<input name="ml" type="number" inputMode="numeric" min={0} max={MOST_WATER} step={1} defaultValue={ml} autoComplete="off" /></label>
        <label>Daily target, ml<input name="target" type="number" inputMode="numeric" min={TARGETS[0]} max={TARGETS[1]} step={1} defaultValue={targetMl} required autoComplete="off" /></label>
      </div>
      <p className="hint">{date === today ? 'A new target is for today and the days after it. Earlier days keep theirs.' : 'This changes only that day.'}</p>
    </Dialog>
  )
}
