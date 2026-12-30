import { addDays, daysUntil, weekdayOf, weekOf, type IsoDate } from '../dates'
import { fridgeDaysOf, isDraft, minutesOf, type FoodsById, type Food, type Recipe } from './food'
import { inDayOrder, isBegun, type FoodEntry, type PlannedMeal, type RecipesById } from './meals'

const SATURDAY = 6
export type Keep = 'fridge' | 'freezer'
export type Batch = { recipe: Recipe; portions: number; meals: { meal: PlannedMeal; keep: Keep; thawOn: IsoDate | null }[] }
export type PrepPlan = {
  batches: Batch[] // in the order to cook them
  together: { food: Food; quantity: number; recipes: string[] }[] // wash and cut once
  fresh: PlannedMeal[] // these would not keep, so they are made on their day
}

/**
 * What to cook in one go before the week. A portion goes to the fridge if it is eaten in time, otherwise to the freezer.
 * A recipe that does neither well is left for its own day. So is a weekend meal, because there is time to cook then,
 * unless the same recipe is on the stove anyway.
 */
export function prepPlan(meals: PlannedMeal[], log: FoodEntry[], recipes: RecipesById, foods: FoodsById, cookOn: IsoDate): PrepPlan {
  const batches = new Map<string, Batch>()
  const fresh: PlannedMeal[] = []
  const eaten = new Set(log.map((entry) => entry.mealId))
  const ahead = inDayOrder(meals).filter((m) => m.date > cookOn && m.date <= addDays(cookOn, 7) && !eaten.has(m.id))
  const isWeekend = (meal: PlannedMeal) => weekdayOf(meal.date) >= SATURDAY
  for (const meal of [...ahead.filter((m) => !isWeekend(m)), ...ahead.filter(isWeekend)]) {
    const parts = meal.parts.map((part) => ({ ...part, recipe: recipes.get(part.recipeId) }))
    // A meal is prepared whole or not at all, so its ingredients leave the cupboard once.
    const keeps = parts.map(({ recipe }) => (recipe && !isDraft(recipe) && recipe.mealPrep ? keepOf(recipe, daysUntil(meal.date, cookOn)) : null))
    const canWait = isWeekend(meal) && !isBegun(meal) && !parts.every((part) => batches.has(part.recipeId))
    if (parts.length === 0 || keeps.includes(null) || canWait) {
      fresh.push(meal)
      continue
    }
    parts.forEach(({ recipe, portions }, i) => {
      const batch = batches.get(recipe!.id) ?? { recipe: recipe!, portions: 0, meals: [] }
      batch.portions += portions
      batch.meals.push({ meal, keep: keeps[i]!, thawOn: keeps[i] === 'freezer' ? addDays(meal.date, -1) : null })
      batches.set(recipe!.id, batch)
    })
  }
  // What takes longest on the stove or in the oven goes first, and cooks while you do the rest.
  const ordered = [...batches.values()].sort((a, b) => (b.recipe.cookMinutes ?? 0) - (a.recipe.cookMinutes ?? 0) || (minutesOf(b.recipe) ?? 0) - (minutesOf(a.recipe) ?? 0))
  return { batches: ordered, together: sharedFoods(ordered, foods), fresh: inDayOrder(fresh) }
}

/** The cooking day to begin with: this Sunday or, while something of last Sunday still waits to be eaten or finished, that one. */
export function cookDayOf(today: IsoDate, meals: PlannedMeal[], log: FoodEntry[]): IsoDate {
  const sunday = weekOf(today)[6]!
  const waits = today < sunday && meals.some((meal) => meal.date >= today && meal.date <= sunday && isBegun(meal) && !log.some((entry) => entry.mealId === meal.id))
  return waits ? addDays(sunday, -7) : sunday
}

/** Where a cooked recipe waits for its day, or null when it would not last. */
export function keepOf(recipe: Recipe, days: number): Keep | null {
  if (days <= fridgeDaysOf(recipe)) return 'fridge'
  return recipe.freezerMonths ? 'freezer' : null
}

function sharedFoods(batches: Batch[], foods: FoodsById): PrepPlan['together'] {
  const uses = new Map<string, { quantity: number; recipes: string[] }>()
  for (const { recipe, portions } of batches) {
    for (const { foodId, quantity } of recipe.ingredients) {
      const use = uses.get(foodId) ?? { quantity: 0, recipes: [] }
      uses.set(foodId, { quantity: use.quantity + (quantity * portions) / recipe.servings, recipes: [...use.recipes, recipe.name] })
    }
  }
  return [...uses].flatMap(([id, use]) => {
    const food = foods.get(id)
    return food && food.aisle === 'fruit and vegetables' && use.recipes.length > 1 ? [{ food, ...use }] : []
  })
}

