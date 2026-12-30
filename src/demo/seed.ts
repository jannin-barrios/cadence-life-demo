import { complete, lastDayOf, logExtra, logMinutes, recordFacts, planActivity, skip, type Activity, type Category, type Commitment } from '../domain/activity'
import { aimFor, createMilestone, reach, tripMilestones } from '../domain/milestone'
import { createAnnualGoal, setImages, type AnnualGoal } from '../domain/annualGoal'
import type { AllData } from '../domain/backup'
import { addDays, dateInParis, nowInstant, weekdayOf, monthRange } from '../domain/dates'
import { NO_DAY_SETTINGS } from '../domain/days'
import { NO_FOOD } from '../domain/food/data'
import type { Photo } from '../domain/food/food'
import { byId, createRecipe, NO_SETTINGS, type Slot } from '../domain/food/food'
import { ideaRecipes } from '../domain/food/ideas'
import { eatPlanned, logFood, planMeal } from '../domain/food/meals'
import { checkDay } from '../domain/dayCheck'
import type { WaterDay } from '../domain/water'
import { createGoal, type Goal } from '../domain/goal'
import { allocate, createCategory, NO_BUDGET, type BudgetCategory, type BudgetMove, type CategoryInput } from '../domain/budget'
import { createBook, logReading, NO_READING_SETTINGS, type Book, type BookInput, type ReadingSession } from '../domain/reading'
import { createMove, createPocket, type Pocket, type PocketMove } from '../domain/savings'
import { createTransaction, type Transaction } from '../domain/money'
import { createRoutine, MODES, suggestActivities, type Mode, type Routine, type RoutineInput } from '../domain/routine'
import { createScheduled, type ScheduledPayment } from '../domain/scheduled'
import { PICTURES } from './pictures'

/** Everything here is invented: the person, their week, their routines and their bills. */
export function demoData(today = dateInParis(), now = nowInstant()): AllData {
  const goals = demoGoals(today)
  const { pockets, pocketMoves } = demoSavings(today, now)
  const { budgetCategories, budgetMoves } = demoBudget(today, now, pockets[0]!)
  const { annualGoals, photos } = demoBoard(demoAnnualGoals(today, now, pockets[0]!))
  const routines = demoRoutines(today, annualGoals, goals[0]!)
  const scheduledPayments = demoPayments(today)
  const food = demoFood(today, now)
  return {
    activities: [...demoHistory(routines, today, now), ...demoActivities(today, now, goals[0]!.id)],
    ...food, photos,
    routines, goals, annualGoals, pockets, pocketMoves, budgetCategories, budgetMoves, dayChecks: [checkDay(addDays(today, -1), 'spending', now, today)], waterDays: demoWater(today), ...demoReading(today, now), scheduledPayments, transactions: demoMoney(today, now, food.shoppingTrips[0]!.id), ...demoDays(today),
  }
}

/** The last days of water, in millilitres. Today has had three glasses so far. */
const demoWater = (today: string): WaterDay[] =>
  [2000, 1500, 2250, 2000, 1750, 2100, 750].map((ml, i, all) => ({ id: crypto.randomUUID(), date: addDays(today, i - all.length + 1), ml, targetMl: 2000 }))

const STUDIO = { id: '5a5a5a5a-0000-4000-8000-000000000001', name: 'Pottery studio', minutes: 15 }

/** An invented week: work from Monday to Wednesday, school on Thursday and Friday. Today is a day of work, whatever the weekday is. */
function demoDays(today: string): Pick<AllData, 'modes' | 'daySettings'> {
  return {
    modes: { [today]: { mode: 'work', countsAs: null, relaxed: true } },
    daySettings: { ...NO_DAY_SETTINGS, weeks: [{ from: today, days: ['work', 'work', 'work', 'school', 'school', null, null] }], workCommute: 20, schoolCommute: 30, places: [STUDIO] },
  }
}

const WEEKS_OF_HISTORY = 5

const unconfirmed = { milestones: [], achievedOn: null }
/** An invented trip: a budget, and what is really put aside so far. */
function demoSavings(today: string, now: string): { pockets: Pocket[]; pocketMoves: PocketMove[] } {
  const lisbon = createPocket({ name: 'Lisbon', target: 60000, note: 'Train, four nights and one fado evening.' }, 'EUR')
  const add = (daysAgo: number, amount: number) => createMove({ pocketId: lisbon.id, kind: 'in', amount, date: addDays(today, -daysAgo), note: '' }, now)
  return { pockets: [lisbon], pocketMoves: [add(40, 12000), add(12, 9000)] }
}

