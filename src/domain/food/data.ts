import type { Food, FoodSettings, Photo, Recipe } from './food'
import type { FoodEntry, PlannedMeal } from './meals'
import type { ShoppingItem, ShoppingTrip } from './shopping'

/** The lists that Food keeps. */
export type FoodLists = {
  foods: Food[]
  photos: Photo[]
  recipes: Recipe[]
  plannedMeals: PlannedMeal[]
  foodLog: FoodEntry[]
  shoppingTrips: ShoppingTrip[]
  shoppingItems: ShoppingItem[]
}
export type FoodListName = keyof FoodLists
/** In this order, so nothing is saved before what it points at. */
export const FOOD_LISTS = ['foods', 'photos', 'recipes', 'plannedMeals', 'foodLog', 'shoppingTrips', 'shoppingItems'] as const satisfies readonly FoodListName[]

/** What the screens load. Photos are heavy, so each one is asked for when it is shown. */
export type FoodData = Omit<FoodLists, 'photos'> & { settings: FoodSettings }
export type FoodChanges = Partial<FoodLists>

export const NO_FOOD: FoodLists & { foodSettings: FoodSettings | null } = {
  foods: [], photos: [], recipes: [], plannedMeals: [], foodLog: [], shoppingTrips: [], shoppingItems: [], foodSettings: null,
}
