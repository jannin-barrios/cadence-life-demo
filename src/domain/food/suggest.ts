import type { Activity } from '../activity'
import { addDays, daysUntil, formatDate, weekdayOf, weekOf, type IsoDate } from '../dates'
import type { DayKind, DayModes } from '../routine'
import type { FoodData } from './data'
import { isDraft, mentions, minutesOf, nutritionPerServing, SLOTS, spoils, type Food, type FoodsById, type Ingredient, type Recipe, type Slot, type Style } from './food'
import { byDate, stillNeeds, usedAt, type PlannedMeal } from './meals'
import { keepOf } from './prep'
import { purchaseOf, stockNow } from './shopping'

/** A meal that Cadence proposes. Nothing is saved until you accept it. */
export type Proposal = { date: IsoDate; slot: Slot; key: string; name: string; parts: Recipe[]; reasons: string[] }

/** What you asked not to see again, for each meal of the week. */
export type Rejected = Record<string, string[]>
export const mealKey = (date: IsoDate, slot: Slot) => `${date} ${slot}`

/** One recipe, or a plate made of components that go together. */
type Option = {
  key: string
  name: string
  parts: Recipe[]
  slots: Slot[]
  styles: Style[]
  minutes: number
  office: boolean
  ahead: boolean
  favourite: boolean
  own: boolean
  main: string | null // the ingredient the dish is built on
  text: string // everything a word of yours can match
}

type Context = {
  food: FoodData
  /** Ideas you do not have yet, and their ingredients. */
  ideas: { recipes: Recipe[]; foods: Food[] }
  activities: Activity[]
  modes: DayModes
  rejected: Rejected
}

const THURSDAY = 4
/** From Thursday, the week worth planning is the next one. */
export const weekToPlan = (today: IsoDate): IsoDate[] => weekOf(weekdayOf(today) >= THURSDAY ? addDays(today, 7) : today)

/** A day whose lunch you carry with you. */
export const isAway = (date: IsoDate, mode: DayKind | undefined) => (mode ? mode !== 'vacation' && mode !== 'sick' : weekdayOf(date) <= 5)

const EVENING = '17:00'
const TIRED_MINUTES = 25 // when the evening is taken
const FREE_DAY_MINUTES = 90
const WORTH_SAYING = 0.15 // of a pack
const MAIN_MEALS = 14 // lunches and dinners share the week's budget
const RAW_DAYS = 2 // meat and fish in the fridge do not wait longer for a recipe
const MOST_TIMES = { breakfast: 3, lunch: 2, dinner: 2, snack: 3 }
const REPEATED = { breakfast: 1.5, lunch: 5, dinner: 5, snack: 1.5 } // points lost each time it already appears

/**
 * Fills the empty meals of a week. There is no artificial intelligence here: every option gets points for reasons
 * you can read below, and the highest wins. The same data always gives the same week.
 */