const demoAnnualGoals = (today: string, now: string, lisbon: Pocket): AnnualGoal[] => {
  const year = Number(today.slice(0, 4))
  const day = addDays(today, -9)
  return [
    createAnnualGoal({ title: 'Swim 60 times', category: 'movement', note: 'To cross the lake next summer.', year, measure: 'sessions', target: 60, ...unconfirmed }),
    createAnnualGoal({ title: 'Make a full tea set', category: 'learning', note: 'Forty hours at the wheel.', year, measure: 'minutes', target: 2400, ...unconfirmed }),
    createAnnualGoal({ title: 'Feel less rushed', category: 'personal', note: '', year, measure: 'none', target: null, countsWater: true, ...unconfirmed }),
    createAnnualGoal({ title: 'Order dinner in Italian', category: 'learning', note: 'In a small place, without the menu in English.', year, measure: 'milestones', target: null, achievedOn: null,
      milestones: [
        reach(createMilestone({ title: 'Say numbers and prices' }), day, 'Bought peaches at the market without English.', now, today),
        ...['Ask for the menu of the day', 'Order for two people', 'A whole dinner'].map((title) => createMilestone({ title })),
      ] }),
    createAnnualGoal({ title: 'Swim the lake', category: 'movement', note: 'Two kilometres, from the pier to the boathouse.', year, measure: 'milestones', target: null, achievedOn: null,
      milestones: [
        createMilestone({ title: 'Ten morning swims', rule: { kind: 'sessions', exercises: ['swimming'], count: 10 }, byItself: true }),
        ...[1, 1.5].map((km) => createMilestone({ title: `Swim ${km} km without stopping`, rule: { kind: 'distance', exercise: 'swimming', km }, byItself: true })),
        createMilestone({ title: 'Swim across the lake', rule: { kind: 'distance', exercise: 'swimming', km: 2 } }), // it asks: only you know whether it was the lake
      ] }),
    createAnnualGoal({ title: 'A trip to Lisbon', category: 'personal', note: 'Tiles, trams and the river.', year, measure: 'milestones', target: null, achievedOn: null, milestones: tripMilestones('Lisbon', lisbon.id).map((m) => (m.title === 'Book it' ? aimFor(m, addDays(today, 2)) : m)) }),
  ]
}

/** What each goal of the demo looks like. Drawings, because this person is invented. */
const BOARD: [picture: keyof typeof PICTURES, alt: string][][] = [
  [['lake', 'Swimming across a lake in the morning'], ['lane', 'A swimmer in a lane, from above']],
  [['tea', 'A teapot with two bowls'], ['vase', 'A clay vase with small flowers']],
  [],
  [['table', 'A plate of pasta on a checked tablecloth'], ['window', 'A window that opens to the hills']],
]
function demoBoard(goals: AnnualGoal[]): { annualGoals: AnnualGoal[]; photos: Photo[] } {
  const photos: Photo[] = []
  const annualGoals = goals.map((goal, i) => setImages({ ...goal, position: i }, (BOARD[i] ?? []).map(([picture, alt]) => {
    const photo: Photo = { id: crypto.randomUUID(), data: PICTURES[picture].data, origin: 'generated' }
    photos.push(photo)
    return { photoId: photo.id, alt, ratio: PICTURES[picture].ratio }
  })))
  return { annualGoals, photos }
}

