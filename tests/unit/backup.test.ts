import { createBook, logReading, NO_READING_SETTINGS } from '../../src/domain/reading'
import { expect, it } from 'vitest'
import { complete, planActivity, reschedule } from '../../src/domain/activity'
import { createAnnualGoal } from '../../src/domain/annualGoal'
import { fromBackup, toBackup, type AllData } from '../../src/domain/backup'
import { NO_DAY_SETTINGS } from '../../src/domain/days'
import { NO_FOOD } from '../../src/domain/food/data'
import { createFood, createRecipe, NO_SETTINGS } from '../../src/domain/food/food'
import { eatPlanned, planMeal } from '../../src/domain/food/meals'
import { createGoal } from '../../src/domain/goal'
import { createTransaction } from '../../src/domain/money'
import { createRoutine } from '../../src/domain/routine'
import { createScheduled, pay } from '../../src/domain/scheduled'
import { createMilestone, reach, settle } from '../../src/domain/milestone'
import { allocate, createCategory, NO_BUDGET } from '../../src/domain/budget'
import { checkDay } from '../../src/domain/dayCheck'
import { createMove, createPocket } from '../../src/domain/savings'
import { routineInput } from './samples'

const NOW = '2027-01-05T06:42:10Z'
const plan = planActivity({ title: 'Easy run', category: 'movement', note: '', plannedDate: '2027-01-05', plannedStart: '07:00', plannedMinutes: 30, goalId: null })
const swim60 = createAnnualGoal({ title: 'Swim 60 times', category: 'movement', note: '', year: 2027, measure: 'sessions', target: 60, milestones: [], achievedOn: null })
const lisbon = createPocket({ name: 'Lisbon', target: 60000, note: '' }, 'EUR')
const putAside = createMove({ pocketId: lisbon.id, kind: 'in', amount: 60000, date: '2027-01-04', note: '' }, NOW)
const seeLisbon = createAnnualGoal({
  title: 'See Lisbon', category: 'personal', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null,
  milestones: [
    createMilestone({ title: 'Save', group: 'Lisbon', rule: { kind: 'saved', pocketId: lisbon.id }, byItself: true }),
    reach(createMilestone({ title: 'Book' }), '2027-01-05', 'The ticket', NOW, '2027-01-05'),
    createMilestone({ title: 'Walk', rule: { kind: 'weeks', exercises: ['running'], perWeek: 2, weeks: 3, from: '2027-01-01', to: '2027-03-31' } }),
  ],
})
const saved = settle(seeLisbon, { activities: [], routines: [], goals: [], library: null, savings: { pockets: [lisbon], moves: [putAside], spent: [] } }, NOW)
const studio = createScheduled({ name: 'Studio', amount: 4500, currency: 'EUR', category: 'learning', paidFrom: 'Main', frequency: 'monthly', firstDue: '2027-01-05', endsOn: null, remindDays: 3 })
const rice = createFood({ name: 'Rice', unit: 'g', pieceGrams: null, aisle: 'cupboard', kcal: 350, protein: 7, source: 'Ciqual 9100', pack: 1000, packName: 'bag', price: 200, priceFor: 1000, stock: 300 }, NOW)
const photo = { id: crypto.randomUUID(), data: 'data:image/png;base64,AAAA', origin: 'upload' as const }
const riceBowl = createRecipe({ name: 'Rice bowl', kind: 'meal', role: null, slots: ['lunch'], styles: ['asian'], servings: 2, prepMinutes: 5, cookMinutes: 15, ingredients: [{ foodId: rice.id, quantity: 200 }], steps: ['Cook it.'], kcal: null, protein: null, fridgeDays: 1, freezerMonths: 1, office: true, mealPrep: true, favourite: true, note: '', source: '', photoId: photo.id, drawing: 'riceBowl' })
const lunch = planMeal({ date: '2027-01-05', slot: 'lunch', name: 'Rice bowl', parts: [{ recipeId: riceBowl.id, portions: 1 }] })
const trip = { id: crypto.randomUUID(), date: '2027-01-05', store: 'Market' }
const food = {
  foods: [rice], photos: [photo], recipes: [riceBowl], plannedMeals: [lunch], shoppingTrips: [trip],
  foodLog: [eatPlanned(lunch, new Map([[riceBowl.id, riceBowl]]), new Map([[rice.id, rice]]), NOW)],
  shoppingItems: [{ id: crypto.randomUUID(), foodId: rice.id, name: 'Rice', quantity: 1000, estimate: 200, price: 210, boughtAt: NOW, tripId: trip.id }],
  foodSettings: { ...NO_SETTINGS, kcalTarget: 2000, dislikes: ['olives'] },
}
const dance = createCategory({ name: 'Dance', currency: 'EUR', kind: 'spending', covers: ['dance'], pocketId: null, rollover: 'keep' }, NO_BUDGET, '2027-01-01')
const forLisbon = createCategory({ name: 'Lisbon', currency: 'EUR', kind: 'savings', covers: [], pocketId: lisbon.id, rollover: 'release' }, { categories: [dance], moves: [] }, '2027-01-01')
const danceMoney = allocate(dance, 6000, '2027-01-01', { categories: [dance], moves: [] }, NOW)!
const novel = createBook({ title: 'Deux tasses', author: '', language: 'fr', genre: 'Romance', unit: 'pages', total: 240, startAt: 0, status: 'reading', startedOn: null, halfOn: '2027-02-01', targetOn: '2027-03-01', finishedOn: null, rating: null, level: 'easy', review: 'Warm.', note: '', photoId: null }, [])
const evening = logReading(novel, { date: '2027-01-05', fromAt: 0, toAt: 12, minutes: 30 }, false, NOW, '2027-01-05').session
const water = { id: crypto.randomUUID(), date: '2027-01-05', ml: 1250, targetMl: 2000 }
const check = checkDay('2027-01-05', 'spending', NOW, '2027-01-05')
const data: AllData = {
  ...food,
  activities: [complete(plan, NOW), ...reschedule({ ...plan, id: crypto.randomUUID() }, '2027-01-06', null)],
  routines: [createRoutine({ ...routineInput, title: 'Swim', weekdays: [1], start: null, minutes: null, startsOn: '2027-01-01', endsOn: null, modes: ['work'], everyWeeks: 2, annualGoalIds: [swim60.id] })],
  annualGoals: [swim60, saved],
  pockets: [lisbon],
  pocketMoves: [putAside],
  budgetCategories: [dance, forLisbon],
  budgetMoves: [danceMoney],
  dayChecks: [check],
  waterDays: [water],
  books: [novel],
  readingSessions: [evening],
  readingSettings: { ...NO_READING_SETTINGS, speeds: { fr: 22 }, windows: { work: { minutes: 15, isDriving: false } }, genres: ['Romance'], languages: ['es', 'fr'] },
  scheduledPayments: [studio],
  goals: [createGoal({ title: 'Portuguese', category: 'learning', weeklyMinutes: 150, sessionMinutes: 30, startsOn: '2027-01-01', endsOn: null, modes: ['work'] })],
  transactions: [createTransaction({ kind: 'expense', amount: 1250, currency: 'EUR', category: 'groceries', description: 'Market', date: '2027-01-05', account: 'meal_card', tripId: trip.id }, NOW),
    pay({ payment: studio, date: '2027-01-05' }, { kind: 'expense', amount: 4500, currency: 'EUR', category: 'learning', description: 'Studio', date: '2027-01-05' }, NOW)],
  modes: { '2027-01-05': { mode: 'vacation', countsAs: 'work', relaxed: false }, '2027-01-06': { mode: 'none', countsAs: null, relaxed: true }, '2027-01-07': { mode: 'sick', countsAs: null, relaxed: true } },
  daySettings: { ...NO_DAY_SETTINGS, weeks: [{ from: '2027-01-01', days: ['work', 'school', null, null, 'vacation', null, null] }], workCommute: 25 },
}

