import { describe, expect, it } from 'vitest'
import { createLocalRepository } from '../../src/data/localRepository'
import { fromBackup, toBackup, type AllData } from '../../src/domain/backup'
import { NO_FOOD } from '../../src/domain/food/data'
import { allocate, allocatedTo, createCategory, likeLastMonth, type BudgetPlan } from '../../src/domain/budget'
import { checklistOf, reopenedDays, type Sources } from '../../src/domain/checklist'
import { checkDay, isStillAll } from '../../src/domain/dayCheck'
import { byId, createFood, createRecipe, type Food } from '../../src/domain/food/food'
import { cook, cookPart, eatPlanned, isPartCooked, logFood, planMeal, uncookPart, usesOf, type PlannedMeal } from '../../src/domain/food/meals'
import { cookDayOf } from '../../src/domain/food/prep'
import { beforeCheck, cardBalance, keepStock, sharesCheckDay, shoppingList, stockNow, takeFood } from '../../src/domain/food/shopping'
import { NO_SETTINGS } from '../../src/domain/food/food'
import { createTransaction, type TransactionInput } from '../../src/domain/money'
import { idFrom, mayBe, twinOf } from '../../src/domain/sameOne'
import { createScheduled, monthOutlook, unpaid } from '../../src/domain/scheduled'
import { savedAfter, stampFor } from '../../src/domain/stamp'

const NOW = '2027-01-14T12:00:00.000Z'
const NOTHING: AllData = {
  ...NO_FOOD, foodSettings: null, activities: [], routines: [], goals: [], annualGoals: [], transactions: [], scheduledPayments: [], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [],
  books: [], readingSessions: [], readingSettings: null, dayChecks: [], waterDays: [], modes: {}, daySettings: null,
}
const DAY = '2027-01-14'
const spend = (changes: Partial<TransactionInput> = {}, at = NOW) => createTransaction({ kind: 'expense', amount: 1000, currency: 'EUR', category: 'eating out', description: 'Lunch', date: DAY, ...changes }, at)
const stamped = <T extends { id: string }>(record: T, revision: number): T => ({ ...record, stamp: stampFor(record.id, revision) })

describe('the same thing is one record', () => {
  it('gives the same id for the same facts, a real uuid, and another one for anything else', () => {
    expect(idFrom('take', 'a', 'b')).toBe(idFrom('take', 'a', 'b'))
    expect(idFrom('take', 'a', 'b')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/)
    const all = new Set<string>()
    for (let i = 0; i < 20_000; i++) all.add(idFrom('move', String(i))).add(idFrom('move', '1', String(i))).add(idFrom(`move${i}`))
    expect(all.size).toBe(60_000)
    expect(idFrom('ab', 'c')).not.toBe(idFrom('a', 'bc'))
  })
  it('notices a twin written moments ago, and not one of an hour ago', () => {
    const one = { id: 'a', name: 'Soup', recordedAt: NOW }
    expect(twinOf([one], { id: 'b', name: ' soup', recordedAt: '2027-01-14T12:05:00Z' }, ['name'])).toBe(one)
    expect(twinOf([one], { id: 'b', name: 'Soup', recordedAt: '2027-01-14T13:00:00Z' }, ['name'])).toBeNull()
    expect(twinOf([one], { ...one }, ['name'])).toBeNull() // itself
  })
  it('does not add the difference of a budget amount twice', () => {
    const empty: BudgetPlan = { categories: [], moves: [] }
    const food = createCategory({ name: 'Food', currency: 'EUR', kind: 'spending', covers: ['groceries'], rollover: 'release', pocketId: null }, empty, DAY)
    const plan = { ...empty, categories: [food] }
    const [first, second] = [allocate(food, 20000, DAY, plan, NOW)!, allocate(food, 20000, DAY, plan, '2027-01-14T12:00:01Z')!]
    expect(second.id).toBe(first.id)
    const next = { ...plan, moves: [first] }
    expect(allocate(food, 20000, DAY, next, NOW)).toBeNull()
    expect(allocatedTo(food.id, [first, allocate(food, 25000, DAY, next, NOW)!], '2027-01-01')).toBe(25000)
    expect(likeLastMonth('2027-02-01', 'EUR', next, NOW)[0]!.id).toBe(likeLastMonth('2027-02-01', 'EUR', next, '2027-02-01T09:00:00Z')[0]!.id)
  })
})

describe('what may be the same money', () => {
  const salary = { kind: 'income' as const, currency: 'EUR' as const, amount: 120000, category: 'salary', name: 'Salary' }
  const income = (changes: Partial<TransactionInput>) => spend({ kind: 'income', category: 'other', description: '', amount: 5000, ...changes })
  it('finds income by its kind, its name or a close amount', () => {
    expect(mayBe(income({ category: 'salary', amount: 90000 }), salary)).toBe(true)
    expect(mayBe(income({ description: 'January salary' }), salary)).toBe(true)
    expect(mayBe(income({ amount: 118740 }), salary)).toBe(true)
    expect(mayBe(income({}), salary)).toBe(false)
    expect(mayBe(income({ category: 'salary', currency: 'COP' }), salary)).toBe(false)
  })
  it('does not ask for every expense of the same kind', () => {
    const phone = { kind: 'expense' as const, currency: 'EUR' as const, amount: 1999, category: 'subscriptions', name: 'Phone' }
    expect(mayBe(spend({ category: 'subscriptions', amount: 2050, description: '' }), phone)).toBe(true)
    expect(mayBe(spend({ category: 'subscriptions', amount: 999, description: 'Music' }), phone)).toBe(false)
    expect(mayBe(spend({ category: 'fun', amount: 1999, description: 'Cinema' }), phone)).toBe(false)
  })
})