/** The past weeks of the routines: mostly done, sometimes skipped or in part, sometimes without a record. */
function demoHistory(routines: Routine[], today: string, now: string): Activity[] {
  const past = (some: Routine[]) => suggestActivities(some, {}, [], addDays(today, -7 * WEEKS_OF_HISTORY), addDays(today, -1)).filter((a) => lastDayOf(a) < today)
  // Workouts say how they felt, because the next one depends on it.
  const workouts = past(routines.filter((r) => r.workout)).map((a, i) => ({
    ...recordFacts(a, { minutes: a.plannedMinutes, partial: false, completedOn: a.plannedDate, log: a.tracking === 'run' ? { effort: 3 + (i % 2), pain: 'none', distance: Math.round(31 + i) / 10 } : { effort: 5, pain: 'none' } }, now),
  }))
  return [...workouts, ...past(routines.filter((r) => !r.workout)).flatMap((a, i) => {
    if (i % 9 === 4) return []
    if (i % 7 === 3) return [skip(a)]
    if (i % 11 === 6 && a.plannedMinutes !== null) return [{ ...logMinutes(complete(a, now), Math.round(a.plannedMinutes / 2)), partial: true }]
    const done = logMinutes(complete(a, now), a.plannedMinutes)
    return [a.title === 'Morning swim' ? { ...done, log: { ...done.log, distance: Math.round(6 + i / 5) / 10 } } : done]
  })]
}

function demoPayments(today: string): ScheduledPayment[] {
  const add = (name: string, amount: number, category: string, daysAhead: number, frequency: ScheduledPayment['frequency'], paidFrom: string) =>
    createScheduled({ name, amount, currency: 'EUR', category, frequency, paidFrom, firstDue: addDays(today, daysAhead), endsOn: null, remindDays: 3 })
  return [
    add('Phone plan', 1299, 'subscriptions', 0, 'monthly', 'Everyday account'),
    add('Pottery studio', 4500, 'learning', 5, 'monthly', 'Everyday account'),
    add('Bike insurance', 6200, 'transport', 40, 'yearly', ''),
    { ...add('Water bill', 1, 'housing', 9, 'quarterly', ''), amount: null }, // not known until it comes
    createScheduled({ kind: 'income', fundsNextMonth: true, name: 'Bakery website, upkeep', amount: 35000, currency: 'EUR', category: 'freelance', paidFrom: 'Everyday account', frequency: 'monthly', firstDue: monthRange(today).to, endsOn: null, remindDays: null }),
  ]
}

/** A small budget: some of it from this month, and one part that the trip gets. */
function demoBudget(today: string, now: string, lisbon: Pocket): { budgetCategories: BudgetCategory[]; budgetMoves: BudgetMove[] } {
  const { from: month } = monthRange(today)
  const plan = { ...NO_BUDGET, categories: [] as BudgetCategory[], moves: [] as BudgetMove[] }
  const add = (name: string, amount: number, covers: string[], more: Partial<CategoryInput> = {}) => {
    const category = createCategory({ name, currency: 'EUR', kind: 'spending', covers, pocketId: null, rollover: 'release', ...more }, plan, month)
    plan.categories.push(category)
    plan.moves.push(allocate(category, amount, month, plan, now)!)
  }
  add('Groceries', 3500, ['groceries'])
  add('Leisure', 1000, ['fun', 'eating out'])
  add('Pottery', 6000, ['learning'], { rollover: 'keep' })
  add('Phone and water', 1300, ['subscriptions', 'housing'])
  add('Lisbon', 6000, [], { kind: 'savings', pocketId: lisbon.id })
  return { budgetCategories: plan.categories, budgetMoves: plan.moves }
}

