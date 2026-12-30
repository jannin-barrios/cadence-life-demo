import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Changes, Repository } from '../../data/Repository'
import { dateInParis, nowExact, type IsoDate } from '../../domain/dates'
import type { FoodData } from '../../domain/food/data'
import { byId, formatQuantity, type Food, type FoodSettings, type FoodsById, type Nutrition, type Photo, type Recipe } from '../../domain/food/food'
import { ideaRecipes } from '../../domain/food/ideas'
import { eatPlanned, takeOut, usedUnwritten, withoutRecipe, type FoodEntry, type PlannedMeal, type RecipesById } from '../../domain/food/meals'
import { cardBalance, keepStock, stockNow, type Larder } from '../../domain/food/shopping'
import type { Transaction } from '../../domain/money'
import { useStored } from '../usePlan'
import { pictureOfMeal, type Picture } from './drawings'

/** What is stored, plus what every food screen works out from it. */
export type Kitchen = FoodData & {
  foodsById: FoodsById // also the ingredients of the ideas
  recipesById: RecipesById // also the ideas
  ideas: { recipes: Recipe[]; foods: Food[] }
  stock: Map<string, number>
  larder: Larder // what the shopping rules need to know
}

function open(data: FoodData): Kitchen {
  const ideas = ideaRecipes(data.foods, data.recipes, data.settings.hiddenIdeas)
  const recipesById = byId([...data.recipes, ...ideas.recipes])
  const larder = { meals: data.plannedMeals, log: data.foodLog, items: data.shoppingItems, recipes: recipesById }
  return {
    ...data, ideas, recipesById, larder,
    foodsById: byId([...data.foods, ...ideas.foods]),
    stock: stockNow(data.foods, larder),
  }
}

export function useFood(repository: Repository) {
  const { data, error, reload, change } = useStored(useCallback(() => repository.food.load(), [repository]))
  const kitchen = useMemo(() => (data ? open(data) : null), [data])
  /** What cooked meals used stays used, whatever happens to their plan. */
  const keeping = (meals: PlannedMeal[], recipes = kitchen!.recipesById): Food[] => keepStock(data!.foods, kitchen!.larder, { ...kitchen!.larder, meals, recipes }, now())
  return {
    kitchen, error, reload, change,
    /** The records as they are stored now, also from your other device. */
    latest: async () => (await repository.food.load()).foodLog,
    eat: (meal: PlannedMeal) => change(() => repository.save({ plannedMeals: [takeOut(meal, data!.foodLog, kitchen!.recipesById)], foodLog: [eatPlanned(meal, kitchen!.recipesById, kitchen!.foodsById, now())] })),
    removeMeal: (meal: PlannedMeal) => change(() => repository.save({ foods: keeping(data!.plannedMeals.filter((m) => m.id !== meal.id)), remove: { plannedMeals: [meal] } })),
    /** Another meal in the place of one, which may have been cooked already. */
    replaceMeal: (changes: Changes) => change(() => {
      const own = changes.plannedMeals ?? []
      const foods = keeping(data!.plannedMeals.map((m) => own.find((o) => o.id === m.id) ?? m), byId([...kitchen!.recipesById.values(), ...(changes.recipes ?? [])]))
      return repository.save({ ...changes, foods: [...(changes.foods ?? []), ...foods] })
    }),
    save: (changes: Changes) => change(() => {
      // The amounts of a recipe change only for the meals to come.
      const unwritten = (changes.recipes ?? []).flatMap((recipe) => usedUnwritten(data!.plannedMeals, data!.foodLog, recipe.id, kitchen!.recipesById))
      return repository.save(unwritten.length === 0 ? changes : { ...changes, plannedMeals: [...unwritten, ...(changes.plannedMeals ?? [])] })
    }),
    /** The meals that used the recipe keep their name and ingredients, and one of Cadence's ideas does not come back. */
    removeRecipe: (recipe: Recipe) => change(() => {
      const meals = withoutRecipe(data!.plannedMeals, data!.foodLog, recipe.id, kitchen!.recipesById)
      return repository.save({
        foods: keeping(data!.plannedMeals.map((m) => meals.find((o) => o.id === m.id) ?? m)),
        plannedMeals: meals,
        ...(recipe.ideaKey ? { foodSettings: { ...data!.settings, hiddenIdeas: [...data!.settings.hiddenIdeas, recipe.ideaKey] } } : {}),
        remove: { recipes: [recipe], photos: photoOf(recipe.photoId) },
      })
    }),
  }
}
/** A photo to remove. It never changes, so there is no newer version to look out for. */
export const photoOf = (id: string | null) => (id === null ? [] : [{ id } as Photo])
export type FoodStoreView = ReturnType<typeof useFood>

/** The meal card's money since you last checked it. The balance is null until you check it once: unknown is not zero. */
export function useCard(repository: Repository, settings: FoodSettings | undefined, today: IsoDate) {
  const since = settings?.cardBalanceAt ? dateInParis(settings.cardBalanceAt) : today
  const hasCard = settings !== undefined && settings.cardLimit !== null
  const { data, error, reload } = useStored(useCallback(
    async (): Promise<Transaction[]> => (hasCard ? repository.listTransactions(since < today ? since : today, today) : []), [repository, hasCard, since, today]))
  return { transactions: data ?? [], isLoaded: data !== null, error, reload, balance: hasCard && settings.cardBalanceAt !== null && data ? cardBalance(settings, data) : null }
}

const photos = new Map<string, Promise<Photo | null>>()
/** Each photo is loaded once, when it is first shown. */
export function usePhoto(repository: Repository, id: string | null): Photo | null {
  const [shown, setShown] = useState<{ id: string; photo: Photo | null } | null>(null)
  useEffect(() => {
    if (id === null) return
    let isCurrent = true
    const loading = photos.get(id) ?? repository.food.photo(id).catch(() => { photos.delete(id); return null })
    photos.set(id, loading)
    void loading.then((photo) => { if (isCurrent) setShown({ id, photo }) })
    return () => { isCurrent = false }
  }, [repository, id])
  return id !== null && shown?.id === id ? shown.photo : null
}

/** The picture of a planned meal, and of what you ate: a photo of that very plate, then the picture of its recipe. */
export const pictureOfPlan = (meal: PlannedMeal, kitchen: Kitchen): Picture => pictureOfMeal(meal.name, meal.parts.map((p) => kitchen.recipesById.get(p.recipeId)), kitchen.foodsById)
export function pictureOfEntry(entry: FoodEntry, kitchen: Kitchen): Picture {
  const meal = kitchen.plannedMeals.find((m) => m.id === entry.mealId && m.name === entry.name)
  const recipe = kitchen.recipes.find((r) => r.name === entry.name)
  const picture = meal ? pictureOfPlan(meal, kitchen) : pictureOfMeal(entry.name, recipe ? [recipe] : [], kitchen.foodsById)
  return { ...picture, photoId: entry.photoId ?? picture.photoId }
}

export const now = nowExact
const whole = (value: number) => Math.round(value).toLocaleString('en-GB')
export const kcalText = (kcal: number | null) => (kcal === null ? 'Calories not known' : `${whole(kcal)} kcal`)
export const nutritionText = ({ kcal, protein }: Nutrition) => (protein === null ? kcalText(kcal) : `${kcalText(kcal)}, ${whole(protein)} g protein`)
export const quantityText = (food: Food, quantity: number) => (food.unit === 'piece' ? `${formatQuantity(quantity, 'piece')} ${food.name.toLowerCase()}` : `${formatQuantity(quantity, food.unit)} ${food.name.toLowerCase()}`)
export { whole }