export function suggestWeek(week: IsoDate[], { food, ideas, activities, modes, rejected }: Context, from: IsoDate = week[0]!): Proposal[] {
  const { settings } = food
  const allFoods = [...food.foods, ...ideas.foods]
  const foods: FoodsById = new Map(allFoods.map((f) => [f.id, f]))
  const recipes = new Map(food.recipes.map((r) => [r.id, r]))
  const options = optionsFrom([...food.recipes, ...ideas.recipes], new Set(food.recipes.map((r) => r.id)), foods).filter((o) => !mentions(o.text, settings.dislikes))
  // Follows the kitchen through the days: every meal takes its part, opens a pack when there is not enough, and leaves the rest for the next one.
  const stock = stockNow(food.foods, { meals: food.plannedMeals, log: food.foodLog, items: food.shoppingItems, recipes })
  const opened = new Map<string, { date: IsoDate; label: string }>() // the meal that a pack is bought for
  let spent = 0
  const shopFor = ({ foodId, quantity }: Ingredient) => purchaseOf(foods.get(foodId)!, quantity, stock.get(foodId) ?? 0, food.shoppingItems)
  const cook = (ingredients: Ingredient[], date: IsoDate, slot: Slot) => {
    for (const need of ingredients.filter((i) => foods.has(i.foodId))) {
      const { quantity: buy, cost } = shopFor(need)
      if (buy > 0) opened.set(need.foodId, { date, label: labelOf(date, slot) })
      if (date >= week[0]!) spent += cost ?? 0
      stock.set(need.foodId, Math.max(0, (stock.get(need.foodId) ?? 0) + buy - need.quantity))
    }
  }
  const waiting = food.plannedMeals.filter((meal) => meal.date >= from && meal.date <= week.at(-1)! && usedAt(meal, food.foodLog) === null)
  for (const meal of [...waiting].sort((a, b) => a.date.localeCompare(b.date))) cook(stillNeeds(meal, food.foodLog, recipes), meal.date, meal.slot)
  const taste = favouriteStyles(food.recipes)

  // What is already on the table: earlier weeks for variety, and this week as it fills up.
  const before = food.plannedMeals.filter((m) => m.date < week[0]! && m.date >= addDays(week[0]!, -14)).flatMap((m) => m.parts.map((p) => p.recipeId))
  const chosen: { date: IsoDate; slot: Slot; recipeIds: string[]; mains: (string | null)[]; styles: Style[]; name: string }[] = byDate(food.plannedMeals, week).map((meal) => {
    const parts = meal.parts.flatMap(({ recipeId }) => recipes.get(recipeId) ?? [])
    return { date: meal.date, slot: meal.slot, recipeIds: parts.map((r) => r.id), mains: parts.map((r) => mainOf(r, foods)), styles: parts.flatMap((r) => r.styles), name: meal.name }
  })
  const proposals: Proposal[] = []
  for (const date of week.filter((d) => d >= from)) {
    const ofDay = activities.filter((a) => a.plannedDate === date && a.status !== 'rescheduled' && a.status !== 'skipped')
    const evening = ofDay.filter((a) => a.plannedStart !== null && a.plannedStart >= EVENING && (a.plannedMinutes ?? 0) >= 45)[0]
    const movement = ofDay.find((a) => a.category === 'movement')
    const away = isAway(date, modes[date])

    for (const slot of SLOTS) {
      if (chosen.some((c) => c.date === date && c.slot === slot)) continue
      const refused = rejected[mealKey(date, slot)] ?? []
      const refusedMains = options.filter((o) => refused.includes(o.key)).map((o) => o.main)
      const carried = slot === 'lunch' && away
      const limit = evening && slot === 'dinner' ? Math.min(TIRED_MINUTES, settings.weekdayMinutes) : away ? settings.weekdayMinutes : FREE_DAY_MINUTES
      const yesterday = chosen.filter((c) => c.date === addDays(date, -1))

      let best: { option: Option; score: number; reasons: [number, string][] } | null = null
      for (const option of options) {
        if (!option.slots.includes(slot) || refused.includes(option.key)) continue
        if (carried && (!option.office || mentions(option.text, settings.notAtWork))) continue
        const ids = option.parts.map((r) => r.id)
        const fromSunday = carried && option.ahead && addDays(date, -weekdayOf(date)) >= from && option.parts.every((r) => keepOf(r, weekdayOf(date)) !== null) // that Sunday is still to come, and it lasts until this day
        const uses = chosen.filter((c) => c.recipeIds.some((id) => ids.includes(id))).length
        if (uses >= MOST_TIMES[slot] || chosen.some((c) => c.date === date && c.recipeIds.some((id) => ids.includes(id)))) continue

        const reasons: [number, string][] = []
        let score = spread(`${option.key} ${week[0]} ${slot}`)
        const give = (points: number, reason?: string) => {
          score += points
          if (reason && points > 0) reasons.push([points, reason])
        }

        // Variety, except when cooking once feeds two packed lunches, or last night's dinner becomes today's.
        const dinner = yesterday.find((c) => c.slot === 'dinner')
        const isLeftover = carried && option.ahead && uses === 1 && dinner !== undefined && ids.every((id) => dinner.recipeIds.includes(id))
        const isSecondBatch = fromSunday && uses === 1
        if (isLeftover) give(2, `Cook ${formatDate(addDays(date, -1), { weekday: 'long' })}'s dinner double`)
        else if (isSecondBatch) give(1, 'Cook once, eat twice')
        else give(-uses * REPEATED[slot])
        if (!isLeftover && yesterday.some((c) => c.recipeIds.some((id) => ids.includes(id)))) give(-2)
        if (ids.some((id) => before.includes(id))) give(-2)
        if (!isLeftover && option.main && [...yesterday, ...chosen.filter((c) => c.date === date)].some((c) => c.mains.includes(option.main))) give(-2)
        if (!isLeftover && !isSecondBatch && slot !== 'breakfast' && slot !== 'snack') give(-1.5 * chosen.filter((c) => c.slot !== 'breakfast' && c.mains.includes(option.main)).length)
        if (refusedMains.includes(option.main)) give(-3)
        if (slot === 'lunch' || slot === 'dinner') give(-0.6 * chosen.filter((c) => c.slot !== 'breakfast' && c.styles.some((s) => s !== 'everyday' && option.styles.includes(s))).length)

        // Time and the shape of the day.
        const cooksOnTheDay = !fromSunday && !isLeftover
        if (cooksOnTheDay && option.minutes > limit) give(-(option.minutes - limit) / 8)
        if (evening && slot === 'dinner' && option.minutes <= TIRED_MINUTES) give(1.5, `Quick, because of ${evening.title}`)
        if (fromSunday && !isLeftover) give(1.5, 'Easy to carry, and to cook on Sunday')
        else if (carried && option.ahead) give(0.5, 'Easy to carry')
        if (movement && slot === 'dinner') {
          const kcal = option.parts.map((r) => nutritionPerServing(r, foods).kcal)
          if (kcal.every((k) => k !== null) && kcal.reduce((sum, k) => sum! + k!, 0)! >= 550) give(1, `Filling, for a day with ${movement.title}`)
        }

        // What you like.
        if (option.favourite) give(2.5, 'One of your favourites')
        else if (option.own) give(1, 'From your recipes')
        const liked = settings.likes.find((word) => mentions(option.text, [word]))
        if (liked) give(1.6, `You like ${liked}`)
        give(Math.max(0, ...option.styles.map((style) => taste.get(style) ?? 0)))

        // Less waste, and less to buy. A shop sells whole packs, so the rest of an open one is worth using.
        const needs = needsOfOption(option.parts)
        const [atHome, rest]: [Food[], [Food, string][]] = [[], []]
        let [cost, isNew, waste] = [0, 0, 0]
        const shareOf = ({ foodId, quantity }: Ingredient) => quantity / (foods.get(foodId)?.pack ?? quantity) // a clove is little of a head of garlic
        for (const need of [...needs].filter((n) => foods.has(n.foodId)).sort((a, b) => shareOf(b) - shareOf(a))) {
          const isWorthSaying = shareOf(need) >= WORTH_SAYING
          const item = foods.get(need.foodId)!
          const purchase = shopFor(need)
          const pack = opened.get(item.id)
          const waits = item.aisle === 'meat and fish' && Math.abs(daysUntil(date, pack?.date ?? from)) > RAW_DAYS
          if (purchase.quantity > 0) {
            isNew++
            cost += purchase.cost ?? 0
            if (spoils(item)) waste += ((stock.get(item.id) ?? 0) + purchase.quantity - need.quantity) / purchase.quantity
          } else if (pack && !waits && spoils(item) && isWorthSaying) rest.push([item, pack.date <= date ? `Uses the rest of the ${item.name.toLowerCase()} from ${pack.label}` : `Shares ${item.name.toLowerCase()} with ${pack.label}`])
          else if (!pack && !waits && isWorthSaying) atHome.push(item)
        }
        const worthSaying = atHome.find((f) => f.aisle !== 'cupboard') // oil is always there; spinach is not
        give(Math.min(2, atHome.length * 0.5), worthSaying && `Uses ${worthSaying.name.toLowerCase()} you have`)
        give(Math.min(2, rest.length * 0.8), rest[0]?.[1])
        give(-0.3 * isNew - 0.4 * waste)
        if (settings.weeklyBudget !== null) give(spent + cost > settings.weeklyBudget ? -3 : -Math.min(1.5, (0.4 * cost * MAIN_MEALS) / settings.weeklyBudget))

        if (best === null || score > best.score) best = { option, score, reasons }
      }
      if (best === null) continue
      const { option, reasons } = best
      reasons.sort((a, b) => b[0] - a[0])
      proposals.push({ date, slot, key: option.key, name: option.name, parts: option.parts, reasons: reasons.slice(0, 2).map(([, text]) => text) })
      chosen.push({ date, slot, recipeIds: option.parts.map((r) => r.id), mains: [option.main], styles: option.styles, name: option.name })
      cook(needsOfOption(option.parts), date, slot)
    }
  }
  return proposals
}

