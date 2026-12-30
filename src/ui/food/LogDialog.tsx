import { useState } from 'react'
import { type IsoDate } from '../../domain/dates'
import type { Changes } from '../../data/Repository'
import { countStock, formatQuantity, nutritionPerServing, SLOTS, type Photo, type Slot } from '../../domain/food/food'
import { editEntry, ingredientsOf, logFood, nutritionOfMeal, takeOut, type EntryInput, type FoodEntry } from '../../domain/food/meals'
import { twinOf } from '../../domain/sameOne'
import { Dialog, readForm } from '../Dialog'
import { useOnce, useSure } from '../useOnce'
import { useNow } from '../useToday'
import { PhotoField } from './PhotoField'
import { SAME_FOOD } from './QuickFoodDialog'
import { type Kitchen } from './useFood'

type Props = {
  kitchen: Kitchen
  entry: FoodEntry | null // null adds a new one
  day: IsoDate
  today: IsoDate
  slot?: Slot
  /** Every record that is stored now. */
  latest: () => Promise<FoodEntry[]>
  onClose: () => void
  onSave: (changes: Changes) => Promise<string | null>
  onDelete: (entry: FoodEntry) => Promise<string | null>
}

const slotAt = (time: string): Slot => (time < '11:00' ? 'breakfast' : time < '16:00' ? 'lunch' : time < '19:00' ? 'snack' : 'dinner')
const numberText = (value: number | null) => (value === null ? '' : String(Math.round(value)))