describe('late income', () => {
  const gift = createScheduled({ name: 'Gift', kind: 'income', amount: 30000, currency: 'EUR', category: 'family', frequency: 'once', firstDue: '2026-12-20', endsOn: null, paidFrom: '', remindDays: 0 })
  const open = unpaid([gift], [], DAY, '2027-01-31')
  it('is still to receive this month, and is not counted again in another one', () => {
    expect(monthOutlook([], open, DAY)[0]).toMatchObject({ stillToReceive: 30000 })
    expect(monthOutlook([], open, '2027-02-01', false)).toEqual([])
  })
})

describe('reviewed spending', () => {
  const review = stamped(checkDay(DAY, 'spending', NOW, DAY), 50)
  it('is still true for what was there, and not after an expense is written or changed', () => {
    expect(isStillAll(review, [stamped(spend(), 49)])).toBe(true)
    expect(isStillAll(review, [stamped(spend(), 49), stamped(spend(), 51)])).toBe(false)
    expect(savedAfter(spend(), review)).toBe(true) // on its way to storage
    expect(isStillAll({ ...review, stamp: undefined }, [stamped(spend(), 51)])).toBe(true) // you have just confirmed it
  })
  it('asks again and keeps the same record, so the day has one review', () => {
    const sources: Sources = { day: DAY, today: DAY, now: '22:00', activities: [], tasks: [], dues: [], paid: [], transactions: [stamped(spend(), 51)], plannedMeals: [], foodLog: [], checks: [review], water: null, deadlines: [], courses: [], readings: [] }
    expect(checklistOf(sources).find((it) => it.id.endsWith('spending'))).toMatchObject({ isSettled: false, check: review })
    expect(checkDay(DAY, 'spending', '2027-01-14T21:00:00Z', DAY, review)).toMatchObject({ id: review.id, stamp: review.stamp })
  })
  it('finds an earlier day that changed, and leaves alone income and other days', () => {
    expect(reopenedDays([review], [stamped(spend(), 51)], '2027-01-20')).toEqual([DAY])
    expect(reopenedDays([review], [stamped(spend({ kind: 'income', category: 'gift' }), 51), stamped(spend({ date: '2027-01-13' }), 52)], '2027-01-20')).toEqual([])
  })
  it('counts in what the browser keeps', async () => {
    const values = new Map<string, string>()
    const repository = createLocalRepository({ getItem: (k) => values.get(k) ?? null, setItem: (k, v) => void values.set(k, v) }, 'test', () => NOTHING)
    const [before, after] = [spend(), spend()]
    await repository.save({ transactions: [before] })
    await repository.save({ dayChecks: [checkDay(DAY, 'spending', NOW, DAY)] })
    const looks = async () => isStillAll((await repository.listDayChecks(DAY, DAY))[0]!, await repository.listTransactions(DAY, DAY))
    expect(await looks()).toBe(true)
    await repository.save({ transactions: [after] })
    expect(await looks()).toBe(false)
  })
})