/** Invented books by invented authors, and three weeks of reading on the way to work. */
function demoReading(today: string, now: string): Pick<AllData, 'books' | 'readingSessions' | 'readingSettings'> {
  const books: Book[] = []
  const readingSessions: ReadingSession[] = []
  const add = (title: string, author: string, language: Book['language'], genre: string, total: number, more: Partial<BookInput> = {}) => {
    books.push(createBook({ title, author, language, genre, unit: 'pages', total, startAt: 0, status: 'want', startedOn: null, halfOn: null, targetOn: null, finishedOn: null, rating: null, level: null, review: '', note: '', photoId: null, ...more }, books))
    return books.length - 1
  }
  const read = (at: number, daysAgo: number, toAt: number, minutes: number | null) => {
    const fromAt = readingSessions.filter((s) => s.bookId === books[at]!.id).at(-1)?.toAt ?? 0
    const { book, session } = logReading(books[at]!, { date: addDays(today, -daysAgo), fromAt, toAt, minutes }, false, now, today)
    books[at] = book
    readingSessions.push(session)
  }
  const skates = add('Un verano en la pista nueve', 'Lía Montalvo Rey', 'es', 'Sports romance', 336, { status: 'reading', targetOn: addDays(today, 24) })
  const cups = add('Deux tasses sous la verrière', 'Odile Marchenoir', 'fr', 'Contemporary romance', 248, { status: 'reading', level: 'easy', halfOn: addDays(today, 18), targetOn: addDays(today, 32) })
  for (const [daysAgo, to, minutes] of [[20, 24, 30], [17, 52, 35], [13, 80, 30], [10, 112, 40], [6, 141, 35], [3, 168, 30], [1, 192, 30]] as const) read(skates, daysAgo, to, minutes)
  for (const [daysAgo, to, minutes] of [[12, 10, 30], [8, 22, 35], [2, 33, 30]] as const) read(cups, daysAgo, to, minutes)
  add('La corona de sal y hiedra', 'Inés Valdaura', 'es', 'Romantasy', 512, { level: 'fair', halfOn: addDays(today, 53), targetOn: addDays(today, 74) })
  add('Les patineuses du lac gris', 'Maud Terrenoire', 'fr', 'Romantasy', 430, { level: 'hard' })
  add('La repostera del tranvía', 'Noa Ferrandis', 'es', 'Contemporary romance', 290)
  add('The Tuesday Ferry Club', 'Hattie Lorne', 'en', 'Contemporary romance', 304, { status: 'paused', startAt: 88 })
  add('Diez cartas para Olivia', 'Lía Montalvo Rey', 'es', 'YA romance', 272, { status: 'finished', startedOn: addDays(today, -52), finishedOn: addDays(today, -24), rating: 5, note: 'The letters in the lighthouse.' })
  add('El último set', 'Bruno Castelar', 'es', 'Sports romance', 318, { status: 'finished', finishedOn: addDays(today, -61), rating: 4 })
  return {
    books, readingSessions,
    readingSettings: { ...NO_READING_SETTINGS, windows: { work: { minutes: 15, isDriving: false }, school: { minutes: 25, isDriving: false } }, homeMinutes: [0, 0, 0, 0, 0, 20, 30], genres: ['Contemporary romance', 'Sports romance', 'Romantasy', 'YA romance'], languages: ['es', 'fr'] },
  }
}

const demoGoals = (today: string): Goal[] => [
  createGoal({ title: 'Italian', category: 'learning', weeklyMinutes: 120, sessionMinutes: 30, startsOn: addDays(today, -7), endsOn: null, modes: [...MODES] }),
  createGoal({ title: 'Bakery website', category: 'work', weeklyMinutes: 240, sessionMinutes: null, startsOn: addDays(today, -7), endsOn: null, modes: ['work', 'school'] }),
  createGoal({ title: 'Move often', category: 'movement', weeklyMinutes: null, sessions: { target: 3, exercises: ['swimming', 'dance', 'other'], shortest: 15, countsPartial: true }, sessionMinutes: null, startsOn: addDays(today, -7), endsOn: null, modes: [...MODES] }),
]

function demoMoney(today: string, now: string, marketTrip: string): Transaction[] {
  const add = (daysAgo: number, kind: Transaction['kind'], amount: number, currency: Transaction['currency'], category: string, description = '') =>
    createTransaction({ kind, amount, currency, category, description, date: addDays(today, -daysAgo) }, now)
  return [
    add(0, 'expense', 420, 'EUR', 'eating out', 'Coffee and a croissant'),
    { ...add(0, 'expense', 2365, 'EUR', 'groceries', 'Farmers market'), tripId: marketTrip },
    add(1, 'income', 18000, 'EUR', 'freelance', 'Bakery website, first part'),
    add(1, 'expense', 1500, 'EUR', 'learning', 'Pottery clay'),
    add(2, 'expense', 85000, 'COP', 'other', 'Flowers for an aunt in Medellín'),
    add(32, 'expense', 3990, 'EUR', 'transport', 'Train to the coast'),
  ]
}