it('restores exactly what was exported', () => {
  expect(fromBackup(toBackup(data, NOW))).toEqual(data)
})
it('refuses other files and damaged records', () => {
  expect(() => fromBackup('hello')).toThrow('not a Cadence backup')
  expect(() => fromBackup('{}')).toThrow('not a Cadence backup')
  expect(() => fromBackup(toBackup(data, NOW).replace('"movement"', '"nonsense"'))).toThrow('damaged')
})
it('clears links to records that are missing', () => {
  const copyOnly = { ...data, activities: [data.activities[2]!] }
  expect(fromBackup(toBackup(copyOnly, NOW)).activities[0]!.movedFromId).toBeNull()
})
/** The same data as an older version of Cadence would have written it. */
function olderFile(version: number, without: string[]) {
  const file = JSON.parse(toBackup(data, NOW))
  for (const part of [...Object.keys(NO_FOOD), 'pockets', 'pocketMoves', 'budgetCategories', 'budgetMoves', 'dayChecks', 'waterDays', 'books', 'readingSessions', 'readingSettings', ...(version < 4 ? ['annualGoals', 'scheduledPayments'] : []), ...without]) delete file[part]
  for (const t of file.transactions ?? []) { delete t.account; delete t.tripId }
  if (version === 4) return fromBackup(JSON.stringify({ ...file, version }))
  for (const routine of file.routines) { delete routine.everyWeeks; delete routine.annualGoalIds }
  for (const t of file.transactions ?? []) { delete t.scheduledId; delete t.scheduledFor }
  if (without.includes('goals')) for (const activity of file.activities) delete activity.goalId
  return fromBackup(JSON.stringify({ ...file, version }))
}
const beforeFood: AllData = { ...data, ...NO_FOOD, pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null, transactions: data.transactions.map((t) => ({ ...t, account: 'main', tripId: null })) }
const beforePayments: AllData = {
  ...beforeFood, annualGoals: [], scheduledPayments: [], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null,
  routines: data.routines.map((r) => ({ ...r, everyWeeks: 1, annualGoalIds: [] })),
  transactions: beforeFood.transactions.map((t) => ({ ...t, scheduledId: null, scheduledFor: null })),
}
it('gives the food of an older file its usual pack, so its cost is not too low', () => {
  const file = JSON.parse(toBackup({ ...data, foods: [{ ...rice, ideaKey: 'rice' }] }, NOW))
  for (const field of ['pack', 'packName', 'priceAt']) delete file.foods[0][field]
  expect(fromBackup(JSON.stringify({ ...file, version: 5 })).foods[0]).toMatchObject({ pack: 1000, packName: 'bag', priceAt: null })
})
it('still restores files from every older version', () => {
  expect(olderFile(1, ['goals', 'transactions'])).toEqual({ ...beforePayments, goals: [], transactions: [] })
  expect(olderFile(2, ['transactions'])).toEqual({ ...beforePayments, transactions: [] })
  expect(olderFile(3, [])).toEqual(beforePayments)
  expect(olderFile(4, [])).toEqual(beforeFood)
})
it('clears links to payments and annual goals that are missing', () => {
  const { transactions, routines } = fromBackup(toBackup({ ...data, scheduledPayments: [], annualGoals: [] }, NOW))
  expect(transactions[1]!.scheduledId).toBeNull()
  expect(routines[0]!.annualGoalIds).toEqual([])
})
it('refuses a damaged amount', () => {
  expect(() => fromBackup(toBackup(data, NOW).replace('"amount": 1250', '"amount": 12.5'))).toThrow('damaged')
})
it('clears links to food records that are missing, and keeps the records', () => {
  const back = fromBackup(toBackup({ ...data, photos: [], plannedMeals: [], shoppingTrips: [], foods: [] }, NOW))
  expect(back.recipes[0]!.photoId).toBeNull()
  expect(back.foodLog[0]).toMatchObject({ mealId: null, name: 'Rice bowl', kcal: 350 })
  expect(back.shoppingItems[0]).toMatchObject({ foodId: null, tripId: null, price: 210 })
  expect(back.transactions[0]).toMatchObject({ tripId: null, amount: 1250 })
})
it('refuses a photo that is not a picture, and a recipe with an unknown field value', () => {
  expect(() => fromBackup(toBackup({ ...data, photos: [{ ...photo, data: 'https://example.com/a.png' }] }, NOW))).toThrow('photos')
  expect(() => fromBackup(toBackup(data, NOW).replace('"kind": "meal"', '"kind": "feast"'))).toThrow('recipes')
})
it('says that the images of an older file were uploaded, and never accepts one of unknown origin', () => {
  const file = JSON.parse(toBackup(data, NOW))
  delete file.photos[0].origin
  delete file.recipes[0].drawing
  const restored = fromBackup(JSON.stringify(file))
  expect(restored.photos[0]!.origin).toBe('upload')
  expect(restored.recipes[0]!.drawing).toBe(null)
  file.photos[0].origin = 'a photograph'
  expect(() => fromBackup(JSON.stringify(file))).toThrow()
})
it('gives routines and activities of an older file the neutral value of what is new', () => {
  const file = JSON.parse(toBackup(data, NOW))
  for (const field of ['everyDays', 'latest', 'goalId', 'priority', 'remindMinutes', 'tracking', 'proposed', 'pauses', 'archivedOn', 'seriesId']) delete file.routines[0][field]
  for (const field of ['plannedLatest', 'completedOn', 'partial', 'tracking', 'log']) for (const a of file.activities) delete a[field]
  for (const field of ['milestones', 'achievedOn']) delete file.annualGoals[0][field]
  const restored = fromBackup(JSON.stringify({ ...file, version: 6 }))
  expect(restored.routines[0]).toMatchObject({ everyDays: null, priority: 'normal', proposed: false, pauses: [], archivedOn: null, tracking: 'simple' })
  expect(restored.activities[0]).toMatchObject({ status: 'completed', completedOn: null, partial: false, log: {} })
  expect(restored.annualGoals[0]).toMatchObject({ target: 60, milestones: [], achievedOn: null })
})
it('refuses facts that no session could have', () => {
  for (const log of [{ distance: -2 }, { effort: 11 }, { heart: 140 }, 'fast']) {
    const file = JSON.parse(toBackup(data, NOW))
    file.activities[0].log = log
    expect(() => fromBackup(JSON.stringify(file)), JSON.stringify(log)).toThrow('damaged')
  }
})
it('opens a file from before the day rules, and counts its days as they were counted then', () => {
  const file = JSON.parse(toBackup(data, NOW))
  delete file.daySettings
  file.modes = { '2027-01-05': 'vacation' }
  for (const a of file.activities) { delete a.commitment; delete a.optional; delete a.excused }
  for (const r of file.routines) { delete r.commitment; delete r.variants }
  for (const g of file.goals) delete g.modes
  const read = fromBackup(JSON.stringify({ ...file, version: 7 }))
  expect(read.modes).toEqual({ '2027-01-05': { mode: 'vacation', countsAs: null, relaxed: false } })
  expect(read).toMatchObject({ daySettings: null, activities: data.activities, routines: data.routines, goals: [{ modes: ['work', 'school', 'vacation'] }] })
})
it('opens a file from before meals and sessions wrote down their facts, and clears links between euros and pesos', () => {
  const file = JSON.parse(toBackup(data, NOW))
  for (const m of file.plannedMeals) delete m.used
  for (const a of file.activities) delete a.annualGoalIds
  file.transactions[1].currency = 'COP' // the old version could leave it linked to a bill in euros
  const read = fromBackup(JSON.stringify({ ...file, version: 8 }))
  expect(read.plannedMeals).toEqual(data.plannedMeals.map((m) => ({ ...m, used: null }))) // not known is not nothing
  expect(read.activities).toEqual(data.activities)
  expect(read.transactions[1]).toEqual({ ...data.transactions[1], currency: 'COP', scheduledId: null, scheduledFor: null })
  expect(read.transactions[0]).toEqual(data.transactions[0])
})
it('never writes in a file which version of a record was read, and refuses a file from a later Cadence', () => {
  expect(toBackup({ ...data, goals: data.goals.map((g) => ({ ...g, stamp: `${g.id}@7` })) }, NOW)).toBe(toBackup(data, NOW))
  expect(() => fromBackup(JSON.stringify({ ...JSON.parse(toBackup(data, NOW)), version: 24 }))).toThrow('another version')
})
it('reads books from before their plan and reviews', () => {
  const file = JSON.parse(toBackup(data, NOW))
  for (const b of file.books) { delete b.halfOn; delete b.review }
  expect(fromBackup(JSON.stringify({ ...file, version: 19 })).books).toEqual([{ ...novel, halfOn: null, review: '' }])
  for (const wrong of [{ halfOn: '2027-04-01' }, { targetOn: null }, { review: 'x'.repeat(4001) }, { status: 'given up' }]) expect(() => fromBackup(JSON.stringify({ ...file, books: [{ ...novel, ...wrong }] }))).toThrow('books')
})
it('reads a file from before places, and refuses a place without a name', () => {
  const file = JSON.parse(toBackup(data, NOW))
  delete file.daySettings.places
  for (const r of file.routines) delete r.placeId
  expect(fromBackup(JSON.stringify({ ...file, version: 10 }))).toEqual(data)
  file.daySettings.places = [{ id: '5a5a5a5a-0000-4000-8000-000000000001', name: ' ', minutes: 10 }]
  expect(() => fromBackup(JSON.stringify(file))).toThrow('damaged')
})
it('keeps a trip and a monthly routine, and refuses parts of a day that overlap', () => {
  const parts = [{ kind: 'work', from: '08:00', to: '12:00', isConfirmed: false }, { kind: 'travel', from: '12:00', to: null, isConfirmed: false }] as const
  const trip: AllData = { ...data, modes: { ...data.modes, '2027-02-05': { mode: 'work', countsAs: null, relaxed: true, label: 'Coast weekend', parts: [...parts] } }, routines: data.routines.map((r) => ({ ...r, weekdays: [5], everyWeeks: 1, everyDays: null, monthWeek: 2 })) }
  expect(fromBackup(toBackup(trip, NOW))).toEqual(trip)
  const change = (edit: (file: ReturnType<typeof JSON.parse>) => void) => { const file = JSON.parse(toBackup(trip, NOW)); edit(file); return () => fromBackup(JSON.stringify(file)) }
  expect(change((f) => { f.modes['2027-02-05'].parts[1].from = '11:00' })).toThrow('damaged')
  expect(change((f) => { f.modes['2027-02-05'].parts[0].kind = 'party' })).toThrow('damaged')
  expect(change((f) => { f.routines[0].monthWeek = 9 })).toThrow('damaged')
  const older = JSON.parse(toBackup(data, NOW))
  for (const r of older.routines) delete r.monthWeek
  expect(fromBackup(JSON.stringify({ ...older, version: 11 }))).toEqual(data)
})
it('keeps goals of sessions and the board of a goal, reads the files from before them, and refuses what cannot be', () => {
  const move = createGoal({ title: 'Move', category: 'movement', weeklyMinutes: null, sessions: { target: 3, exercises: ['running', 'dance'], shortest: 20, countsPartial: true }, sessionMinutes: null, startsOn: '2027-01-01', endsOn: null, modes: ['work'] })
  const board: AllData = { ...data, goals: [...data.goals, move], activities: data.activities.map((a) => ({ ...a, exercise: 'running' })), annualGoals: [{ ...swim60, position: 4, images: [{ photoId: photo.id, alt: 'A lake', ratio: 1.5 }] }] }
  expect(fromBackup(toBackup(board, NOW))).toEqual(board)
  const change = (edit: (file: ReturnType<typeof JSON.parse>) => void) => { const file = JSON.parse(toBackup(board, NOW)); edit(file); return () => fromBackup(JSON.stringify(file)) }
  expect(change((f) => { f.photos = []; f.recipes[0].photoId = null })().annualGoals[0]!.images).toEqual([]) // an image without its picture is nothing
  for (const damage of [
    (f: any) => { f.goals[1].weeklyMinutes = 90 }, (f: any) => { f.goals[1].sessions.exercises = ['recovery'] }, (f: any) => { f.goals[1].sessions.shortest = null }, (f: any) => { f.goals[0].weeklyMinutes = null },
    (f: any) => { f.activities[0].exercise = 'chess' }, (f: any) => { f.annualGoals[0].images[0].ratio = 0 }, (f: any) => { f.annualGoals[0].images[0].photoId = 'https://example.com/a.png' },
  ]) expect(change(damage), String(damage)).toThrow('damaged')
  const older = JSON.parse(toBackup(data, NOW))
  for (const r of [...older.routines, ...older.activities]) delete r.exercise
  for (const g of older.goals) delete g.sessions
  for (const g of older.annualGoals) { delete g.images; delete g.position }
  expect(fromBackup(JSON.stringify({ ...older, version: 12 }))).toEqual(data)
})
it('refuses a class without hours and a usual week that is not a week', () => {
  const change = (edit: (file: ReturnType<typeof JSON.parse>) => void) => { const file = JSON.parse(toBackup(data, NOW)); edit(file); return () => fromBackup(JSON.stringify(file)) }
  expect(change((f) => { f.activities[0].commitment = 'class'; f.activities[0].plannedStart = null })).toThrow('damaged')
  expect(change((f) => { f.daySettings.weeks[0].days.pop() })).toThrow('damaged')
  expect(change((f) => { f.modes['2027-01-05'].mode = 'party' })).toThrow('damaged')
})
it('keeps savings and the history of milestones, reads the files from before them, and refuses what cannot be', () => {
  const back = fromBackup(toBackup(data, NOW))
  expect(back.annualGoals[1]!.milestones[0]).toMatchObject({ doneOn: '2027-01-04', history: [{ by: 'cadence', what: 'reached', on: '2027-01-04' }] })

  const older = JSON.parse(toBackup(data, NOW))
  delete older.pockets
  delete older.pocketMoves
  for (const t of older.transactions) delete t.pocketId
  for (const g of older.annualGoals) for (const m of g.milestones) { delete m.group; delete m.rule; delete m.byItself; delete m.history }
  const read = fromBackup(JSON.stringify({ ...older, version: 13 }))
  expect(read.pockets).toEqual([])
  expect(read.annualGoals[1]!.milestones.map((m) => [m.title, m.doneOn, m.rule, m.history.length])).toEqual([['Save', '2027-01-04', null, 0], ['Book', '2027-01-05', null, 0], ['Walk', null, null, 0]])
  expect(read.transactions).toEqual(data.transactions)

  const change = (edit: (file: ReturnType<typeof JSON.parse>) => void) => { const file = JSON.parse(toBackup(data, NOW)); edit(file); return () => fromBackup(JSON.stringify(file)) }
  const rule = (r: unknown) => change((f) => { f.annualGoals[1].milestones[2].rule = r })
  for (const wrong of [{ kind: 'luck' }, { kind: 'distance', exercise: 'flying', km: 5 }, { kind: 'distance', exercise: 'running', km: -5 }, { kind: 'weeks', exercises: [], perWeek: 2, weeks: 99, from: '2027-01-01', to: '2027-03-31' }, { kind: 'saved' }]) expect(rule(wrong), JSON.stringify(wrong)).toThrow('damaged')
  expect(change((f) => { f.annualGoals[1].milestones[0].history[0].by = 'someone' })).toThrow('damaged')
  expect(change((f) => { f.pocketMoves[0].amount = -5 })).toThrow('damaged')
  expect(change((f) => { f.pockets[0].currency = 'XXX' })).toThrow('damaged')
  expect(change((f) => { f.pockets = [] })().pocketMoves).toEqual([]) // a movement without its pocket says nothing
})