describe('the cupboard', () => {
  const food = (name: string, stock: number): Food => createFood({ name, unit: 'g', pieceGrams: null, aisle: 'cupboard', kcal: 100, protein: 1, source: '', pack: null, packName: '', price: null, priceFor: null, stock }, '2027-01-10T10:00:00.000Z')
  const [rice, beans, oil] = [food('Rice', 500), food('Beans', 800), food('Oil', 300)]
  const part = (name: string, ingredients: { foodId: string; quantity: number }[]) => createRecipe({
    name, kind: 'component', role: 'carbs', slots: ['lunch'], styles: [], servings: 1, prepMinutes: 5, cookMinutes: 5, ingredients, steps: [], kcal: null, protein: null,
    fridgeDays: 3, freezerMonths: null, office: true, mealPrep: true, favourite: false, note: '', source: '', photoId: null, drawing: null,
  })
  const [plain, stew] = [part('Plain rice', [{ foodId: rice!.id, quantity: 100 }, { foodId: oil!.id, quantity: 10 }]), part('Stew', [{ foodId: beans!.id, quantity: 200 }, { foodId: oil!.id, quantity: 30 }])]
  const foods = [rice!, beans!, oil!]
  const recipes = byId([plain, stew])
  const plate = planMeal({ date: '2027-01-18', slot: 'lunch', name: 'Rice and beans', parts: [{ recipeId: plain.id, portions: 1 }, { recipeId: stew.id, portions: 1 }] })
  const at = (meals: PlannedMeal[], log: Parameters<typeof stockNow>[1]['log'] = [], all = foods) => { const s = stockNow(all, { meals, log, items: [], recipes }); return foods.map((f) => s.get(f.id)) }

  it('gives up each part when it is cooked, and the whole plate only once', () => {
    const half = cookPart(plate, stew.id, [], recipes, '2027-01-17T17:00:00.000Z')
    expect([isPartCooked(half, stew.id), isPartCooked(half, plain.id), half.cookedAt]).toEqual([true, false, null])
    expect(at([half])).toEqual([500, 600, 270])
    const whole = cookPart(half, plain.id, [], recipes, '2027-01-17T18:00:00.000Z')
    expect(whole.cookedAt).not.toBeNull()
    expect(at([whole])).toEqual([400, 600, 260])
    expect(at([half], [eatPlanned(half, recipes, byId(foods), '2027-01-18T12:00:00.000Z')])).toEqual([400, 600, 260]) // eaten before you ticked the rest
    expect(at([uncookPart(whole, plain.id, recipes)])).toEqual([500, 600, 270])
    expect(at([uncookPart(half, stew.id, recipes)])).toEqual([500, 800, 300])
    expect(usesOf(cook(plate, [], recipes, NOW), [], recipes)).toHaveLength(1)
  })
  it('asks the shop only for the parts that are not cooked', () => {
    const half = cookPart(plate, stew.id, [], recipes, '2027-01-17T17:00:00.000Z')
    const need = shoppingList(foods, { meals: [half], log: [], items: [], recipes }, '2027-01-17', '2027-01-20').map((l) => [l.food.name, l.needed])
    expect(Object.fromEntries(need)).toMatchObject({ Rice: 100, Oil: 10 })
    expect(Object.fromEntries(need)).not.toHaveProperty('Beans')
  })
  it('keeps what a cooked meal used when the meal leaves the plan', () => {
    const cooked = cook(plate, [], recipes, '2027-01-17T17:00:00.000Z')
    const larder = { meals: [cooked], log: [], items: [], recipes }
    const kept = keepStock(foods, larder, { ...larder, meals: [] }, '2027-01-17T19:00:00.000Z')
    expect(at([], [], foods.map((f) => kept.find((k) => k.id === f.id) ?? f))).toEqual(at([cooked]))
    expect(keepStock(foods, { ...larder, meals: [plate] }, { ...larder, meals: [] }, NOW)).toEqual([]) // nothing was cooked, so nothing changes
  })
  it('opens the cooking day that still waits to be finished', () => {
    const half = cookPart(plate, stew.id, [], recipes, '2027-01-17T17:00:00.000Z')
    expect(cookDayOf('2027-01-18', [half], [])).toBe('2027-01-17')
    expect(cookDayOf('2027-01-18', [plate], [])).toBe('2027-01-24')
    expect(cookDayOf('2027-01-18', [half], [eatPlanned(half, recipes, byId(foods), NOW)])).toBe('2027-01-24')
    expect(cookDayOf('2027-01-17', [half], [])).toBe('2027-01-17')
  })
  it('takes one line of the list once, and another one when more is needed', () => {
    const [line] = shoppingList([{ ...beans!, stock: 0 }], { meals: [plate], log: [], items: [], recipes }, '2027-01-14', '2027-01-20')
    const first = takeFood(line!, NOW, [])
    expect(takeFood(line!, '2027-01-14T12:00:01Z', []).id).toBe(first.id)
    expect(takeFood(line!, NOW, [first]).id).not.toBe(first.id)
  })
  it('is saved and brought back by a backup, with its cooked part', () => {
    const half = cookPart(plate, stew.id, [], recipes, '2027-01-17T17:00:00.000Z')
    const all = { ...NOTHING, foods, recipes: [plain, stew], plannedMeals: [half] }
    expect(fromBackup(toBackup(all, NOW)).plannedMeals).toEqual([half])
    const broken = { ...half, parts: [{ ...half.parts[0]!, cooked: { at: 'yesterday', used: [] } }] }
    expect(() => fromBackup(toBackup({ ...all, plannedMeals: [broken] }, NOW))).toThrow()
  })
  it('logs food you did not plan without touching any plan', () => {
    const entry = logFood({ date: DAY, slot: 'lunch', mealId: null, name: 'Soup', note: '', kcal: 300, protein: null, photoId: null }, NOW)
    expect(at([plate], [entry])).toEqual([500, 800, 300])
  })
})

describe('the meal card', () => {
  const settings = { ...NO_SETTINGS, cardLimit: 2500, cardBalance: 4000, cardBalanceAt: NOW }
  const lunch = spend({ account: 'meal_card' } as Partial<TransactionInput>, '2027-01-14T19:00:00.000Z')
  it('asks only on the day of the balance, and never takes away what the balance had already', () => {
    expect([sharesCheckDay(settings, DAY), sharesCheckDay(settings, '2027-01-15')]).toEqual([true, false])
    expect(cardBalance(settings, [lunch])).toBe(3000)
    expect(cardBalance(settings, [beforeCheck(lunch, settings)])).toBe(4000)
  })
})