const labelOf = (date: IsoDate, slot: Slot) => `${formatDate(date, { weekday: 'long' })}'s ${slot}`
/** One portion of every part, with each ingredient once. */
function needsOfOption(parts: Recipe[]): Ingredient[] {
  const total = new Map<string, number>()
  for (const recipe of parts) for (const { foodId, quantity } of recipe.ingredients) total.set(foodId, (total.get(foodId) ?? 0) + quantity / recipe.servings)
  return [...total].map(([foodId, quantity]) => ({ foodId, quantity }))
}
const keyOf = (recipe: Recipe) => recipe.ideaKey ?? recipe.id

/** The kinds of cooking you come back to. A name without ingredients also says what you like. */
function favouriteStyles(recipes: Recipe[]): Map<Style, number> {
  const count = new Map<Style, number>()
  for (const recipe of recipes) for (const style of recipe.styles) if (style !== 'everyday') count.set(style, (count.get(style) ?? 0) + (recipe.favourite ? 2 : 1))
  const most = Math.max(1, ...count.values())
  return new Map([...count].map(([style, times]) => [style, times / most]))
}

/** Meat, fish, eggs, tofu or pulses: what you would call the dish by. */
function mainOf(recipe: Recipe, foods: FoodsById): string | null {
  const withProtein = recipe.ingredients.map((i) => ({ id: i.foodId, food: foods.get(i.foodId), quantity: i.quantity }))
    .filter(({ food }) => food?.protein != null)
    .map(({ id, food, quantity }) => ({ id, grams: food!.protein! * quantity * (food!.unit === 'piece' ? food!.pieceGrams ?? 0 : 1) }))
  return withProtein.sort((a, b) => b.grams - a.grams)[0]?.id ?? null
}