function demoRoutines(today: string, [swimming, pottery, calm, italian, lake]: AnnualGoal[], italianAWeek: Goal): Routine[] {
  const weekly = (weekdays: number[], start: string | null, minutes: number | null, category: Category, title: string, goals: AnnualGoal[] = [], more: Partial<RoutineInput> = {}) =>
    createRoutine({
      title, category, note: '', weekdays, start, minutes, modes: [...MODES], variants: {}, commitment: 'flexible', everyWeeks: 1, everyDays: null, latest: null, monthWeek: null, annualGoalIds: goals.map((g) => g.id), goalId: null, placeId: null,
      priority: 'normal', remindMinutes: null, tracking: 'simple', startsOn: addDays(today, -7 * WEEKS_OF_HISTORY), endsOn: null, ...more,
    })
  const workAndSchool: Mode[] = ['work', 'school']
  const suggested = (routine: Routine): Routine => ({ ...routine, proposed: true, startsOn: today })
  return [
    weekly([1, 4], '07:15', 40, 'movement', 'Morning swim', [swimming!, lake!], { exercise: 'swimming', tracking: 'run', priority: 'high', remindMinutes: 30, variants: { vacation: { start: '09:30', minutes: 20 } } }),
    weekly([6], '11:00', 40, 'movement', 'Easy run by the canal', [], { exercise: 'running', tracking: 'run', workout: { template: 'easy-run', pacesFrom: today } }),
    weekly([5], '06:30', 20, 'movement', 'Core and long lines', [], { exercise: 'strength', workout: { template: 'core-lines', pacesFrom: null } }),
    weekly([3], '18:30', 60, 'learning', 'Pottery class', [pottery!], { modes: workAndSchool, tracking: 'class', priority: 'high', commitment: 'paid', placeId: STUDIO.id }),
    weekly([2, 5], '19:00', 30, 'learning', 'Italian practice', [italian!], { latest: '21:30', tracking: 'study', goalId: italianAWeek.id }),
    weekly([6], null, 60, 'food', 'Farmers market'),
    weekly([7], '17:00', 30, 'personal', 'Plan the week', [calm!]),
    weekly([7], null, null, 'money', 'Look back at the money of the month', [], { monthWeek: 5 }),
    weekly([], null, null, 'personal', 'Show one drawing to someone', [pottery!], { byWeek: true, note: 'A photo to a friend is enough. Tick it once they have seen it.' }),
    weekly([], null, null, 'work', 'Look for a shared studio', [], { byWeek: true, steps: ['Write down what it needs', 'Ask two places for their prices', 'Visit one of them'] }),
    suggested(weekly([2], null, 15, 'movement', 'Stretching on the mat', [], { exercise: 'recovery', note: 'Tuesday is the lightest day of the week.' })),
  ]
}

function demoActivities(today: string, now: string, italianId: string): Activity[] {
  const plan = (day: number, start: string | null, minutes: number, category: Category, title: string, note = '', goalId: string | null = null, commitment: Commitment = 'flexible') =>
    planActivity({ title, goalId, commitment, category, note, plannedDate: addDays(today, day), plannedStart: start, plannedMinutes: minutes })

  const breakfast = complete(plan(0, '08:00', 20, 'food', 'Breakfast and pack lunch'), now)

  return [
    breakfast,
    plan(0, '09:30', 90, 'work', 'Draft the bakery website brief', 'Start with the opening-hours page.'),
    plan(0, '13:00', 30, 'learning', 'Italian: ordering at a café', '', italianId),
    { ...plan(0, '18:45', 45, 'movement', 'Climbing with Sam', 'Goal: two easy routes without a rest.'), exercise: 'other' },
    plan(0, null, 15, 'money', 'Check the picnic budget'),
    logExtra(
      { title: 'Helped a neighbour move a sofa', category: 'personal', note: '', plannedDate: today, plannedStart: null, plannedMinutes: 25, goalId: null },
      now,
    ),
    plan(1, '10:00', 60, 'personal', 'Water the balcony garden'),
    { ...plan(2, '19:00', 75, 'movement', 'Beginner salsa'), exercise: 'dance' },
    ...[1, 2, 3, 4, 5, 6].filter((day) => weekdayOf(addDays(today, day)) === 4).flatMap((day) => [
      plan(day, '09:00', 90, 'learning', 'Art history', '', null, 'class'), plan(day, '13:30', 120, 'learning', 'Drawing studio', '', null, 'class'),
    ]),
  ]
}

