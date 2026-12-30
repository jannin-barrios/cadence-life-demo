import { addDays, dateInParis, weekdayOf, type IsoDate } from '../dates'
import { FOOD_CATEGORIES, canPayForShopping, formatMoney, type Transaction } from '../money'
import type { Stamped } from '../stamp'
import { AISLES, countStock, type Food, type FoodSettings, type Ingredient } from './food'
import { idFrom } from '../sameOne'
import { stillNeeds, usedAt, usesOf, type FoodEntry, type PlannedMeal, type RecipesById } from './meals'

/** Something you put in the basket, or added to the list by hand. */
export type ShoppingItem = Stamped & {
  id: string
  foodId: string | null // null for things such as soap
  name: string
  quantity: number | null
  estimate: number | null // cents, as it was when you took it, so it can be compared with what you paid
  price: number | null // cents you really paid
  boughtAt: string | null
  tripId: string | null
}

/** One visit to a shop. What it cost is in Money, and only there. */
export type ShoppingTrip = Stamped & { id: string; date: IsoDate; store: string }

const after = (moment: string | null, since: string | null) => moment !== null && (since === null || Date.parse(moment) > Date.parse(since))

export type Larder = { meals: PlannedMeal[]; log: FoodEntry[]; items: ShoppingItem[]; recipes: RecipesById }

/** What is at home: what you counted, plus what you bought since, minus what your meals used since. Never stored, so it cannot drift. */
export function stockNow(foods: Food[], { meals, log, items, recipes }: Larder): Map<string, number> {
  const used = meals.flatMap((meal) => usesOf(meal, log, recipes))
  return new Map(foods.map((food) => {
    const bought = items.filter((i) => i.foodId === food.id && after(i.boughtAt, food.stockAt)).reduce((sum, i) => sum + (i.quantity ?? 0), 0)
    const eaten = used.filter((u) => after(u.at, food.stockAt)).flatMap((u) => u.ingredients).filter((i) => i.foodId === food.id).reduce((sum, i) => sum + i.quantity, 0)
    return [food.id, Math.max(0, food.stock + bought - eaten)]
  }))
}

/**
 * What a cooked meal used is gone, also when the meal leaves the plan, makes room for another one or loses its recipe.
 * These are the foods that would come back by themselves, counted as they are at home right now.
 */
export function keepStock(foods: Food[], before: Larder, after: Larder, now: string): Food[] {
  const [was, would] = [stockNow(foods, before), stockNow(foods, after)]
  return foods.filter((food) => Math.abs(was.get(food.id)! - would.get(food.id)!) > 0.001).map((food) => countStock(food, was.get(food.id)!, now))
}

/** Cents for one unit: the last price you paid, or the one you wrote after that. Without either it is not known. */
export function unitPrice(food: Food, items: ShoppingItem[]): number | null {
  const paid = items.filter((i) => i.foodId === food.id && i.price !== null && i.quantity && after(i.boughtAt, food.priceAt)).sort((a, b) => Date.parse(b.boughtAt!) - Date.parse(a.boughtAt!))[0]
  if (paid) return paid.price! / paid.quantity!
  return food.price !== null && food.priceFor ? food.price / food.priceFor : null
}

const A_LITTLE_SHORT = 0.03 // nobody buys a second can for the last spoonful

/** What you have to buy to have enough: whole packs, because a shop does not sell a third of a cucumber. */
export function purchaseOf(food: Food, needed: number, atHome: number, items: ShoppingItem[]): { quantity: number; cost: number | null } {
  const enough = needed * (1 - A_LITTLE_SHORT)
  if (enough - atHome <= 0.001) return { quantity: 0, cost: 0 }
  const step = food.pack ?? (food.unit === 'piece' ? 1 : 10)
  const quantity = Math.ceil(Math.round(((enough - atHome) / step) * 1000) / 1000) * step
  const price = unitPrice(food, items)
  // Without the size of a pack, the cost of the part you use would look like the price. So it stays unknown.
  return { quantity, cost: food.pack === null || price === null ? null : Math.round(price * quantity) }
}

export type Cost = { amount: number; unknown: number } // `unknown` things have no price yet, so the real cost is higher

