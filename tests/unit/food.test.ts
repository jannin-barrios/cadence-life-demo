import { describe, expect, it } from 'vitest'
import { planActivity } from '../../src/domain/activity'
import type { FoodData } from '../../src/domain/food/data'
import { byId, createFood, createRecipe, editFood, mentions, NO_SETTINGS, nutritionPerServing, type Food, type FoodInput, type Recipe, type RecipeInput } from '../../src/domain/food/food'
import { ideaRecipes } from '../../src/domain/food/ideas'
import { cook, eatenTotals, eatPlanned, ingredientsOf, logFood, logPackaged, nutritionOfMeal, planMeal, usedUnwritten, weekReference, withoutRecipe, type PlannedMeal } from '../../src/domain/food/meals'
import { prepPlan } from '../../src/domain/food/prep'
import { assertCard, cardBalance, cardOn, costOfWeek, costToCook, pantryOf, purchaseOf, shoppingList, stockNow, takeFood, tripSummary, unitPrice } from '../../src/domain/food/shopping'
import { acceptAll, mealKey, suggestWeek, weekToPlan } from '../../src/domain/food/suggest'
import { createTransaction, type Transaction, type TransactionInput } from '../../src/domain/money'
import { monthOutlook } from '../../src/domain/scheduled'
import { weekOf } from '../../src/domain/dates'

const NOW = '2027-01-02T10:00:00.000Z' // a Saturday
const LATER = '2027-01-02T11:00:00.000Z'
const food = (changes: Partial<FoodInput>): Food =>
  createFood({ name: 'Rice', unit: 'g', pieceGrams: null, aisle: 'cupboard', kcal: 350, protein: 7, source: '', pack: null, packName: '', price: null, priceFor: null, stock: 0, ...changes }, NOW)
const recipe = (changes: Partial<RecipeInput>): Recipe =>
  createRecipe({
    name: 'Rice bowl', kind: 'meal', role: null, slots: ['lunch', 'dinner'], styles: ['asian'], servings: 2, prepMinutes: 5, cookMinutes: 15, ingredients: [], steps: [],
    kcal: null, protein: null, fridgeDays: null, freezerMonths: null, office: true, mealPrep: true, favourite: false, note: '', source: '', photoId: null, drawing: null, ...changes,
  })
const rice = food({})
const eggs = food({ name: 'Eggs', unit: 'piece', pieceGrams: 50, aisle: 'fridge', kcal: 140, protein: 12 })
const bowl = recipe({ ingredients: [{ foodId: rice.id, quantity: 200 }, { foodId: eggs.id, quantity: 3 }] })
const foods = byId([rice, eggs])
const recipes = byId([bowl])
const meal = (date: string, changes: Partial<PlannedMeal> = {}) => ({ ...planMeal({ date, slot: 'lunch', name: 'Rice bowl', parts: [{ recipeId: bowl.id, portions: 1 }] }), ...changes })
const kitchen = (changes: Partial<Parameters<typeof stockNow>[1]> = {}) => ({ meals: [], log: [], items: [], recipes, ...changes })
const EMPTY: FoodData = { foods: [], recipes: [], plannedMeals: [], foodLog: [], shoppingTrips: [], shoppingItems: [], settings: NO_SETTINGS }

