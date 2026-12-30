import type { IsoDate } from '../dates'
import type { Stamped } from '../stamp'
import { nutritionOf, nutritionPerServing, SLOTS, type FoodsById, type Ingredient, type Nutrition, type Recipe, type Slot } from './food'

/** `cooked` = this part is ready while the others are not: when, and what it took from the cupboard then. */
export type MealPart = { recipeId: string; portions: number; cooked?: { at: string; used: Ingredient[] } }

/** A meal you approved. It is a plan: what you really ate is a log entry. */
export type PlannedMeal = Stamped & {
  id: string
  date: IsoDate
  slot: Slot
  name: string
  parts: MealPart[] // one recipe, or several components. Empty = only a name.
  changes: Ingredient[] // ingredients you changed for this meal only, for all of it. 0 leaves one out.
  cookedAt: string | null
  /** What it really took from the cupboard, written down when it was cooked or eaten. Editing a recipe later does not change it. */
  used: Ingredient[] | null
}

/** What you ate. Its numbers are a snapshot: editing a recipe later does not rewrite your past. */
export type FoodEntry = Stamped & {
  id: string
  date: IsoDate
  slot: Slot
  mealId: string | null // the planned meal it was, if any
  name: string
  note: string
  kcal: number | null
  protein: number | null
  photoId: string | null
  recordedAt: string
}

export type RecipesById = ReadonlyMap<string, Recipe>

export function planMeal(input: Pick<PlannedMeal, 'date' | 'slot' | 'name' | 'parts'> & Partial<Pick<PlannedMeal, 'changes'>>, replaced?: PlannedMeal): PlannedMeal {
  const name = input.name.trim()
  if (name === '') throw new Error('Give the meal a name.')
  if (input.parts.some((part) => !(part.portions > 0 && part.portions <= 20))) throw new Error('Portions go from a half to 20.')
  return { changes: [], ...input, name, id: replaced?.id ?? crypto.randomUUID(), stamp: replaced?.stamp, cookedAt: null, used: null }
}

/** Everything one meal needs, with your changes applied. */
export function ingredientsOf(meal: Pick<PlannedMeal, 'parts' | 'changes'>, recipes: RecipesById): Ingredient[] {
  const total = new Map<string, number>()
  for (const { recipeId, portions } of meal.parts) {
    const recipe = recipes.get(recipeId)
    for (const { foodId, quantity } of recipe?.ingredients ?? []) total.set(foodId, (total.get(foodId) ?? 0) + (quantity * portions) / recipe!.servings)
  }
  for (const { foodId, quantity } of meal.changes) total.set(foodId, quantity)
  return [...total].filter(([, quantity]) => quantity > 0).map(([foodId, quantity]) => ({ foodId, quantity }))
}

export function nutritionOfMeal(meal: Pick<PlannedMeal, 'parts' | 'changes'>, recipes: RecipesById, foods: FoodsById): Nutrition {
  if (meal.changes.length > 0) return nutritionOf(ingredientsOf(meal, recipes), foods)
  const each = meal.parts.map(({ recipeId, portions }) => {
    const recipe = recipes.get(recipeId)
    const one = recipe ? nutritionPerServing(recipe, foods) : { kcal: null, protein: null }
    return { kcal: one.kcal === null ? null : one.kcal * portions, protein: one.protein === null ? null : one.protein * portions }
  })
  const sum = (field: keyof Nutrition) => (each.length === 0 || each.some((n) => n[field] === null) ? null : each.reduce((all, n) => all + n[field]!, 0))
  return { kcal: sum('kcal'), protein: sum('protein') }
}

export type EntryInput = Omit<FoodEntry, 'id' | 'stamp' | 'recordedAt'>
export const logFood = (input: EntryInput, now: string): FoodEntry => ({ ...cleanEntry(input), id: crypto.randomUUID(), recordedAt: now })
export const editEntry = (entry: FoodEntry, input: EntryInput): FoodEntry => ({ ...cleanEntry(input), id: entry.id, stamp: entry.stamp, recordedAt: entry.recordedAt })
export function eatPlanned(meal: PlannedMeal, recipes: RecipesById, foods: FoodsById, now: string): FoodEntry {
  const { kcal, protein } = nutritionOfMeal(meal, recipes, foods)
  const round = (value: number | null) => (value === null ? null : Math.round(value))
  return logFood({ date: meal.date, slot: meal.slot, mealId: meal.id, name: meal.name, note: '', kcal: round(kcal), protein: round(protein), photoId: null }, now)
}

