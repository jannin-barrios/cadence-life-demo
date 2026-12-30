import type { Stamped } from '../stamp'

export const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const
export type Slot = (typeof SLOTS)[number]

/** Where a thing is in the shop. The shopping list follows this order. */
export const AISLES = ['fruit and vegetables', 'meat and fish', 'fridge', 'bakery', 'cupboard', 'frozen', 'other'] as const
export type Aisle = (typeof AISLES)[number]

export const UNITS = ['g', 'ml', 'piece'] as const
export type Unit = (typeof UNITS)[number]

/** One ingredient: how it is counted, what it contains, and how much of it is at home. */
export type Food = Stamped & {
  id: string
  name: string
  unit: Unit
  pieceGrams: number | null // what one piece weighs, so its calories can be worked out
  aisle: Aisle
  kcal: number | null // per 100 g or ml. null means nobody has looked it up, which is not zero
  protein: number | null // grams per 100 g or ml
  source: string // where those two numbers come from
  pack: number | null // how much you get when you buy one: 350 g for a cucumber, 6 for a box of eggs. null = not known yet
  packName: string // "cucumber", "box". Empty when it is sold loose: by weight, or one by one.
  price: number | null // cents for `priceFor` units
  priceFor: number | null
  priceAt: string | null // when you wrote it. A price you paid after that is newer, and wins.
  stock: number // what you counted at home…
  stockAt: string | null // …and when. Purchases and meals after that moment are added and taken away.
  ideaKey: string | null // set when it came from Cadence's own ideas
}
export type FoodInput = Omit<Food, 'id' | 'stamp' | 'ideaKey' | 'stockAt' | 'priceAt'>

export const KINDS = ['meal', 'component', 'snack'] as const
export type RecipeKind = (typeof KINDS)[number]
/** What a component brings to a plate. */
export const ROLES = ['protein', 'carbs', 'vegetable', 'sauce'] as const
export type Role = (typeof ROLES)[number]
export const STYLES = ['colombian', 'mexican', 'italian', 'asian', 'mediterranean', 'indian', 'everyday'] as const
export type Style = (typeof STYLES)[number]

export type Ingredient = { foodId: string; quantity: number } // in the unit of the food

export type Recipe = Stamped & {
  id: string
  name: string
  kind: RecipeKind
  role: Role | null // only for components
  slots: Slot[]
  styles: Style[]
  servings: number
  prepMinutes: number | null
  cookMinutes: number | null
  ingredients: Ingredient[] // for all the servings. Empty means a draft: a name to complete later.
  steps: string[]
  kcal: number | null // per serving, only if you know better than the sum of the ingredients
  protein: number | null
  fridgeDays: number | null
  freezerMonths: number | null // 0 = does not freeze well, null = not known
  office: boolean // easy to carry, and kind to the people around you
  mealPrep: boolean
  favourite: boolean
  note: string
  source: string // a link, or who gave it to you
  photoId: string | null // your own image. It wins over the drawing.
  drawing: string | null // one of Cadence's drawings. null = the one that fits its name and ingredients
  ideaKey: string | null
}
export type RecipeInput = Omit<Recipe, 'id' | 'stamp' | 'ideaKey'>

/** A picture, already made small. It is kept with your other data, so a backup includes it. */
/** `generated` is for images made by a computer, which are always labelled. Nothing in Cadence makes them yet. */
export const ORIGINS = ['upload', 'generated'] as const
export type Photo = Stamped & { id: string; data: string; origin: (typeof ORIGINS)[number] }
export const MAX_PHOTO = 400_000

export type FoodSettings = Stamped & {
  kcalTarget: number | null // a reference for a day, yours to choose. Cadence never proposes one.
  weeklyBudget: number | null // cents
  weekdayMinutes: number // how long you are willing to cook on a working day
  likes: string[] // a dish, an ingredient or a kind of cooking. It moves a suggestion up, and never limits the rest.
  dislikes: string[] // never suggested
  notAtWork: string[] // never suggested for a lunch you carry
  hiddenIdeas: string[] // ideas of Cadence that you deleted, so they do not come back
  cardLimit: number | null // cents a day. null = no meal card
  cardBalance: number // what the card said…
  cardBalanceAt: string | null // …and when
}
export const NO_SETTINGS: FoodSettings = {
  kcalTarget: null, weeklyBudget: null, weekdayMinutes: 30, likes: [], dislikes: [], notAtWork: [], hiddenIdeas: [], cardLimit: null, cardBalance: 0, cardBalanceAt: null,
}

export const createFood = (input: FoodInput, now: string): Food => ({ ...cleanFood(input), id: crypto.randomUUID(), ideaKey: null, stockAt: input.stock > 0 ? now : null, priceAt: input.price === null ? null : now })
export const editFood = (food: Food, input: FoodInput, now: string): Food => ({
  ...cleanFood(input), id: food.id, stamp: food.stamp, ideaKey: food.ideaKey, stockAt: input.stock === food.stock ? food.stockAt : now,
  priceAt: input.price === food.price && input.priceFor === food.priceFor ? food.priceAt : now,
})
/** "I have 300 g at home", counted now. */
export const countStock = (food: Food, stock: number, now: string): Food => ({ ...food, stock: positiveOrZero(stock), stockAt: now })