describe('nutrition', () => {
  it('adds up ingredients for one serving, and pieces by their weight', () => {
    expect(nutritionPerServing(bowl, foods)).toEqual({ kcal: (700 + 210) / 2, protein: (14 + 18) / 2 })
  })
  it('is unknown when one ingredient is, unless you wrote your own number', () => {
    const mystery = food({ name: 'Sauce', kcal: null })
    const withSauce = recipe({ ingredients: [...bowl.ingredients, { foodId: mystery.id, quantity: 10 }] })
    const all = byId([rice, eggs, mystery])
    expect(nutritionPerServing(withSauce, all).kcal).toBeNull()
    expect(nutritionPerServing({ ...withSauce, kcal: 520 }, all).kcal).toBe(520)
  })
  it('uses the ingredients you changed for one meal', () => {
    const changed = meal('2027-01-05', { changes: [{ foodId: eggs.id, quantity: 0 }, { foodId: rice.id, quantity: 150 }] })
    expect(ingredientsOf(changed, recipes)).toEqual([{ foodId: rice.id, quantity: 150 }])
    expect(nutritionOfMeal(changed, recipes, foods).kcal).toBe(525)
  })
  it('counts the day without judging it, and says what has no calories', () => {
    const entry = (kcal: number | null) => logFood({ date: '2027-01-05', slot: 'snack', mealId: null, name: 'Something', note: '', kcal, protein: null, photoId: null }, NOW)
    expect(eatenTotals([entry(300), entry(null)])).toEqual({ kcal: 300, protein: 0, withoutKcal: 1, days: 1 })
    expect(eatenTotals([])).toMatchObject({ kcal: 0, days: 0 })
    expect(weekReference(1500)).toBe(10_500)
    expect(weekReference(null)).toBeNull()
  })
  it('keeps where the calories of a packaged snack were read, and asks for them', () => {
    const bar = { name: 'Cereal bar', kcal: 180, source: 'label', slot: 'snack', date: '2027-01-05' } as const
    expect(logPackaged(bar, NOW)).toMatchObject({ name: 'Cereal bar', kcal: 180, note: 'Calories from the label', mealId: null })
    expect(logPackaged({ ...bar, source: 'bitepal' }, NOW).note).toBe('Calories from BitePal')
    expect(() => logPackaged({ ...bar, kcal: null }, NOW)).toThrow('Write the calories')
  })
  it('keeps a meal and its ingredients when its recipe is deleted', () => {
    const [kept] = withoutRecipe([meal('2027-01-05')], [], bowl.id, recipes)
    expect(kept).toMatchObject({ name: 'Rice bowl', parts: [] })
    expect(ingredientsOf(kept!, new Map())).toEqual([{ foodId: rice.id, quantity: 100 }, { foodId: eggs.id, quantity: 1.5 }])
  })
})

describe('shopping', () => {
  it('makes one line for each ingredient, minus what is at home, in amounts a shop sells', () => {
    const atHome = editFood(rice, { ...rice, stock: 50 }, NOW)
    const list = shoppingList([atHome, eggs], kitchen({ meals: [meal('2027-01-05'), meal('2027-01-06')] }), '2027-01-02', '2027-01-10')
    expect(list.map(({ food, needed, buy, estimate }) => [food.name, needed, buy, estimate])).toEqual([['Eggs', 3, 3, null], ['Rice', 200, 150, null]])
  })
  it('stops asking for what you took, and uses it up when the meal is eaten', () => {
    const planned = meal('2027-01-05')
    const [line] = shoppingList([rice], kitchen({ meals: [planned] }), '2027-01-02', '2027-01-10')
    const bought = { ...takeFood(line!, LATER, []), quantity: 500, price: 150 }
    const after = kitchen({ meals: [planned], items: [bought] })
    expect(shoppingList([rice], after, '2027-01-02', '2027-01-10')[0]!.buy).toBe(0)
    const eaten = eatPlanned(planned, recipes, foods, '2027-01-05T12:00:00Z')
    expect(stockNow([rice], { ...after, log: [eaten] }).get(rice.id)).toBe(400)
  })
  it('keeps what a meal used, whatever happens to its recipe later', () => {
    const stocked = editFood(rice, { ...rice, stock: 1000 }, NOW)
    const cooked = cook(meal('2027-01-05'), [], recipes, LATER)
    const bigger = byId([{ ...bowl, ingredients: [{ foodId: rice.id, quantity: 900 }] }])
    const left = (meals: PlannedMeal[], known: typeof recipes) => stockNow([stocked], { meals, log: [], items: [], recipes: known }).get(rice.id)
    expect([left([cooked], recipes), left([cooked], bigger), left([cooked], new Map())]).toEqual([900, 900, 900])
    // A meal from before this was written down gets it when its recipe changes.
    const old = { ...cooked, used: null }
    expect(usedUnwritten([old, cooked, meal('2027-01-06')], [], bowl.id, recipes)).toEqual([cooked])
    expect(left(withoutRecipe([old], [], bowl.id, recipes), new Map())).toBe(900)
  })
  it('counts only what happened after you last looked in the cupboard', () => {
    const counted = editFood(rice, { ...rice, stock: 80 }, '2027-01-06T10:00:00Z')
    const old = { id: 'x', foodId: rice.id, name: 'Rice', quantity: 500, estimate: null, price: null, boughtAt: LATER, tripId: null }
    expect(stockNow([counted], kitchen({ items: [old], meals: [meal('2027-01-05', { cookedAt: LATER })] })).get(rice.id)).toBe(80)
  })
  it('estimates with the last price you paid, and never invents one', () => {
    const priced = { ...rice, price: 300, priceFor: 1000 }
    expect(unitPrice(rice, [])).toBeNull()
    expect(unitPrice(priced, [])).toBe(0.3)
    const paid = { id: 'x', foodId: rice.id, name: 'Rice', quantity: 500, estimate: null, price: 100, boughtAt: LATER, tripId: null }
    expect(unitPrice(priced, [paid])).toBe(0.2)
  })
  it('compares a trip with the expenses that paid it', () => {
    const trip = { id: 'trip', date: '2027-01-02', store: '' }
    const item = { id: 'x', foodId: rice.id, name: 'Rice', quantity: 500, estimate: 2000, price: null, boughtAt: LATER, tripId: 'trip' }
    expect(tripSummary(trip, [item, { ...item, estimate: null }], [])).toEqual({ estimate: 2000, withoutEstimate: 1, actual: null })
    expect(tripSummary(trip, [item], [spend({ amount: 2500, account: 'meal_card', tripId: 'trip' }), spend({ amount: 300, tripId: 'trip' })]).actual).toBe(2800)
  })
})

