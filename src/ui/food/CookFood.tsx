import { useState } from 'react'
import { formatDate, formatMinutes, type IsoDate } from '../../domain/dates'
import { formatQuantity, FRIDGE_DAYS } from '../../domain/food/food'
import { cookDayOf, prepPlan, type Batch } from '../../domain/food/prep'
import { Icon } from '../Icon'
import { Method } from './MealDialog'
import { cookPart, isPartCooked, uncookPart } from '../../domain/food/meals'
import { useTaps } from '../useOnce'
import { now, quantityText, type FoodStoreView, type Kitchen } from './useFood'

const weekday = (date: IsoDate) => formatDate(date, { weekday: 'long' })
const portionsText = (n: number) => `${Math.round(n * 100) / 100} ${n === 1 ? 'portion' : 'portions'}`

/** The big cooking session, usually on Sunday: what, in which order, and where each portion waits. */
export function CookFood({ food, kitchen, today, onPlan }: { food: FoodStoreView; kitchen: Kitchen; today: IsoDate; onPlan: () => void }) {
  const [cookOn, setCookOn] = useState(() => cookDayOf(today, kitchen.plannedMeals, kitchen.foodLog))
  const tap = useTaps()
  const { batches, together, fresh } = prepPlan(kitchen.plannedMeals, kitchen.foodLog, kitchen.recipesById, kitchen.foodsById, cookOn)
  const isCooked = (batch: Batch) => batch.meals.every(({ meal }) => isPartCooked(meal, batch.recipe.id))

  /** Each part is written down as you finish it, and what it took leaves the cupboard then. */
  const toggle = ({ recipe, meals }: Batch, wasCooked: boolean) => food.save({
    plannedMeals: meals.map(({ meal }) => (wasCooked ? uncookPart(meal, recipe.id, kitchen.recipesById) : cookPart(meal, recipe.id, kitchen.foodLog, kitchen.recipesById, now()))),
  })
  const onTheDay = fresh.filter((meal) => meal.slot === 'lunch' || meal.slot === 'dinner') // nobody needs a list of every toast
  const waiting = (keep: 'fridge' | 'freezer') => batches.flatMap((batch) => batch.meals.filter((m) => m.keep === keep).map((m) => ({ ...m, recipe: batch.recipe }))).sort((a, b) => a.meal.date.localeCompare(b.meal.date))
  const minutes = batches.reduce((sum, { recipe }) => sum + (recipe.prepMinutes ?? 0), 0) + Math.max(0, ...batches.map(({ recipe }) => recipe.cookMinutes ?? 0))

  return (
    <main className="wide food-cook">
      <section className="cook-top">
        <h2>Cook on {weekday(cookOn)}</h2>
        <p className="hint">{batches.length === 0 ? 'For the seven days after it.' : `${batches.length} ${batches.length === 1 ? 'thing' : 'things'} to cook, from about ${formatMinutes(minutes)} if they overlap.`}</p>
        <label className="cook-date">Day<input type="date" value={cookOn} onChange={(e) => { if (e.target.value) setCookOn(e.target.value) }} /></label>
      </section>

      {batches.length === 0 && (
        <div className="panel empty">
          <Icon name="food" />
          <h2>Nothing to cook ahead</h2>
          <p>Approve meals for the week after {weekday(cookOn)}, and the ones that keep well will be here.</p>
          <button className="primary" onClick={onPlan}>Plan the week</button>
        </div>
      )}

      {batches.length > 0 && (
        <div className="cook-order">
          {together.length > 0 && (
            <section>
              <h2>First, wash and cut</h2>
              <ul className="panel rows">
                {together.map(({ food: item, quantity, recipes }) => <li key={item.id}><span><strong>{item.name}</strong><small>For {recipes.map((r) => r.toLowerCase()).join(' and ')}</small></span><strong>{formatQuantity(item.unit === 'piece' ? Math.ceil(quantity) : quantity, item.unit)}</strong></li>)}
              </ul>
            </section>
          )}
          <section>
            <h2>Then cook, longest first</h2>
            <ol className="panel dishes numbered">
              {batches.map((batch) => (
                <li key={batch.recipe.id} className={isCooked(batch) ? 'dish completed' : 'dish open'}>
                  <div className="dish-name">
                    <strong>{batch.recipe.name}</strong>
                    <small>{portionsText(batch.portions)}{batch.recipe.cookMinutes ? `, ${formatMinutes(batch.recipe.cookMinutes)} on the heat` : ', no cooking'}</small>
                    <details className="fold">
                      <summary>Ingredients and steps</summary>
                      <p>For {portionsText(batch.portions)}: {batch.recipe.ingredients.flatMap(({ foodId, quantity }) => {
                        const item = kitchen.foodsById.get(foodId)
                        return item ? [quantityText(item, (quantity * batch.portions) / batch.recipe.servings)] : []
                      }).join(', ')}.</p>
                      <Method recipe={batch.recipe} kitchen={kitchen} />
                    </details>
                  </div>
                  <button className="check" aria-label={isCooked(batch) ? `Undo ${batch.recipe.name}` : `Cooked ${batch.recipe.name}`} onClick={() => tap(batch.recipe.id, () => toggle(batch, isCooked(batch)))}><i>{isCooked(batch) && <Icon name="check" />}</i></button>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}

      {batches.length > 0 && (
        <div className="cook-keep">
          {(['fridge', 'freezer'] as const).map((keep) => waiting(keep).length > 0 && (
            <section key={keep}>
              <h2>{keep === 'fridge' ? 'Into the fridge' : 'Into the freezer'}</h2>
              <ul className="panel rows">
                {waiting(keep).map(({ meal, recipe, thawOn }) => (
                  <li key={`${meal.id} ${recipe.id}`}><span><strong>{recipe.name}</strong><small>{weekday(meal.date)}'s {meal.slot}{thawOn && `. Move it to the fridge on ${weekday(thawOn)}`}</small></span></li>
                ))}
              </ul>
            </section>
          ))}
          {onTheDay.length > 0 && (
            <section>
              <h2>Make on the day</h2>
              <ul className="panel rows">
                {onTheDay.map((meal) => <li key={meal.id}><span><strong>{meal.name}</strong><small>{weekday(meal.date)}'s {meal.slot}</small></span></li>)}
              </ul>
            </section>
          )}
          <section className="panel safe">
            <h2>Keep it safe</h2>
            <ul>
              <li>Cool in small, shallow boxes and chill within 1 to 2 hours. Rice, within 1 hour.</li>
              <li>In the fridge, eat within {FRIDGE_DAYS} days, and rice within 1 day. That is why the rest is frozen.</li>
              <li>Thaw in the fridge and eat within 24 hours.</li>
              <li>Reheat once, until steaming hot all the way through.</li>
            </ul>
            <p className="hint">Advice of the Food Standards Agency, United Kingdom. If a label says less time, follow the label.</p>
          </section>
        </div>
      )}
    </main>
  )
}