it('keeps the budget and split expenses, reads files from before them, and refuses what cannot be', () => {
  const split = createTransaction({ kind: 'expense', amount: 5000, currency: 'EUR', category: 'groceries', description: 'Big shop', date: '2027-01-05', parts: [{ category: 'groceries', amount: 3500 }, { category: 'personal care', amount: 1500 }] }, NOW)
  const file = JSON.parse(toBackup({ ...data, transactions: [split] }, NOW))
  const change = (edit: (f: typeof file) => void) => () => { const f = structuredClone(file); edit(f); return fromBackup(JSON.stringify(f)) }
  expect(change(() => {})().transactions).toEqual([split])
  const older = change((f) => { f.version = 15; delete f.dayChecks; delete f.books; delete f.readingSessions; delete f.readingSettings; delete f.budgetCategories; delete f.budgetMoves; delete f.waterDays; for (const t of f.transactions) delete t.parts })()
  expect(older).toMatchObject({ budgetCategories: [], budgetMoves: [], dayChecks: [], waterDays: [], books: [], readingSessions: [], readingSettings: null, transactions: [{ parts: [], amount: 5000 }] })
  expect(change((f) => { f.transactions[0].parts[0].amount = 3400 })).toThrow('damaged')
  expect(change((f) => { f.budgetMoves[0].month = '2027-01-05' })).toThrow('damaged')
  expect(change((f) => { f.budgetMoves[0].amount = 0 })).toThrow('damaged')
  expect(change((f) => { f.budgetCategories = [] })().budgetMoves).toEqual([])
  expect(change((f) => { f.pockets = []; f.pocketMoves = [] })().budgetCategories[1]).toMatchObject({ name: 'Lisbon', pocketId: null })
})