describe('buying whole packs', () => {
  const cucumber = food({ name: 'Cucumber', aisle: 'fruit and vegetables', pack: 350, packName: 'cucumber', price: 110, priceFor: 350 })
  const salad = recipe({ name: 'Salad', servings: 1, ingredients: [{ foodId: cucumber.id, quantity: 100 }] })
  const saladOn = (date: string, changes: Partial<PlannedMeal> = {}) => ({ ...planMeal({ date, slot: 'lunch' as const, name: 'Salad', parts: [{ recipeId: salad.id, portions: 1 }] }), ...changes })
  const larder = (changes: Partial<Parameters<typeof stockNow>[1]> = {}) => kitchen({ recipes: byId([salad]), ...changes })
  const list = (meals: PlannedMeal[], one = cucumber, items: ReturnType<typeof takeFood>[] = []) => shoppingList([one], larder({ meals, items }), '2027-01-02', '2027-01-10')[0]!

  it('charges the whole cucumber when a recipe needs a part of it', () => {
    expect(list([saladOn('2027-01-05')])).toMatchObject({ needed: 100, buy: 350, left: 250, estimate: 110 })
    expect(costToCook(salad.ingredients, byId([cucumber]), new Map(), [])).toEqual({ amount: 110, unknown: 0 })
  })
  it('shares one cucumber between meals, and buys a second only when the first is not enough', () => {
    const days = ['04', '05', '06', '07'].map((d) => saladOn(`2027-01-${d}`))
    expect(list(days.slice(0, 3))).toMatchObject({ buy: 350, estimate: 110 })
    expect(list(days)).toMatchObject({ buy: 700, estimate: 220, left: 300 })
  })
  it('keeps the rest at home and uses it before buying again', () => {
    const [first, second] = [saladOn('2027-01-04'), saladOn('2027-01-06')]
    const taken = { ...takeFood(list([first]), LATER, []), price: 120 }
    const cooked = { ...first, cookedAt: '2027-01-04T10:00:00Z' }
    expect(pantryOf([cucumber], larder({ meals: [cooked], items: [taken] }), '2027-01-05')).toMatchObject([{ atHome: 250, free: 250 }])
    expect(list([cooked, second], cucumber, [taken])).toMatchObject({ atHome: 250, buy: 0, estimate: 0 })
    expect(pantryOf([cucumber], larder({ meals: [cooked, second], items: [taken] }), '2027-01-05')).toMatchObject([{ atHome: 250, free: 150 }])
  })
  it('does not buy a second can for the last spoonful', () => {
    expect(purchaseOf(cucumber, 355, 0, [])).toEqual({ quantity: 350, cost: 110 })
    expect(purchaseOf(cucumber, 355, 350, [])).toEqual({ quantity: 0, cost: 0 })
  })
  it('says a cost is unknown, instead of too low, when nobody knows how it is sold', () => {
    expect(list([saladOn('2027-01-05')], { ...cucumber, pack: null, packName: '' }).estimate).toBeNull()
  })
  it('a price you write today wins over one you paid before, and the other way round', () => {
    const paid = { ...takeFood(list([saladOn('2027-01-05')]), LATER, []), price: 140 }
    expect(purchaseOf(cucumber, 100, 0, [paid]).cost).toBe(140)
    const corrected = editFood(cucumber, { ...cucumber, price: 90 }, '2027-01-03T10:00:00Z')
    expect(purchaseOf(corrected, 100, 0, [paid]).cost).toBe(90)
  })
  it('counts in a week only what the days before it leave to buy', () => {
    const meals = [saladOn('2027-01-02'), saladOn('2027-01-05'), saladOn('2027-01-06'), saladOn('2027-01-07')]
    expect(costOfWeek([cucumber], larder({ meals }), '2027-01-02', weekOf('2027-01-05')).amount).toBe(110)
    expect(costOfWeek([cucumber], larder({ meals: meals.slice(0, 2) }), '2027-01-02', weekOf('2027-01-05')).amount).toBe(0)
  })
})