function cleanFood(input: FoodInput): FoodInput {
  const name = input.name.trim()
  if (name === '') throw new Error('Give the ingredient a name.')
  if ((input.price === null) !== (input.priceFor === null)) throw new Error('Write both the price and the amount it is for.')
  if (input.pack !== null && !(input.pack > 0)) throw new Error('Write how much there is in one pack.')
  positiveOrZero(input.stock)
  return { ...input, name, packName: input.pack === null ? '' : input.packName.trim(), source: input.source.trim(), pieceGrams: input.unit === 'piece' ? input.pieceGrams : null }
}
function positiveOrZero(value: number): number {
  if (!Number.isFinite(value) || value < 0) throw new Error('Write an amount of zero or more.')
  return value
}

export const createRecipe = (input: RecipeInput): Recipe => ({ ...cleanRecipe(input), id: crypto.randomUUID(), ideaKey: null })
export const editRecipe = (recipe: Recipe, input: RecipeInput): Recipe => ({ ...cleanRecipe(input), id: recipe.id, stamp: recipe.stamp, ideaKey: recipe.ideaKey })

function cleanRecipe(input: RecipeInput): RecipeInput {
  const name = input.name.trim()
  if (name === '') throw new Error('Give the recipe a name.')
  if (!Number.isInteger(input.servings) || input.servings < 1 || input.servings > 50) throw new Error('Servings go from 1 to 50.')
  if (input.kind !== 'component' && input.slots.length === 0) throw new Error('Choose when you eat it.')
  if (input.ingredients.some((i) => !(i.quantity > 0))) throw new Error('Every ingredient needs an amount above zero.')
  if (new Set(input.ingredients.map((i) => i.foodId)).size < input.ingredients.length) throw new Error('An ingredient is there twice. Put it on one line.')
  return {
    ...input, name, role: input.kind === 'component' ? input.role ?? 'protein' : null, note: input.note.trim(), source: input.source.trim(),
    steps: input.steps.map((step) => step.trim()).filter(Boolean),
  }
}

/** Only a name so far. It is kept as a preference, and nothing about it is guessed. */
export const isDraft = (recipe: Recipe) => recipe.ingredients.length === 0
export const minutesOf = (recipe: Recipe): number | null =>
  recipe.prepMinutes === null && recipe.cookMinutes === null ? null : (recipe.prepMinutes ?? 0) + (recipe.cookMinutes ?? 0)

/** The Food Standards Agency (UK): eat leftovers within two days, or freeze them. A recipe can only be stricter. */
export const FRIDGE_DAYS = 2
export const fridgeDaysOf = (recipe: Recipe) => Math.min(recipe.fridgeDays ?? FRIDGE_DAYS, FRIDGE_DAYS)

/** Fresh food waits for nobody. What is in the cupboard or frozen can. */
export const spoils = (food: Food) => !['cupboard', 'frozen', 'other'].includes(food.aisle)

export type FoodsById = ReadonlyMap<string, Food>
export const byId = <T extends { id: string }>(list: T[]): ReadonlyMap<string, T> => new Map(list.map((item) => [item.id, item]))

const gramsOf = (food: Food, quantity: number): number | null =>
  food.unit !== 'piece' ? quantity : food.pieceGrams === null ? null : quantity * food.pieceGrams

export type Nutrition = { kcal: number | null; protein: number | null }

/** Adds up ingredients. One unknown ingredient makes the total unknown: a number that is too low would mislead you. */
export function nutritionOf(ingredients: Ingredient[], foods: FoodsById): Nutrition {
  const total = (field: 'kcal' | 'protein') => {
    if (ingredients.length === 0) return null
    let sum = 0
    for (const { foodId, quantity } of ingredients) {
      const food = foods.get(foodId)
      const grams = food ? gramsOf(food, quantity) : null
      if (!food || grams === null || food[field] === null) return null
      sum += (food[field] * grams) / 100
    }
    return sum
  }
  return { kcal: total('kcal'), protein: total('protein') }
}

/** For one serving. Your own numbers win over the sum. */
export function nutritionPerServing(recipe: Recipe, foods: FoodsById): Nutrition {
  const { kcal, protein } = nutritionOf(recipe.ingredients, foods)
  const each = (value: number | null) => (value === null ? null : value / recipe.servings)
  return { kcal: recipe.kcal ?? each(kcal), protein: recipe.protein ?? each(protein) }
}

/** "3 pieces", "250 g", "1.2 kg". Whole pieces when you buy, halves when you cook. */
export function formatQuantity(quantity: number, unit: Unit): string {
  if (unit === 'piece') return `${tidy(quantity)}`
  if (quantity >= 1000) return `${tidy(quantity / 1000)} ${unit === 'g' ? 'kg' : 'l'}`
  return `${quantity < 10 ? tidy(quantity) : Math.round(quantity)} ${unit}`
}

/** "2 cucumbers", "1 box", or an amount when it is sold loose. */
export function formatPurchase(quantity: number, food: Food): string {
  if (food.pack === null || food.packName === '') return formatQuantity(quantity, food.unit)
  const packs = Math.round((quantity / food.pack) * 100) / 100
  return Number.isInteger(packs) ? `${packs} ${packs === 1 ? food.packName : plural(food.packName)}` : formatQuantity(quantity, food.unit)
}
export const plural = (word: string) => (/(s|x|ch|sh)$/.test(word) ? `${word}es` : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : word.replace(/af$/, 'ave').concat('s'))
const tidy = (value: number) => String(Math.round(value * 10) / 10)

export const nameKey = (name: string) => name.trim().toLowerCase()
/** "Potatoes" also finds "Potato gnocchi". When in doubt it matches too much, because the word may be an allergy. */
export const mentions = (text: string, words: string[]) => words.some((word) => word.trim() !== '' && nameKey(text).includes(nameKey(word).replace(/(?<=.{3})(?:(?<=o)es|s)$/, '')))