/** Writes down what you ate: a planned meal, one of your recipes, or anything else in your own words. */
export function LogDialog({ kitchen, entry, day, today, slot, latest, onClose, onSave, onDelete }: Props) {
  const once = useOnce()
  const isSure = useSure()
  const time = useNow()
  const [chosenSlot, setSlot] = useState<Slot>(entry?.slot ?? slot ?? slotAt(time))
  const [name, setName] = useState(entry?.name ?? '')
  const [kcal, setKcal] = useState(numberText(entry?.kcal ?? null))
  const [protein, setProtein] = useState(numberText(entry?.protein ?? null))
  const [from, setFrom] = useState('') // "meal …" or "recipe …": what filled in the fields
  const [portions, setPortions] = useState('1')
  const [photo, setPhoto] = useState<Photo | null | undefined>(undefined)

  const [takes, setTakes] = useState<boolean | null>(null) // null follows what is at home

  const waiting = entry ? [] : kitchen.plannedMeals.filter((meal) => meal.date === day && !kitchen.foodLog.some((e) => e.mealId === meal.id))
  const recipes = [...kitchen.recipes].sort((a, b) => Number(b.favourite) - Number(a.favourite) || a.name.localeCompare(b.name))

  // A recipe that was not planned also comes from the cupboard, unless it was cooked before.
  const eatenRecipe = from.startsWith('recipe ') ? from.slice(7) : null
  const uses = eatenRecipe === null ? [] : ingredientsOf({ parts: [{ recipeId: eatenRecipe, portions: Number(portions.replace(',', '.')) || 0 }], changes: [] }, kitchen.recipesById).filter((i) => kitchen.stock.has(i.foodId))
  const isTaken = takes ?? (uses.length > 0 && uses.every((i) => kitchen.stock.get(i.foodId)! >= i.quantity))

  function fill(source: string, amount = '1') {
    setFrom(source)
    setPortions(amount)
    const [kind, id] = source.split(' ')
    const meal = kind === 'meal' ? waiting.find((m) => m.id === id) : undefined
    const recipe = kind === 'recipe' ? recipes.find((r) => r.id === id) : undefined
    const each = meal ? nutritionOfMeal(meal, kitchen.recipesById, kitchen.foodsById) : recipe ? nutritionPerServing(recipe, kitchen.foodsById) : null
    if (!each) return
    const times = Number(amount.replace(',', '.')) || 0
    setName((meal ?? recipe)!.name)
    if (meal) setSlot(meal.slot)
    setKcal(numberText(each.kcal === null ? null : each.kcal * times))
    setProtein(numberText(each.protein === null ? null : each.protein * times))
  }

  return (
    <Dialog
      title={entry ? 'Edit what you ate' : 'What did you eat?'}
      onClose={onClose}
      danger={entry ? { label: 'Delete', confirm: 'Delete for good?', run: () => onDelete(entry) } : undefined}
      onSubmit={async (form) => {
        const { text } = readForm(form)
        const whole = (typed: string) => (typed.trim() === '' ? null : Number(typed))
        const input: EntryInput = {
          name, slot: chosenSlot, date: text('date'), note: text('note'), kcal: whole(kcal), protein: whole(protein),
          mealId: entry ? entry.mealId : from.startsWith('meal ') ? from.slice(5) : null,
          photoId: photo ? photo.id : photo === null ? null : entry?.photoId ?? null,
        }
        if (entry) return onSave({ ...(photo ? { photos: [photo] } : {}), foodLog: [editEntry(entry, input)] })
        const eaten = entry ? undefined : waiting.find((meal) => meal.id === input.mealId)
        const written = logFood(input, once.at())
        const stored = await latest()
        const { id } = once.as({ ...written, photoId: null }, 'food', stored) // a photo has a new name on every try
        const added = { ...written, id }
        const question = twinOf(stored, added, SAME_FOOD) && isSure(`${added.name} ${added.kcal} ${added.slot} ${added.date}`, 'You already wrote this moments ago. If you had it again, press Save again.')
        if (question) return question
        // An earlier try may have been saved without an answer. Then the cupboard was already told.
        const foods = isTaken && !stored.some((e) => e.id === added.id) ? uses.map((i) => countStock(kitchen.foodsById.get(i.foodId)!, Math.max(0, kitchen.stock.get(i.foodId)! - i.quantity), once.at())) : []
        return onSave({ foods, ...(photo ? { photos: [photo] } : {}), ...(eaten ? { plannedMeals: [takeOut(eaten, kitchen.foodLog, kitchen.recipesById)] } : {}), foodLog: [added] })
      }}
    >
      {waiting.length > 0 && (
        <fieldset className="chips">
          <legend>Planned for this day</legend>
          {waiting.map((meal) => <label key={meal.id}><input type="radio" name="planned" checked={from === `meal ${meal.id}`} onChange={() => fill(`meal ${meal.id}`)} />{meal.name}</label>)}
        </fieldset>
      )}
      <label>What<input name="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={300} autoComplete="off" placeholder="Lentils with rice, and an orange" /></label>
      {!entry && recipes.length > 0 && (
        <div className="row">
          <label>From your recipes<select value={from.startsWith('recipe ') ? from : ''} onChange={(e) => fill(e.target.value)}><option value="">None</option>{recipes.map((r) => <option key={r.id} value={`recipe ${r.id}`}>{r.name}</option>)}</select></label>
          {from !== '' && <label className="narrow">Portions<input type="number" inputMode="decimal" min="0.25" max="20" step="0.25" value={portions} onChange={(e) => fill(from, e.target.value)} /></label>}
        </div>
      )}
      {uses.length > 0 && (
        <>
          <label className="tick"><input type="checkbox" checked={isTaken} onChange={(e) => setTakes(e.target.checked)} />Take its ingredients from the cupboard</label>
          <p className="hint">{uses.map((i) => { const food = kitchen.foodsById.get(i.foodId)!; return `${food.name}, ${formatQuantity(i.quantity, food.unit)}` }).join('. ')}. Leave it out for something that you had cooked before.</p>
        </>
      )}
      <fieldset className="chips">
        <legend>Meal</legend>
        {SLOTS.map((s) => <label key={s}><input type="radio" name="slot" checked={s === chosenSlot} onChange={() => setSlot(s)} />{s}</label>)}
      </fieldset>
      <div className="row">
        <label>Calories<input type="number" inputMode="numeric" min="0" max="20000" step="1" value={kcal} onChange={(e) => setKcal(e.target.value)} /></label>
        <label>Protein, g<input type="number" inputMode="numeric" min="0" max="2000" step="1" value={protein} onChange={(e) => setProtein(e.target.value)} /></label>
      </div>
      <p className="hint">Leave them empty if you do not know. The day will say that a record has no calories.</p>
      <label>Date<input name="date" type="date" defaultValue={entry?.date ?? (day > today ? today : day)} max={today} required /></label>
      <PhotoField hasPhoto={Boolean(entry?.photoId)} photo={photo} onChange={setPhoto} />
      <label>Note (optional)<textarea name="note" rows={2} defaultValue={entry?.note} /></label>
    </Dialog>
  )
}
