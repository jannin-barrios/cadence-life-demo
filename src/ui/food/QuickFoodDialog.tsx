import type { Changes } from '../../data/Repository'
import type { IsoDate } from '../../domain/dates'
import { SLOTS, type Slot } from '../../domain/food/food'
import { logPackaged, type FoodEntry, type KcalSource } from '../../domain/food/meals'
import { twinOf } from '../../domain/sameOne'
import { Dialog, readForm } from '../Dialog'
import { useOnce, useSure } from '../useOnce'

/** What makes two records say the same. */
export const SAME_FOOD = ['date', 'slot', 'name', 'kcal'] as const satisfies (keyof FoodEntry)[] as (keyof FoodEntry)[]

/** Three things and it is written down: what, how many calories, and where you read them. */
export function QuickFoodDialog({ day, latest, onClose, onSave }: { day: IsoDate; latest: () => Promise<FoodEntry[]>; onClose: () => void; onSave: (changes: Changes) => Promise<string | null> }) {
  const once = useOnce()
  const isSure = useSure()
  return (
    <Dialog
      title="Packaged food or snack"
      onClose={onClose}
      onSubmit={async (form) => {
        const { text, numberOrNull } = readForm(form)
        const written = logPackaged({ name: text('name'), kcal: numberOrNull('kcal'), source: text('source') as KcalSource, slot: text('slot') as Slot, date: day }, once.at())
        const stored = await latest()
        const entry = once.as(written, 'food', stored)
        return (twinOf(stored, entry, SAME_FOOD) && isSure(`${entry.name} ${entry.kcal}`, 'You already wrote this moments ago. If you had another one, press Save again.')) ?? onSave({ foodLog: [entry] })
      }}
    >
      <label>What<input name="name" required maxLength={300} autoComplete="off" autoFocus placeholder="Cereal bar" /></label>
      <label>Calories in what you ate<input name="kcal" type="number" inputMode="numeric" min="0" max="20000" step="1" required /></label>
      <p className="hint">Labels give them for 100 g, and often for one portion too. Write the ones for the amount that you had.</p>
      <fieldset className="chips plain">
        <legend>Where you read them</legend>
        <label><input type="radio" name="source" value="label" defaultChecked />Label</label>
        <label><input type="radio" name="source" value="bitepal" />BitePal</label>
      </fieldset>
      <fieldset className="chips">
        <legend>Meal</legend>
        {SLOTS.map((slot) => <label key={slot}><input type="radio" name="slot" value={slot} defaultChecked={slot === 'snack'} />{slot}</label>)}
      </fieldset>
    </Dialog>
  )
}
