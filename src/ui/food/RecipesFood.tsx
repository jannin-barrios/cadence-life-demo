import { useState } from 'react'
import type { Repository } from '../../data/Repository'
import { formatMinutes } from '../../domain/dates'
import { fridgeDaysOf, isDraft, mentions, minutesOf, nutritionPerServing, type Food, type Recipe } from '../../domain/food/food'
import { costToCook, unitPrice } from '../../domain/food/shopping'
import { formatMoney } from '../../domain/money'
import { useSheet } from '../useSheet'
import { Cover } from './Cover'
import { pictureOf } from './drawings'
import { FoodDialog } from './FoodDialog'
import { costText, Method } from './MealDialog'
import { RecipeDialog } from './RecipeDialog'
import { kcalText, nutritionText, type FoodStoreView, type Kitchen } from './useFood'

const FILTERS = {
  all: { name: 'All', keeps: () => true },
  favourites: { name: 'Favourites', keeps: (r: Recipe) => r.favourite },
  meals: { name: 'Complete meals', keeps: (r: Recipe) => r.kind === 'meal' },
  parts: { name: 'Parts of a plate', keeps: (r: Recipe) => r.kind === 'component' },
  snacks: { name: 'Snacks', keeps: (r: Recipe) => r.kind === 'snack' || r.slots.includes('snack') },
  ahead: { name: 'Cook ahead', keeps: (r: Recipe) => r.mealPrep },
  drafts: { name: 'To complete', keeps: isDraft },
} as const
type Filter = keyof typeof FILTERS | 'ingredients'

type Props = { repository: Repository; food: FoodStoreView; kitchen: Kitchen; adding: boolean; onAdded: () => void }