it('keeps the checked days and postponed payments, reads files from before them, and refuses what cannot be', () => {
  const waiting = { ...studio, postponed: { '2027-01-05': '2027-01-09' } }
  const file = JSON.parse(toBackup({ ...data, scheduledPayments: [waiting] }, NOW))
  const change = (edit: (f: typeof file) => void) => () => { const f = structuredClone(file); edit(f); return fromBackup(JSON.stringify(f)) }
  expect(change(() => {})()).toMatchObject({ dayChecks: [check], scheduledPayments: [waiting] })
  expect(change((f) => { f.version = 21; delete f.dayChecks; delete f.scheduledPayments[0].postponed })()).toMatchObject({ dayChecks: [], scheduledPayments: [{ ...studio, postponed: {} }] })
  expect(change((f) => { f.dayChecks.push({ ...check, id: crypto.randomUUID() }) })().dayChecks).toHaveLength(1) // one of each for a day
  expect(change((f) => { f.dayChecks[0].what = 'snack' })).toThrow('damaged')
  // Files from before water have none, and no goal that follows it.
  expect(change((f) => { f.version = 22; delete f.waterDays; for (const g of f.annualGoals) delete g.countsWater })()).toMatchObject({ waterDays: [], annualGoals: file.annualGoals.map(() => ({ countsWater: false })) })
  expect(change((f) => { f.waterDays.push({ ...water, id: crypto.randomUUID(), ml: 900 }) })().waterDays).toMatchObject([{ ml: 900 }])
  for (const wrong of [{ ml: -1 }, { ml: 1.5 }, { targetMl: 0 }, { date: 'today' }]) expect(change((f) => { Object.assign(f.waterDays[0], wrong) })).toThrow('damaged')
  expect(change((f) => { f.scheduledPayments[0].postponed = { '2027-01-05': 'soon' } })).toThrow('damaged')
})