const spend = (changes: Partial<TransactionInput>, now = LATER): Transaction =>
  createTransaction({ kind: 'expense', amount: 1000, currency: 'EUR', category: 'groceries', description: '', date: '2027-01-02', ...changes }, now)

describe('meal card', () => {
  const settings = { ...NO_SETTINGS, cardLimit: 2500, cardBalance: 10000, cardBalanceAt: NOW }
  it('works on Saturday, not on Sunday, and up to its limit of the day', () => {
    expect(cardOn('2027-01-02', settings, 0, 10000)).toEqual({ usable: 2500, reason: null })
    expect(cardOn('2027-01-02', settings, 1500, 10000).usable).toBe(1000)
    expect(cardOn('2027-01-02', settings, 0, 700).usable).toBe(700)
    expect(cardOn('2027-01-02', settings, 0, null)).toEqual({ usable: 2500, reason: null }) // never checked is not empty
    expect(cardOn('2027-01-03', settings, 0, 10000).usable).toBe(0)
  })
  it('refuses what the card would refuse, but not the same expense edited', () => {
    const lunch = spend({ amount: 1500, account: 'meal_card' })
    expect(() => assertCard(spend({ amount: 1100, account: 'meal_card' }), settings, [lunch])).toThrow('€10.00 more')
    expect(() => assertCard({ ...lunch, amount: 2500 }, settings, [lunch])).not.toThrow()
    expect(() => assertCard(spend({ account: 'meal_card', date: '2026-12-27' }), settings, [])).toThrow('Sundays')
    expect(() => assertCard(spend({ account: 'meal_card', category: 'fun' }), settings, [])).toThrow('only pays for groceries')
    expect(() => assertCard(spend({ amount: 9999 }), settings, [])).not.toThrow()
  })
  it('follows its own balance and leaves the money you can spend on anything alone', () => {
    const transactions = [spend({ amount: 2000, account: 'meal_card' }), spend({ kind: 'income', amount: 5000, account: 'meal_card', category: 'other' }), spend({ amount: 900, account: 'meal_card' }, '2027-01-02T09:00:00Z'),
      spend({ amount: 700, account: 'meal_card', date: '2026-12-30' }), spend({ amount: 400 })]
    expect(cardBalance(settings, transactions)).toBe(13000)
    expect(monthOutlook(transactions, [], '2027-01-01')[0]).toMatchObject({ spent: 400, received: 0 })
  })
})