/** Your recipes, Cadence's ideas, and the ingredients they are made of. */
export function RecipesFood({ repository, food, kitchen, adding, onAdded }: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState<{ read: Recipe } | { edit: Recipe } | { ingredient: Food | null } | null>(null)
  const matches = (recipe: Recipe) => filter !== 'ingredients' && FILTERS[filter].keeps(recipe) && (search.trim() === '' || mentions([recipe.name, ...recipe.styles, ...recipe.ingredients.map((i) => kitchen.foodsById.get(i.foodId)?.name)].join(' '), [search]))
  const own = kitchen.recipes.filter(matches).sort((a, b) => Number(b.favourite) - Number(a.favourite) || Number(isDraft(a)) - Number(isDraft(b)) || a.name.localeCompare(b.name))
  const ideas = kitchen.ideas.recipes.filter(matches)
  const foods = kitchen.foods.filter((f) => search.trim() === '' || mentions(f.name, [search])).sort((a, b) => a.name.localeCompare(b.name))
  const isIdea = (recipe: Recipe) => kitchen.ideas.recipes.includes(recipe)
  const keep = (recipe: Recipe, changes: Partial<Recipe> = {}) => {
    const used = new Set(recipe.ingredients.map((i) => i.foodId))
    return food.save({ foods: kitchen.ideas.foods.filter((f) => used.has(f.id)), recipes: [{ ...recipe, ...changes }] }) // an idea brings its ingredients
  }

  const card = (recipe: Recipe) => {
    const minutes = minutesOf(recipe)
    return (
      <li key={recipe.id}>
        <button className="recipe-card" onClick={() => setDialog({ read: recipe })}>
          <Cover repository={repository} picture={pictureOf(recipe, kitchen.foodsById)} />
          <span>
            <strong>{recipe.name}</strong>
            <small>{isDraft(recipe) ? 'To complete' : [minutes !== null && formatMinutes(minutes), kcalText(nutritionPerServing(recipe, kitchen.foodsById).kcal)].filter(Boolean).join(', ')}</small>
          </span>
          {recipe.favourite && <span className="favourite-mark"><span className="visually-hidden">Favourite</span></span>}
        </button>
      </li>
    )
  }

  return (
    <main className="wide food-recipes">
      <section aria-label="Find a recipe">
        <input type="search" aria-label="Search recipes and ingredients" placeholder="Search by name or ingredient" value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" />
        <div className="chips filters" role="group" aria-label="Show">
          {(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((key) => <button key={key} aria-pressed={key === filter} onClick={() => setFilter(key)}>{FILTERS[key].name}</button>)}
          <button aria-pressed={filter === 'ingredients'} onClick={() => setFilter('ingredients')}>Ingredients</button>
        </div>
      </section>

      {filter === 'ingredients' ? (
        <section>
          <h2>Ingredients<button className="link" onClick={() => setDialog({ ingredient: null })}>Add one</button></h2>
          {foods.length === 0 && <p className="hint">They appear here with the first recipe you add or accept.</p>}
          {foods.length > 0 && (
            <ul className="panel rows ingredient-list">
              {foods.map((item) => {
                const price = unitPrice(item, kitchen.shoppingItems)
                return (
                  <li key={item.id}>
                    <button className="line-name" onClick={() => setDialog({ ingredient: item })}><strong>{item.name}</strong><small>{item.kcal === null ? 'Calories not known' : `${Math.round(item.kcal)} kcal in 100 ${item.unit === 'ml' ? 'ml' : 'g'}`}{item.source && `, ${item.source}`}</small></button>
                    <span className="amount">{price === null ? 'No price' : `${formatMoney(Math.round(price * (item.packName ? item.pack! : item.unit === 'piece' ? 1 : 1000)), 'EUR')} / ${item.packName || (item.unit === 'piece' ? 'piece' : item.unit === 'g' ? 'kg' : 'l')}`}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ) : (
        <>
          <section>
            <h2>Yours<small>{own.length}</small></h2>
            {own.length === 0 && <p className="hint">{kitchen.recipes.length === 0 ? 'Add your own, or keep one of the ideas below.' : 'None of yours match.'}</p>}
            {own.length > 0 && <ul className="recipe-grid">{own.map(card)}</ul>}
          </section>
          {ideas.length > 0 && (
            <section>
              <h2>Ideas from Cadence<small>{ideas.length}</small></h2>
              <p className="hint">Written for this app. Calories come from Ciqual, the table of the French food agency Anses.</p>
              <ul className="recipe-grid">{ideas.map(card)}</ul>
            </section>
          )}
        </>
      )}

      {dialog && 'read' in dialog && (
        <RecipeSheet
          repository={repository} kitchen={kitchen} recipe={dialog.read} isIdea={isIdea(dialog.read)}
          onClose={() => setDialog((open) => (open && 'read' in open ? null : open))}
          onKeep={(changes) => keep(dialog.read, changes)}
          onEdit={() => setDialog({ edit: dialog.read })}
        />
      )}
      {(adding || (dialog && 'edit' in dialog)) && (
        <RecipeDialog repository={repository} kitchen={kitchen} recipe={dialog && 'edit' in dialog ? dialog.edit : null} onClose={() => { setDialog(null); onAdded() }} onSave={food.save} onDelete={food.removeRecipe} />
      )}
      {dialog && 'ingredient' in dialog && <FoodDialog kitchen={kitchen} food={dialog.ingredient} onClose={() => setDialog(null)} onSave={food.save} onDelete={(f) => food.save({ remove: { foods: [f] } })} />}
    </main>
  )
}

type SheetProps = { repository: Repository; kitchen: Kitchen; recipe: Recipe; isIdea: boolean; onClose: () => void; onKeep: (changes?: Partial<Recipe>) => Promise<string | null>; onEdit: () => void }

/** A recipe to read and cook from. */
function RecipeSheet({ repository, kitchen, recipe, isIdea, onClose, onKeep, onEdit }: SheetProps) {
  const { sheet, leave } = useSheet(onClose)
  const cost = costToCook(recipe.ingredients, kitchen.foodsById, kitchen.stock, kitchen.shoppingItems)
  const act = async (action: () => unknown) => { await action(); await leave() }
  const facts = [
    recipe.prepMinutes !== null && `${formatMinutes(recipe.prepMinutes)} to prepare`, recipe.cookMinutes ? `${formatMinutes(recipe.cookMinutes)} to cook` : null,
    recipe.mealPrep && 'good to cook ahead', recipe.office && 'good for the office',
  ].filter(Boolean).join(', ')
  return (
    <dialog {...sheet} className="recipe-sheet">
      <div className="sheet">
        <div className="sheet-fields stack">
          <Cover labelled repository={repository} picture={pictureOf(recipe, kitchen.foodsById)} />
          <h2 id="dialog-title">{recipe.name}</h2>
          {isDraft(recipe) ? <p>Only a name so far. Add its ingredients to see calories, plan it and shop for it.</p> : (
            <>
              <p>{nutritionText(nutritionPerServing(recipe, kitchen.foodsById))} in a serving.</p>
              <p className="hint">{facts && `${facts[0]!.toUpperCase()}${facts.slice(1)}. `}{costText(cost)}</p>
              <Method recipe={recipe} kitchen={kitchen} />
              <p className="hint">{storageText(recipe)}</p>
            </>
          )}
          {recipe.source && recipe.source !== 'Cadence' && <p className="hint source">From {recipe.source}</p>}
        </div>
        <div className="row end sheet-actions">
          <button className="light" onClick={() => void leave()}>Close</button>
          {isIdea
            ? <button className="primary" onClick={() => void act(() => onKeep())}>Keep it</button>
            : <><button className="light" onClick={async () => { await leave(); onEdit() }}>Edit</button><button className="primary" onClick={() => void act(() => onKeep({ favourite: !recipe.favourite }))}>{recipe.favourite ? 'Not a favourite' : 'Favourite'}</button></>}
        </div>
      </div>
    </dialog>
  )
}

function storageText(recipe: Recipe): string {
  const days = fridgeDaysOf(recipe)
  const fridge = days === 0 ? 'Eat it right away.' : `Up to ${days} ${days === 1 ? 'day' : 'days'} in the fridge.`
  const freezer = recipe.freezerMonths === null ? '' : recipe.freezerMonths === 0 ? ' It does not freeze well.' : ` Up to ${recipe.freezerMonths} ${recipe.freezerMonths === 1 ? 'month' : 'months'} in the freezer.`
  return fridge + freezer
}