/** What you would pay at the shop to cook this, with what is at home now. */
export function costToCook(ingredients: Ingredient[], foods: ReadonlyMap<string, Food>, stock: ReadonlyMap<string, number>, items: ShoppingItem[]): Cost {
  const costs = ingredients.map(({ foodId, quantity }) => {
    const food = foods.get(foodId)
    return food ? purchaseOf(food, quantity, stock.get(foodId) ?? 0, items).cost : null
  })
  return { amount: costs.reduce<number>((sum, c) => sum + (c ?? 0), 0), unknown: costs.filter((c) => c === null).length }
}

export type ToBuy = {
  food: Food
  needed: number // what the recipes use
  atHome: number
  buy: number // what you take from the shelf
  left: number // what stays at home after cooking
  estimate: number | null
  meals: PlannedMeal[]
}

/** One line per ingredient for every meal in the range that is not cooked or eaten yet, minus what is at home. */
export function shoppingList(foods: Food[], kitchen: Larder, from: IsoDate, to: IsoDate): ToBuy[] {
  const needs = needsOf(kitchen, from, to)
  const stock = stockNow(foods, kitchen)
  return foods.flatMap((food) => {
    const need = needs.get(food.id)
    if (!need) return []
    const atHome = stock.get(food.id)!
    const { quantity: buy, cost } = purchaseOf(food, need.needed, atHome, kitchen.items)
    return [{ food, ...need, atHome, buy, left: Math.max(0, atHome + buy - need.needed), estimate: cost }]
  }).sort((a, b) => AISLES.indexOf(a.food.aisle) - AISLES.indexOf(b.food.aisle) || a.food.name.localeCompare(b.food.name))
}

function needsOf(kitchen: Larder, from: IsoDate, to: IsoDate) {
  const open = kitchen.meals.filter((meal) => meal.date >= from && meal.date <= to && usedAt(meal, kitchen.log) === null)
  const needs = new Map<string, { needed: number; meals: PlannedMeal[] }>()
  for (const meal of open) {
    for (const { foodId, quantity } of stillNeeds(meal, kitchen.log, kitchen.recipes)) {
      const need = needs.get(foodId) ?? { needed: 0, meals: [] }
      needs.set(foodId, { needed: need.needed + quantity, meals: [...need.meals, meal] })
    }
  }
  return needs
}

/** What a week still adds to the shopping, after the days before it have taken their part of what is at home. */
export function costOfWeek(foods: Food[], kitchen: Larder, today: IsoDate, week: IsoDate[]): Cost {
  if (week.at(-1)! < today) return { amount: 0, unknown: 0 }
  const before = new Map(week[0]! > today ? shoppingList(foods, kitchen, today, addDays(week[0]!, -1)).map((line) => [line.food.id, line]) : [])
  const added = shoppingList(foods, kitchen, today, week.at(-1)!).filter((line) => line.buy > (before.get(line.food.id)?.buy ?? 0))
  return { amount: added.reduce((sum, line) => sum + (line.estimate ?? 0) - (before.get(line.food.id)?.estimate ?? 0), 0), unknown: added.filter((line) => line.estimate === null).length }
}

export type InPantry = { food: Food; atHome: number; free: number; boughtAt: string | null } // `free` is what no planned meal needs
/** What is at home, with what nobody has a plan for first. Leftovers of a pack arrive here by themselves. */
export function pantryOf(foods: Food[], kitchen: Larder, today: IsoDate): InPantry[] {
  const needs = needsOf(kitchen, today, '9999-12-31')
  const stock = stockNow(foods, kitchen)
  return foods.filter((food) => stock.get(food.id)! > 0.001).map((food) => {
    const atHome = stock.get(food.id)!
    const boughtAt = kitchen.items.filter((i) => i.foodId === food.id && i.boughtAt).map((i) => i.boughtAt!).sort().at(-1) ?? null
    return { food, atHome, free: Math.max(0, atHome - (needs.get(food.id)?.needed ?? 0)), boughtAt }
  }).sort((a, b) => AISLES.indexOf(a.food.aisle) - AISLES.indexOf(b.food.aisle) || a.food.name.localeCompare(b.food.name))
}