/** Prices of an imaginary market, in cents. */
const DEMO_PRICES: Record<string, [price: number, forAmount: number]> = {
  egg: [240, 6], cod: [550, 250], feta: [360, 200], mozzarella: [150, 125], milk: [115, 1000], butter: [260, 250], bread: [280, 500], gnocchi: [190, 500], wheatTortilla: [180, 6],
  potato: [190, 1000], sweetPotato: [290, 1000], spinach: [180, 200], cucumber: [110, 350], cherryTomato: [220, 250], pepper: [90, 1], carrot: [15, 1], onion: [30, 1], garlic: [60, 10], lemon: [40, 1],
  banana: [30, 1], apple: [40, 1], berries: [390, 450], walnuts: [285, 150], oats: [170, 500], lentils: [160, 500], chickpeas: [110, 265], beans: [120, 250], tomatoPulp: [95, 400], oil: [690, 750],
}
const DEMO_PANTRY: Record<string, number> = { oats: 400, oil: 400, honey: 200, garlic: 5, egg: 4 }

function demoFood(today: string, now: string) {
  const everything = ideaRecipes([], [], [])
  const pick = (key: string, favourite = false) => ({ ...everything.recipes.find((r) => r.ideaKey === key)!, favourite })
  const [pancakes, oats, salad, burrito, stew, gnocchi, cod, apple] = [
    pick('banana-pancakes', true), pick('apple-oats'), pick('chickpea-feta-salad', true), pick('sweet-potato-burrito'), pick('lentil-stew'), pick('gnocchi-tomato', true), pick('cod-potatoes'), pick('apple-peanut'),
  ]
  const recipes = [pancakes, oats, salad, burrito, stew, gnocchi, cod, apple]
  const used = new Set(recipes.flatMap((r) => r.ingredients.map((i) => i.foodId)))
  const foods = everything.foods.filter((f) => used.has(f.id)).map((f) => {
    const [price, priceFor] = DEMO_PRICES[f.ideaKey!] ?? [null, null]
    const stock = DEMO_PANTRY[f.ideaKey!]
    return { ...f, price, priceFor, ...(stock ? { stock, stockAt: now } : {}) }
  })
  const draft = createRecipe({
    name: "Grandma's pumpkin soup", kind: 'meal', role: null, slots: ['dinner'], styles: ['everyday'], servings: 4, prepMinutes: null, cookMinutes: null, ingredients: [], steps: [],
    kcal: null, protein: null, fridgeDays: null, freezerMonths: null, office: false, mealPrep: false, favourite: false, note: 'Ask her how much ginger.', source: 'Grandma', photoId: null, drawing: null,
  })
  const plan = (days: number, slot: Slot, recipe: (typeof recipes)[number]) => planMeal({ date: addDays(today, days), slot, name: recipe.name, parts: [{ recipeId: recipe.id, portions: 1 }] })
  const breakfast = plan(0, 'breakfast', pancakes)
  const plannedMeals = [breakfast, plan(0, 'lunch', salad), plan(0, 'dinner', gnocchi), plan(1, 'breakfast', oats), plan(1, 'lunch', stew), plan(1, 'dinner', cod), plan(2, 'lunch', stew)]
  const market = { id: crypto.randomUUID(), date: today, store: 'Farmers market' }
  const bought = (key: string, quantity: number, estimate: number, price: number) => {
    const food = foods.find((f) => f.ideaKey === key)!
    return { id: crypto.randomUUID(), foodId: food.id, name: food.name, quantity, estimate, price, boughtAt: now, tripId: market.id }
  }
  return {
    ...NO_FOOD, foods, recipes: [...recipes, draft], plannedMeals, shoppingTrips: [market],
    shoppingItems: [bought('potato', 1000, 190, 210), bought('spinach', 400, 360, 350), bought('cod', 250, 550, 560), bought('feta', 200, 360, 390), bought('banana', 6, 180, 170), bought('berries', 450, 390, 395), bought('milk', 1000, 115, 120), bought('lemon', 2, 80, 85), bought('pepper', 1, 90, 85)],
    foodLog: [
      eatPlanned(breakfast, byId(recipes), byId(foods), now),
      logFood({ date: today, slot: 'snack', mealId: null, name: 'Croissant with coffee', note: 'With Sam, after the market.', kcal: null, protein: null, photoId: null }, now),
    ],
    foodSettings: { ...NO_SETTINGS, kcalTarget: 2000, weeklyBudget: 7000, likes: ['italian', 'chickpeas'], dislikes: ['olives'], notAtWork: ['cod'], cardLimit: 2000, cardBalance: 8600, cardBalanceAt: now },
  }
}
