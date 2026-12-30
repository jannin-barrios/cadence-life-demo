import { useState } from 'react'
import { formatDate, type IsoDate } from '../../domain/dates'
import type { Changes } from '../../data/Repository'
import { isDraft, mentions, type Recipe, type Slot } from '../../domain/food/food'
import { planMeal, type PlannedMeal } from '../../domain/food/meals'
import { acceptAll, plateName } from '../../domain/food/suggest'
import { Dialog } from '../Dialog'
import type { Kitchen } from './useFood'

const FROM = ['Favourites', 'All recipes', 'My own'] as const
type Props = { kitchen: Kitchen; date: IsoDate; slot: Slot; replaces?: PlannedMeal; onClose: () => void; onSave: (changes: Changes) => Promise<string | null> }

/** Chooses the meal yourself: a favourite, any recipe, several parts of a plate, or only a name. */
export function PickMealDialog({ kitchen, date, slot, replaces, onClose, onSave }: Props) {
  const all = [...kitchen.recipes, ...kitchen.ideas.recipes]
  const [from, setFrom] = useState<(typeof FROM)[number]>(all.some((r) => r.favourite) ? 'Favourites' : 'All recipes')
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<Recipe[]>([])
  const [name, setName] = useState('')

  // What belongs to this meal first, then the rest: nobody forbids soup for breakfast.
  const shown = all.filter((r) => (from === 'All recipes' || r.favourite) && (search.trim() === '' || mentions(r.name, [search])))
    .sort((a, b) => Number(b.slots.includes(slot)) - Number(a.slots.includes(slot)) || Number(b.ideaKey === null) - Number(a.ideaKey === null) || a.name.localeCompare(b.name))
  const toggle = (recipe: Recipe) => setPicked(picked.includes(recipe) ? picked.filter((r) => r !== recipe) : [...picked, recipe])

  return (
    <Dialog
      title={`Choose ${slot}`}
      submitLabel="Add to the plan"
      onClose={onClose}
      onSubmit={async () => {
        const parts = from === 'My own' ? [] : picked
        if (from !== 'My own' && parts.length === 0) throw new Error('Choose at least one.')
        const meal = planMeal({ date, slot, name: from === 'My own' ? name : plateName(parts), parts: parts.map((r) => ({ recipeId: r.id, portions: 1 })) }, replaces)
        return onSave(acceptAll([{ proposal: { parts }, meal }], kitchen, kitchen.ideas))
      }}
    >
      <p>{formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <div className="switch" role="group" aria-label="Choose from">
        {FROM.map((option) => <button key={option} type="button" aria-pressed={option === from} onClick={() => setFrom(option)}>{option}</button>)}
      </div>
      {from === 'My own' ? (
        <>
          <label>What<input value={name} onChange={(e) => setName(e.target.value)} maxLength={300} required autoComplete="off" placeholder="Dinner with friends" /></label>
          <p className="hint">Only a name, so nothing is added to the shopping list. To plan its ingredients, add it in Recipes first.</p>
        </>
      ) : (
        <>
          {from === 'All recipes' && <label>Search<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" /></label>}
          <p className="hint">Choose one, or several parts to build a plate.</p>
          {shown.length === 0 && <p>{from === 'Favourites' ? 'No favourites yet. Open a recipe and mark it.' : 'Nothing has that name.'}</p>}
          <ul className="pick-list">
            {shown.map((recipe) => (
              <li key={recipe.id}>
                <label className="tick">
                  <input type="checkbox" checked={picked.includes(recipe)} onChange={() => toggle(recipe)} />
                  <span>{recipe.name}<small>{[recipe.kind === 'component' ? 'Part of a plate' : null, isDraft(recipe) ? 'No ingredients yet' : null, all.indexOf(recipe) >= kitchen.recipes.length ? 'Idea from Cadence' : null].filter(Boolean).join(', ')}</small></span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  )
}