/** Its id comes from what you had taken of it before, so one line of the list is taken once, by two taps or on two devices. Needing more later is another one. */
export const takeFood = ({ food, buy, estimate }: ToBuy, now: string, items: ShoppingItem[]): ShoppingItem => ({
  id: idFrom('take', food.id, ...items.filter((i) => i.foodId === food.id).map((i) => i.id).sort()), foodId: food.id, name: food.name, quantity: buy, estimate, price: null, boughtAt: now, tripId: null,
})
export function addExtra(name: string): ShoppingItem {
  if (name.trim() === '') throw new Error('Write what you need.')
  return { id: crypto.randomUUID(), foodId: null, name: name.trim(), quantity: null, estimate: null, price: null, boughtAt: null, tripId: null }
}

export type TripSummary = { estimate: number; withoutEstimate: number; actual: number | null }
export function tripSummary(trip: ShoppingTrip, items: ShoppingItem[], expenses: Transaction[]): TripSummary {
  const ofTrip = items.filter((i) => i.tripId === trip.id)
  const paid = expenses.filter((t) => t.tripId === trip.id && canPayForShopping(t)) // prices and estimates are in euros
  return {
    estimate: ofTrip.reduce((sum, i) => sum + (i.estimate ?? 0), 0), withoutEstimate: ofTrip.filter((i) => i.estimate === null).length,
    actual: paid.length === 0 ? null : paid.reduce((sum, t) => sum + t.amount, 0),
  }
}

/**
 * The card's balance: what it said when you last checked, plus top-ups, minus what you paid with it since.
 * A payment of an earlier day that you write down late was already in what the card said, so it is not taken away twice.
 */
export function cardBalance(settings: FoodSettings, transactions: Transaction[]): number {
  const checkedOn = settings.cardBalanceAt === null ? '' : dateInParis(settings.cardBalanceAt)
  return transactions.filter((t) => t.account === 'meal_card' && t.date >= checkedOn && after(t.recordedAt, settings.cardBalanceAt))
    .reduce((sum, t) => sum + (t.kind === 'income' ? t.amount : -t.amount), settings.cardBalance)
}

/** On the day that you copied the balance, only you know whether a purchase was already in it. On any other day the dates say it. */
export const sharesCheckDay = (settings: FoodSettings, date: IsoDate): boolean => settings.cardBalanceAt !== null && dateInParis(settings.cardBalanceAt) === date
/** It was in the balance when you copied it: it counts as written before that, so it is never taken away again, also when you edit or delete it. */
export const beforeCheck = (transaction: Transaction, settings: FoodSettings): Transaction => ({ ...transaction, recordedAt: settings.cardBalanceAt ?? transaction.recordedAt })

const SUNDAY = 7
export type CardDay = { usable: number; reason: string | null }

/** What the card can still pay on a day. `paidThatDay` leaves out the expense you are editing. A balance you never checked is null, and only the daily limit counts. */
export function cardOn(date: IsoDate, settings: FoodSettings, paidThatDay: number, balance: number | null): CardDay {
  if (settings.cardLimit === null) return { usable: 0, reason: 'You have no meal card in Food, Preferences.' }
  if (weekdayOf(date) === SUNDAY) return { usable: 0, reason: 'The meal card does not work on Sundays.' }
  const left = Math.max(0, settings.cardLimit - paidThatDay)
  if (left === 0) return { usable: 0, reason: `The meal card already paid its ${formatMoney(settings.cardLimit, 'EUR')} for that day.` }
  if (balance === null) return { usable: left, reason: null }
  return { usable: Math.min(left, Math.max(0, balance)), reason: balance <= 0 ? 'The meal card has no balance left.' : null }
}

export const cardPaidOn = (date: IsoDate, transactions: Transaction[], except?: string) =>
  transactions.filter((t) => t.account === 'meal_card' && t.kind === 'expense' && t.date === date && t.id !== except).reduce((sum, t) => sum + t.amount, 0)

/** Refuses what the card itself would refuse. The balance is not checked here, because yours may be out of date. */
export function assertCard(expense: Transaction, settings: FoodSettings, sameDay: Transaction[]) {
  if (expense.account !== 'meal_card' || expense.kind !== 'expense') return
  const { usable, reason } = cardOn(expense.date, settings, cardPaidOn(expense.date, sameDay, expense.id), null)
  if (!FOOD_CATEGORIES.includes(expense.category)) throw new Error('The meal card only pays for groceries and eating out.')
  if (reason) throw new Error(reason)
  if (expense.amount > usable) throw new Error(`The meal card can pay ${formatMoney(usable, 'EUR')} more that day. Record the rest as a second expense.`)
}