function cleanEntry(input: EntryInput): EntryInput {
  const name = input.name.trim()
  if (name === '') throw new Error('Write what you ate.')
  for (const value of [input.kcal, input.protein]) if (value !== null && !(Number.isInteger(value) && value >= 0 && value <= 20_000)) throw new Error('Write a whole number, or leave it empty.')
  return { ...input, name, note: input.note.trim() }
}

export type EatenTotals = { kcal: number; protein: number; withoutKcal: number; days: number }

/** What was written down, on one day or on several. `days` says on how many of them, because a day without records is not a day without food. */
export const eatenTotals = (entries: FoodEntry[]): EatenTotals => ({
  kcal: entries.reduce((sum, e) => sum + (e.kcal ?? 0), 0), protein: entries.reduce((sum, e) => sum + (e.protein ?? 0), 0),
  withoutKcal: entries.filter((e) => e.kcal === null).length, days: new Set(entries.map((e) => e.date)).size,
})
/** The reference of a week is seven times the one of a day. No day has to make up for another, so nothing is ever carried over. */
export const weekReference = (day: number | null) => (day === null ? null : day * 7)

/** Where a number on a packet or in another app came from. It is kept as the note of the record. */
export const KCAL_SOURCES = { label: 'Calories from the label', bitepal: 'Calories from BitePal' } as const
export type KcalSource = keyof typeof KCAL_SOURCES
/** A packaged food or a snack, with calories you read somewhere. It is a record like any other, so it counts with the meals. */
export function logPackaged({ name, kcal, source, slot, date }: { name: string; kcal: number | null; source: KcalSource; slot: Slot; date: IsoDate }, now: string): FoodEntry {
  if (kcal === null) throw new Error('Write the calories that you read.')
  return logFood({ date, slot, mealId: null, name, note: KCAL_SOURCES[source], kcal, protein: null, photoId: null }, now)
}

export const inDayOrder = <T extends { date: IsoDate; slot: Slot }>(list: T[]): T[] =>
  [...list].sort((a, b) => a.date.localeCompare(b.date) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot))

export const byDate = <T extends { date: IsoDate; slot: Slot }>(list: T[], dates: IsoDate[]): T[] => inDayOrder(list.filter((item) => dates.includes(item.date)))

/** When the ingredients of a meal left the cupboard: when it was cooked or, if nobody said so, when it was eaten. */
export function usedAt(meal: PlannedMeal, log: FoodEntry[]): string | null {
  return meal.cookedAt ?? log.find((entry) => entry.mealId === meal.id)?.recordedAt ?? null
}

const isSome = ({ quantity }: Ingredient) => quantity > 0.0001
/** What is left of some ingredients once others are taken away. */
function minus(all: Ingredient[], taken: Ingredient[]): Ingredient[] {
  const less = new Map<string, number>()
  for (const { foodId, quantity } of taken) less.set(foodId, (less.get(foodId) ?? 0) + quantity)
  return all.map(({ foodId, quantity }) => ({ foodId, quantity: quantity - (less.get(foodId) ?? 0) })).filter(isSome)
}
const cookedUse = (meal: Pick<PlannedMeal, 'parts'>): Ingredient[] => meal.parts.flatMap((part) => part.cooked?.used ?? [])

/** Everything a meal took from the cupboard, and when: each part that was cooked before the rest, and then the rest. */
export function usesOf(meal: PlannedMeal, log: FoodEntry[], recipes: RecipesById): { at: string; ingredients: Ingredient[] }[] {
  const at = usedAt(meal, log)
  return [
    ...meal.parts.flatMap(({ cooked }) => (cooked ? [{ at: cooked.at, ingredients: cooked.used }] : [])),
    ...(at === null ? [] : [{ at, ingredients: minus(meal.used ?? ingredientsOf(meal, recipes), cookedUse(meal)) }]),
  ]
}
/** What it still takes: nothing once it is ready, and only the other parts while one is. */
export const stillNeeds = (meal: PlannedMeal, log: FoodEntry[], recipes: RecipesById): Ingredient[] =>
  usedAt(meal, log) !== null ? [] : minus(ingredientsOf(meal, recipes), cookedUse(meal))