describe('cooking ahead', () => {
  const SUNDAY = '2027-01-03'
  const cook = (r: Recipe, dates: string[], log: Parameters<typeof prepPlan>[1] = []) =>
    prepPlan(dates.map((date) => planMeal({ date, slot: 'lunch', name: r.name, parts: [{ recipeId: r.id, portions: 1 }] })), log, byId([r]), foods, SUNDAY)
  it('keeps two days in the fridge at most and freezes the rest', () => {
    const { batches, fresh } = cook({ ...bowl, fridgeDays: 5, freezerMonths: 2 }, ['2027-01-04', '2027-01-05', '2027-01-07'])
    expect(batches[0]!.portions).toBe(3)
    expect(batches[0]!.meals.map((m) => [m.keep, m.thawOn])).toEqual([['fridge', null], ['fridge', null], ['freezer', '2027-01-06']])
    expect(fresh).toEqual([])
  })
  it('leaves for its own day what would not keep', () => {
    const { batches, fresh } = cook({ ...bowl, fridgeDays: 1, freezerMonths: 0 }, ['2027-01-04', '2027-01-06'])
    expect(batches[0]!.portions).toBe(1)
    expect(fresh.map((m) => m.date)).toEqual(['2027-01-06'])
  })
  it('leaves the weekend for the weekend, unless that recipe is being cooked anyway', () => {
    const frozen = { ...bowl, freezerMonths: 2 }
    expect(cook(frozen, ['2027-01-09']).batches).toEqual([])
    expect(cook(frozen, ['2027-01-09', '2027-01-06']).batches[0]!.portions).toBe(2)
  })
  it('starts with what cooks longest and prepares shared vegetables once', () => {
    const onion = food({ name: 'Onions', unit: 'piece', pieceGrams: 100, aisle: 'fruit and vegetables' })
    const stew = recipe({ name: 'Stew', cookMinutes: 90, servings: 1, ingredients: [{ foodId: onion.id, quantity: 2 }] })
    const soup = recipe({ name: 'Soup', cookMinutes: 20, servings: 1, ingredients: [{ foodId: onion.id, quantity: 1 }] })
    const meals = [soup, stew].map((r) => planMeal({ date: '2027-01-04', slot: 'lunch', name: r.name, parts: [{ recipeId: r.id, portions: 1 }] }))
    const { batches, together } = prepPlan(meals, [], byId([stew, soup]), byId([onion]), SUNDAY)
    expect(batches.map((b) => b.recipe.name)).toEqual(['Stew', 'Soup'])
    expect(together).toEqual([{ food: onion, quantity: 3, recipes: ['Stew', 'Soup'] }])
  })
})