function optionsFrom(recipes: Recipe[], own: Set<string>, foods: FoodsById): Option[] {
  const usable = recipes.filter((r) => !isDraft(r))
  const textOf = (parts: Recipe[], styles: Style[]) => [...styles, ...parts.flatMap((r) => [r.name, ...r.ingredients.map((i) => (foods.get(i.foodId)?.name ?? '').replace(/^olive oil$/i, 'Oil'))])].join(', ') // someone who avoids olives still cooks with their oil
  const single = usable.filter((r) => r.kind !== 'component').map((r): Option => ({
    key: keyOf(r), name: r.name, parts: [r], slots: r.slots, styles: r.styles, minutes: minutesOf(r) ?? 0, office: r.office, ahead: r.mealPrep,
    favourite: r.favourite, own: own.has(r.id), main: mainOf(r, foods), text: textOf([r], r.styles),
  }))

  // A plate: something with protein, something filling and a vegetable, plus a sauce when one belongs to that cooking.
  const of = (role: Recipe['role']) => usable.filter((r) => r.kind === 'component' && r.role === role)
  const plates = of('protein').flatMap((protein) => of('carbs').flatMap((carbs) => of('vegetable').flatMap((vegetable): Option[] => {
    const styles = protein.styles.filter((style) => carbs.styles.includes(style) && vegetable.styles.includes(style))
    if (styles.length === 0) return []
    const sauce = of('sauce').find((s) => s.styles.some((style) => styles.includes(style)))
    const parts = [protein, carbs, vegetable, ...(sauce ? [sauce] : [])]
    return [{
      key: `plate ${parts.map(keyOf).join(' ')}`, name: plateName(parts), parts, slots: ['lunch', 'dinner'], styles,
      minutes: Math.max(...parts.map((r) => r.cookMinutes ?? 0)) + parts.reduce((sum, r) => sum + (r.prepMinutes ?? 0), 0),
      office: parts.every((r) => r.office), ahead: parts.every((r) => r.mealPrep), favourite: parts.some((r) => r.favourite), own: parts.every((r) => own.has(r.id)),
      main: mainOf(protein, foods), text: textOf(parts, styles),
    }]
  })))
  return [...single, ...plates]
}

/** "Honey salmon, roasted potatoes and edamame" */
export function plateName(parts: Pick<Recipe, 'name'>[]): string {
  const [first, ...rest] = parts.map(({ name }, i) => (i === 0 ? name : name[0]!.toLowerCase() + name.slice(1)))
  if (rest.length === 0) return first ?? ''
  return `${[first, ...rest.slice(0, -1)].join(', ')} and ${rest.at(-1)}`
}

/** A small number between 0 and 1 that depends only on the text. It keeps weeks from looking alike without being random. */
function spread(text: string): number {
  let hash = 2166136261
  for (const letter of text) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619)
  return ((hash ^ (hash >>> 13)) >>> 0) / 2 ** 32
}

/** What accepting a proposal saves: the meal, and any recipe or ingredient that is new to you. */
export function acceptAll(proposals: { proposal: Pick<Proposal, 'parts'>; meal: PlannedMeal }[], food: FoodData, ideas: Context['ideas']) {
  const have = new Set(food.recipes.map((r) => r.id))
  const recipes = [...new Set(proposals.flatMap(({ proposal }) => proposal.parts))].filter((r) => !have.has(r.id))
  const needed = new Set(recipes.flatMap((r) => r.ingredients.map((i) => i.foodId)))
  return { foods: ideas.foods.filter((f) => needed.has(f.id)), recipes, plannedMeals: proposals.map(({ meal }) => meal) }
}