/** What one part takes of what the whole meal takes. An ingredient of two parts is shared out as their recipes say. */
export function useOfPart(meal: Pick<PlannedMeal, 'parts' | 'changes'>, recipeId: string, recipes: RecipesById, whole = ingredientsOf(meal, recipes)): Ingredient[] {
  const amounts = (parts: MealPart[]) => new Map(ingredientsOf({ parts, changes: [] }, recipes).map((i) => [i.foodId, i.quantity]))
  const [mine, all] = [amounts(meal.parts.filter((part) => part.recipeId === recipeId)), amounts(meal.parts)]
  return whole.map(({ foodId, quantity }) => ({ foodId, quantity: mine.has(foodId) ? (quantity * mine.get(foodId)!) / all.get(foodId)! : 0 })).filter(isSome)
}

export const isPartCooked = (meal: PlannedMeal, recipeId: string) => meal.cookedAt !== null || meal.parts.some((part) => part.recipeId === recipeId && part.cooked !== undefined)
export const isBegun = (meal: PlannedMeal) => meal.cookedAt !== null || meal.parts.some((part) => part.cooked !== undefined)
/** One part is ready. The meal is ready with the last one. */
export function cookPart(meal: PlannedMeal, recipeId: string, log: FoodEntry[], recipes: RecipesById, now: string): PlannedMeal {
  if (isPartCooked(meal, recipeId)) return meal
  if (meal.parts.every((part) => part.recipeId === recipeId || part.cooked !== undefined)) return cook(meal, log, recipes, now)
  return { ...meal, parts: meal.parts.map((part) => (part.recipeId === recipeId ? { ...part, cooked: { at: now, used: useOfPart(meal, recipeId, recipes) } } : part)) }
}
/** It was not cooked after all: what it took goes back, and the other parts stay as they are. */
export function uncookPart(meal: PlannedMeal, recipeId: string, recipes: RecipesById): PlannedMeal {
  const { cookedAt, used } = meal
  return {
    ...meal, cookedAt: null, used: null,
    parts: meal.parts.map(({ cooked, ...part }) => (part.recipeId === recipeId ? part : cooked ? { ...part, cooked } : cookedAt !== null ? { ...part, cooked: { at: cookedAt, used: useOfPart(meal, part.recipeId, recipes, used ?? undefined) } } : part)),
  }
}

/** Writes down what a meal uses, at the moment that it leaves the cupboard. If it had left before, what was written stays. */
export const takeOut = (meal: PlannedMeal, log: FoodEntry[], recipes: RecipesById): PlannedMeal =>
  usedAt(meal, log) !== null && meal.used !== null ? meal : { ...meal, used: ingredientsOf(meal, recipes) }
export const cook = (meal: PlannedMeal, log: FoodEntry[], recipes: RecipesById, now: string): PlannedMeal =>
  meal.cookedAt !== null ? meal : { ...takeOut(meal, log, recipes), cookedAt: now }

/** Meals used before Cadence wrote this down. Save them together with a change of their recipe, while the old amounts are still known. */
export const usedUnwritten = (meals: PlannedMeal[], log: FoodEntry[], recipeId: string, recipes: RecipesById): PlannedMeal[] =>
  meals.filter((meal) => meal.used === null && usedAt(meal, log) !== null && meal.parts.some((part) => part.recipeId === recipeId)).map((meal) => takeOut(meal, log, recipes))

/** Deleting a recipe never empties a meal: the meal keeps its name and takes over the ingredients. */
export function withoutRecipe(meals: PlannedMeal[], log: FoodEntry[], recipeId: string, recipes: RecipesById): PlannedMeal[] {
  return meals.filter((meal) => meal.parts.some((part) => part.recipeId === recipeId))
    .map((meal) => ({ ...(usedAt(meal, log) === null ? meal : takeOut(meal, log, recipes)), changes: minus(ingredientsOf(meal, recipes), usedAt(meal, log) === null ? cookedUse({ parts: meal.parts.filter((part) => part.recipeId === recipeId) }) : []), parts: meal.parts.filter((part) => part.recipeId !== recipeId) }))
}