describe('ideas and suggestions', () => {
  const ideas = ideaRecipes([], [], [])
  const everyFood = byId(ideas.foods)
  const week = weekOf('2027-01-04')
  const context = (changes: Partial<FoodData> = {}) => {
    const data = { ...EMPTY, ...changes }
    return { food: data, ideas: ideaRecipes(data.foods, data.recipes, data.settings.hiddenIdeas), activities: [], modes: {}, rejected: {} }
  }
  it('has only complete recipes, with believable calories wherever every ingredient is known', () => {
    for (const r of ideas.recipes) {
      expect(createRecipe(r).name).toBe(r.name)
      expect(r.steps.length, r.name).toBeGreaterThan(0)
      const { kcal } = nutritionPerServing(r, everyFood)
      if (kcal !== null && r.kind === 'meal') expect(kcal, r.name).toBeGreaterThan(250)
      if (kcal !== null) expect(kcal, r.name).toBeLessThan(950)
    }
    expect(ideas.recipes.filter((r) => r.ingredients.some((i) => everyFood.get(i.foodId)!.name === 'Rice') && r.mealPrep).every((r) => r.fridgeDays === 1)).toBe(true)
  })
  it('fills an empty week with variety, and gives the same week again', () => {
    const first = suggestWeek(week, context())
    expect(first).toHaveLength(28)
    expect(suggestWeek(week, context()).map((p) => p.name)).toEqual(first.map((p) => p.name))
    const dinners = first.filter((p) => p.slot === 'dinner').map((p) => p.key)
    expect(new Set(dinners).size).toBe(7)
    const times = (key: string) => first.filter((p) => p.key === key && p.slot !== 'breakfast').length
    expect(Math.max(...first.map((p) => times(p.key)))).toBeLessThanOrEqual(2)
  })
  it('never suggests what you do not eat, and keeps strong smells out of the office', () => {
    const settings = { ...NO_SETTINGS, dislikes: ['Eggs', 'avocado'], notAtWork: ['chickpeas'] }
    const { ideas, ...rest } = context({ settings })
    const names = new Map(ideas.foods.map((f) => [f.id, f.name]))
    const proposals = suggestWeek(week, { ...rest, ideas })
    const contents = (p: (typeof proposals)[number]) => p.parts.flatMap((r) => r.ingredients.map((i) => names.get(i.foodId)!)).join()
    expect(proposals.some((p) => /Eggs|Avocado/.test(contents(p)))).toBe(false)
    expect(proposals.filter((p) => p.slot === 'lunch' && p.date < '2027-01-09').every((p) => p.parts.every((r) => r.office) && !/Chickpeas/.test(contents(p)))).toBe(true)
  })
  it('still cooks with olive oil for someone who does not eat olives', () => {
    expect(suggestWeek(week, context({ settings: { ...NO_SETTINGS, dislikes: ['olives'] } }))).toHaveLength(28)
  })
  it('talks about cooking on Sunday only while that Sunday is still to come', () => {
    const says = (from: string) => suggestWeek(week, context(), from).some((p) => p.reasons.some((r) => r.includes('cook on Sunday')))
    expect(says('2027-01-03')).toBe(true)
    expect(says('2027-01-04')).toBe(false)
  })
  it('comes back to a pack that is already open, and says so', () => {
    const plan = suggestWeek(week, context())
    expect(plan.some((p) => p.reasons.some((r) => /^Uses the rest of the .* from /.test(r)))).toBe(true)
  })
  it('knows how every one of its ingredients is sold', () => {
    expect(ideas.foods.filter((f) => f.pack === null).map((f) => f.name)).toEqual([])
  })
  it('does not plan raw meat that would wait too long in the fridge', () => {
    const chicken = { ...ideas.foods.find((f) => f.ideaKey === 'chicken')!, stock: 2000, stockAt: '2027-01-01T10:00:00Z' }
    const fromStock = suggestWeek(week, context({ foods: [chicken] })).filter((p) => p.reasons.some((r) => r.startsWith('Uses chicken')))
    expect(fromStock.length).toBeGreaterThan(0)
    expect(fromStock.every((p) => p.date <= week[2]!)).toBe(true)
  })
  it('suggests another one when you ask', () => {
    const [first] = suggestWeek(week, context())
    const next = suggestWeek(week, { ...context(), rejected: { [mealKey(first!.date, first!.slot)]: [first!.key] } })[0]!
    expect(next.key).not.toBe(first!.key)
  })
  it('keeps the meals you approved and looks for something quick on a busy evening', () => {
    const planned = planMeal({ date: week[0]!, slot: 'lunch', name: 'With Ana', parts: [] })
    const climbing = planActivity({ title: 'Climbing', category: 'movement', note: '', plannedDate: week[1]!, plannedStart: '18:30', plannedMinutes: 90, goalId: null })
    const proposals = suggestWeek(week, { ...context({ plannedMeals: [planned] }), activities: [climbing] })
    expect(proposals.some((p) => p.date === week[0] && p.slot === 'lunch')).toBe(false)
    const dinner = proposals.find((p) => p.date === week[1] && p.slot === 'dinner')!
    expect(dinner.reasons.join()).toContain('Climbing')
  })
  it('puts what you like first without filling the week with it', () => {
    const count = (likes: string[]) => suggestWeek(week, context({ settings: { ...NO_SETTINGS, likes } })).filter((p) => p.parts.some((r) => r.styles.includes('colombian'))).length
    expect(count(['colombian'])).toBeGreaterThan(count([]))
    expect(count(['colombian'])).toBeLessThan(14)
  })
  it('never suggests a draft', () => {
    const draft = recipe({ name: 'Only a name', slots: ['breakfast', 'lunch', 'dinner', 'snack'], favourite: true })
    expect(suggestWeek(week, context({ recipes: [draft] })).some((p) => p.name === 'Only a name')).toBe(false)
  })
  it('saves the recipe and the ingredients with the first meal, and reuses them afterwards', () => {
    const start = context()
    const proposal = suggestWeek(week, start)[0]!
    const planned = planMeal({ date: proposal.date, slot: proposal.slot, name: proposal.name, parts: proposal.parts.map((r) => ({ recipeId: r.id, portions: 1 })) })
    const saved = acceptAll([{ proposal, meal: planned }], start.food, start.ideas)
    expect(ingredientsOf(planned, byId(saved.recipes)).every((i) => saved.foods.some((f) => f.id === i.foodId))).toBe(true)
    const again = ideaRecipes(saved.foods, saved.recipes, [])
    expect(again.recipes.some((r) => saved.recipes.some((s) => s.ideaKey === r.ideaKey))).toBe(false)
    expect(again.foods.some((f) => saved.foods.some((s) => s.ideaKey === f.ideaKey))).toBe(false)
  })
  it('plans the next week from Thursday', () => {
    expect(weekToPlan('2026-12-30')[0]).toBe('2026-12-28')
    expect(weekToPlan('2026-12-31')[0]).toBe('2027-01-04')
  })
  it('reads a disliked word in singular or plural', () => {
    expect(mentions('Potato gnocchi', ['potatoes'])).toBe(true)
    expect(mentions('Eggs', ['egg'])).toBe(true)
    expect(mentions('Rice', ['', ' '])).toBe(false)
  })
})
