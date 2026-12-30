import { useState } from 'react'
import { formatDate, type IsoDate } from '../../domain/dates'
import type { Changes } from '../../data/Repository'
import { formatQuantity, isDraft, type Ingredient, type Recipe, type Slot } from '../../domain/food/food'
import { ingredientsOf, isBegun, nutritionOfMeal, planMeal, usedAt, useOfPart, type PlannedMeal } from '../../domain/food/meals'
import { costToCook, type Cost } from '../../domain/food/shopping'
import { acceptAll, type Proposal } from '../../domain/food/suggest'
import { formatMoney } from '../../domain/money'
import { Dialog } from '../Dialog'
import { nutritionText, type Kitchen } from './useFood'

type Props = {
  kitchen: Kitchen
  date: IsoDate
  slot: Slot
  meal?: PlannedMeal // one you approved…
  proposal?: Proposal // …or one that is only suggested
  onClose: () => void
  onSave: (changes: Changes) => Promise<string | null>
  onRemove?: () => Promise<string | null>
  onChooseAnother?: () => void
}

const typed = (text: string) => Number(text.replace(',', '.'))
const shownQuantity = (quantity: number) => String(Math.round(quantity * 100) / 100)

/** One meal of the plan: how much of it, and which ingredients. Changes here belong to this meal, not to the recipe. */
export function MealDialog({ kitchen, date, slot, meal, proposal, onClose, onSave, onRemove, onChooseAnother }: Props) {
  const start: Pick<PlannedMeal, 'parts' | 'changes'> = meal ?? { parts: proposal!.parts.map((recipe) => ({ recipeId: recipe.id, portions: 1 })), changes: [] as Ingredient[] }
  const [portions, setPortions] = useState(start.parts.map((part) => String(part.portions)))
  /** Only what you typed. Everything else follows the recipe. */
  const [changed, setChanged] = useState<Record<string, string>>(Object.fromEntries(start.changes.map((c) => [c.foodId, shownQuantity(c.quantity)])))

  const typedNow = JSON.stringify([portions, changed])
  const [typedFirst] = useState(typedNow)
  const isUntouched = typedNow === typedFirst

  const parts = start.parts.map((part, i) => ({ ...part, portions: typed(portions[i]!) || 0 }))
  const fromRecipes = ingredientsOf({ parts, changes: [] }, kitchen.recipesById)
  const listed = [...new Set([...fromRecipes.map((i) => i.foodId), ...start.changes.map((c) => c.foodId)])]
  const changes = Object.entries(changed).filter(([, text]) => text.trim() !== '' && typed(text) >= 0).map(([foodId, text]) => ({ foodId, quantity: typed(text) }))
  const now = { parts, changes }
  const recipes = parts.flatMap(({ recipeId }) => kitchen.recipesById.get(recipeId) ?? [])
  const cost = costToCook(ingredientsOf(now, kitchen.recipesById), kitchen.foodsById, kitchen.stock, kitchen.shoppingItems)

  return (
    <Dialog
      title={meal?.name ?? proposal!.name}
      submitLabel={meal ? 'Save' : 'Accept'}
      onClose={onClose}
      danger={onRemove ? { label: 'Remove', confirm: meal && (isBegun(meal) || usedAt(meal, kitchen.foodLog) !== null) ? 'Remove? What it used stays used.' : 'Remove from the plan?', run: onRemove } : undefined}
      onSubmit={async () => {
        // If you correct a meal that was already used, that is what it used. Otherwise what was written then stays.
        const used = isUntouched ? meal?.used ?? null : meal && usedAt(meal, kitchen.foodLog) !== null ? ingredientsOf(now, kitchen.recipesById) : null
        const corrected = isUntouched ? now : { ...now, parts: parts.map((part) => (part.cooked ? { ...part, cooked: { ...part.cooked, used: useOfPart(now, part.recipeId, kitchen.recipesById) } } : part)) }
        const saved = planMeal({ date, slot, name: meal?.name ?? proposal!.name, ...corrected }, meal)
        return onSave(acceptAll([{ proposal: { parts: recipes }, meal: { ...saved, cookedAt: meal?.cookedAt ?? null, used } }], kitchen, kitchen.ideas))
      }}
    >
      <p><span className="capital">{slot}</span>, {formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      {parts.length === 0 && listed.length === 0 && <p className="hint">Only a name, so it is not in the shopping list.</p>}
      {parts.map((part, i) => {
        const recipe = kitchen.recipesById.get(part.recipeId)
        if (!recipe) return null
        return (
          <label key={part.recipeId} className="beside">
            <span>{parts.length > 1 ? recipe.name : 'Portions for you'}{isDraft(recipe) && <small>No ingredients yet, so it is not in the shopping list.</small>}</span>
            <input type="number" inputMode="decimal" min="0.25" max="20" step="0.25" required aria-label={parts.length > 1 ? `Portions of ${recipe.name}` : undefined} value={portions[i]} onChange={(e) => {
              setPortions(portions.map((p, at) => (at === i ? e.target.value : p)))
              setChanged({}) // other portions mean other amounts, so your changes start again
            }} />
          </label>
        )
      })}
      <p className="hint" aria-live="polite">{nutritionText(nutritionOfMeal(now, kitchen.recipesById, kitchen.foodsById))}. {listed.length > 0 && costText(cost)}</p>
      {listed.length > 0 && (
        <details className="fold" open={changes.length > 0}>
          <summary>Change the ingredients</summary>
          <p className="hint">Only for this meal. Write 0 to leave one out.</p>
          {listed.map((foodId) => {
            const food = kitchen.foodsById.get(foodId)
            if (!food) return null
            const usual = fromRecipes.find((i) => i.foodId === foodId)?.quantity ?? 0
            return (
              <label key={foodId} className="beside">
                <span>{food.name}{food.unit !== 'piece' && `, ${food.unit}`}</span>
                <input inputMode="decimal" value={changed[foodId] ?? shownQuantity(usual)} onChange={(e) => setChanged({ ...changed, [foodId]: e.target.value })} />
              </label>
            )
          })}
        </details>
      )}
      {recipes.filter((recipe) => recipe.steps.length > 0).map((recipe) => (
        <details key={recipe.id} className="fold">
          <summary>How to make {recipes.length > 1 ? recipe.name.toLowerCase() : 'it'}</summary>
          <Method recipe={recipe} kitchen={kitchen} />
        </details>
      ))}
      {onChooseAnother && <button type="button" className="link" onClick={onChooseAnother}>Choose a different meal</button>}
    </Dialog>
  )
}

/** The cost at the shop, where things come in whole packs. What a recipe does not use stays at home for another meal. */
export const costText = ({ amount, unknown }: Cost) =>
  amount === 0 ? (unknown === 0 ? 'You have everything at home.' : 'No prices yet.')
    : `To buy: about ${formatMoney(amount, 'EUR')}, in whole packs${unknown > 0 ? `, without ${unknown} ${unknown === 1 ? 'thing that has' : 'things that have'} no price` : ''}.`

/** Ingredients and steps, for all the servings of the recipe. */
export function Method({ recipe, kitchen }: { recipe: Recipe; kitchen: Kitchen }) {
  return (
    <div className="method">
      <p className="hint">For {recipe.servings} {recipe.servings === 1 ? 'serving' : 'servings'}</p>
      <ul>
        {recipe.ingredients.map(({ foodId, quantity }) => {
          const food = kitchen.foodsById.get(foodId)
          return <li key={foodId}><span>{food?.name ?? 'Deleted ingredient'}</span><strong>{food ? formatQuantity(quantity, food.unit) : ''}</strong></li>
        })}
      </ul>
      {recipe.note && <p className="hint">{recipe.note}</p>}
      <ol>{recipe.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
    </div>
  )
}
