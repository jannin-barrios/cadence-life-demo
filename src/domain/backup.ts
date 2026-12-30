import { CATEGORIES, COMMITMENTS, type Activity } from './activity'
import { MOST_UNITS } from './course'
import { LONGEST_ALT, MAX_TARGET, MEASURES, MOST_IMAGES, RATIOS, type AnnualGoal } from './annualGoal'
import { EXERCISES, MOVEMENTS } from './exercise'
import { FOOD_LISTS, NO_FOOD, type FoodLists } from './food/data'
import { usualPack } from './food/ideas'
import { AISLES, KINDS, MAX_PHOTO, ORIGINS, ROLES, SLOTS, STYLES, UNITS, type Food, type FoodSettings, type Photo, type Recipe } from './food/food'
import type { FoodEntry, PlannedMeal } from './food/meals'
import type { ShoppingItem, ShoppingTrip } from './food/shopping'
import { cleanDaySettings, cleanParts, LONGEST_LABEL, PART_KINDS, type DayPart, type DayMark, type DayMarks, type DaySettings } from './days'
import { OLDER_ACTIVITY, OLDER_ANNUAL_GOAL, OLDER_BOOK, OLDER_GOAL, OLDER_ROUTINE, OLDER_SCHEDULED, OLDER_TRANSACTION, readMarks, withMilestones } from './defaults'
import { CHECKED, type DayCheck } from './dayCheck'
import { MOST_WATER, TARGETS, type WaterDay } from './water'
import { MOST_SESSIONS, type Goal } from './goal'
import { ACCOUNTS, canPayForShopping, CURRENCY_CODES, isAmount, type Transaction } from './money'
import { assertRule, LONGEST_WHY, type Rule } from './milestone'
import { DAY_KINDS, LONGEST_INTERVAL, LONGEST_STEP, MODES, MOST_STEPS, PRIORITIES, type Routine } from './routine'
import { cleanReadingSettings, LANGUAGES, LEVELS, LONGEST_SESSION, MOST_PAGES, NO_READING_SETTINGS, BOOK_STATUSES, type Book, type ReadingSession, type ReadingSettings } from './reading'
import { ROLLOVERS, type BudgetCategory, type BudgetMove } from './budget'
import { type Pocket, type PocketMove } from './savings'
import { FREQUENCIES, type ScheduledPayment } from './scheduled'
import { cleanLog, TRACKING, type ActivityLog } from './tracking'
import { isWorkout, isWorkoutPlan } from './workout/workout'

/** Everything a person has in Cadence. */
export type AllData = FoodLists & {
  foodSettings: FoodSettings | null // null until you choose your preferences
  activities: Activity[]
  routines: Routine[]
  goals: Goal[]
  annualGoals: AnnualGoal[]
  transactions: Transaction[]
  scheduledPayments: ScheduledPayment[]
  pockets: Pocket[]
  pocketMoves: PocketMove[]
  budgetCategories: BudgetCategory[]
  budgetMoves: BudgetMove[]
  books: Book[]
  readingSessions: ReadingSession[]
  readingSettings: ReadingSettings | null
  dayChecks: DayCheck[]
  waterDays: WaterDay[]
  modes: DayMarks
  daySettings: DaySettings | null // null until you set your usual week
}

const FORMAT = 'cadence-backup'
const VERSION = 23 // 22 had no water, 21 had no checked days nor postponed payments, 20 had no tasks of a week, 19 had books without a halfway day nor a review, 18 had milestones without notes nor official dates, 17 had no sick days, 16 had no books, 15 had no budget nor split expenses, 14 had no workouts, 13 had no savings and its milestones had no rules nor history, 12 had no goals of sessions nor images for goals, 11 had no mixed days nor monthly routines, 10 had no places, 9 had no expected income and no notes on money, 8 did not know what a meal used nor the goals a session keeps, 7 had days with only a mode, 1 had no goals, 2 had no money, 3 had no scheduled payments or annual goals, 4 had no food, 5 did not know how food is sold, 6 had only weekly routines

export function toBackup(data: AllData, exportedAt: string): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt, ...data }, (key, value: unknown) => (key === 'stamp' ? undefined : value), 2)
}

/** Reads a backup file. A file can be damaged or edited by hand, so nothing in it is trusted. */
export function fromBackup(text: string): AllData {
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    throw new Error('This is not a Cadence backup file.')
  }
  if (!isObject(file) || file.format !== FORMAT) throw new Error('This is not a Cadence backup file.')
  if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, VERSION].includes(file.version as number)) throw new Error('This backup comes from another version of Cadence.')

  const { modes } = file
  const daySettings = isObject(file.daySettings) ? { places: [], ...file.daySettings } : file.daySettings ?? null
  // Files from earlier versions can still be restored: what they did not know about gets its neutral value.
  const withDefaults = (list: unknown, defaults: Loose) => (Array.isArray(list) ? list.map((item) => (isObject(item) ? { ...defaults, ...item } : item)) : list)
  const routines = withDefaults(file.routines, OLDER_ROUTINE)
  const goals = withDefaults(file.goals ?? [], OLDER_GOAL)
  const plainGoals = withDefaults(file.annualGoals ?? [], OLDER_ANNUAL_GOAL)
  const annualGoals = Array.isArray(plainGoals) ? plainGoals.map((g) => (isObject(g) && Array.isArray(g.milestones) && g.milestones.every(isObject) ? withMilestones(g as unknown as AnnualGoal) : g)) : plainGoals
  const [pockets, pocketMoves] = [file.pockets ?? [], file.pocketMoves ?? []]
  const [budgetCategories, budgetMoves] = [file.budgetCategories ?? [], file.budgetMoves ?? []]
  const [books, readingSessions, readingSettings] = [withDefaults(file.books ?? [], OLDER_BOOK), file.readingSessions ?? [], file.readingSettings ?? null]
  const dayChecks = file.dayChecks ?? []
  const waterDays = file.waterDays ?? []
  const transactions = withDefaults(file.transactions ?? [], OLDER_TRANSACTION)
  const scheduledPayments = withDefaults(file.scheduledPayments ?? [], OLDER_SCHEDULED)
  const activities = withDefaults(file.activities, OLDER_ACTIVITY)
  if (!Array.isArray(activities) || !activities.every(isActivity)) throw damaged('activities')
  if (!Array.isArray(routines) || !routines.every(isRoutine)) throw damaged('routines')
  if (!Array.isArray(goals) || !goals.every(isGoal)) throw damaged('goals')
  if (!Array.isArray(transactions) || !transactions.every(isTransaction)) throw damaged('money records')
  if (!Array.isArray(annualGoals) || !annualGoals.every(isAnnualGoal)) throw damaged('annual goals')
  if (!Array.isArray(scheduledPayments) || !scheduledPayments.every(isScheduled)) throw damaged('scheduled payments')
  if (!Array.isArray(pockets) || !pockets.every(isPocket)) throw damaged('savings pockets')
  if (!Array.isArray(pocketMoves) || !pocketMoves.every(isPocketMove)) throw damaged('savings')
  if (!Array.isArray(budgetCategories) || !budgetCategories.every(isBudgetCategory)) throw damaged('budget categories')
  if (!Array.isArray(budgetMoves) || !budgetMoves.every(isBudgetMove)) throw damaged('budget amounts')
  if (!Array.isArray(books) || !books.every(isBook)) throw damaged('books')
  if (!Array.isArray(readingSessions) || !readingSessions.every(isReadingSession)) throw damaged('reading sessions')
  if (readingSettings !== null && !isReadingSettings(readingSettings)) throw damaged('reading settings')
  if (!Array.isArray(dayChecks) || !dayChecks.every(isDayCheck)) throw damaged('checked days')
  if (!Array.isArray(waterDays) || !waterDays.every(isWaterDay)) throw damaged('water')
  if (!isObject(modes) || !Object.entries(modes).every(([d, m]) => isDate(d) && (isKind(m) || isMark(m)))) throw damaged('modes')
  if (daySettings !== null && !isDaySettings(daySettings)) throw damaged('usual week')
  const food = readFood(file)

  // Links to records that are no longer in the file are cleared.
  const activityIds = new Set(activities.map((a) => a.id))
  const routineIds = new Set(routines.map((r) => r.id))
  const goalIds = new Set(goals.map((g) => g.id))
  const annualGoalIds = new Set(annualGoals.map((g) => g.id))
  const pocketOf = new Map(pockets.map((p) => [p.id, p]))
  const budgetOf = new Map(budgetCategories.map((c) => [c.id, c.currency]))
  const payments = new Map(scheduledPayments.map((p) => [p.id, p]))
  return {
    routines: routines.map((r) => ({ ...r, annualGoalIds: r.annualGoalIds.filter((id) => annualGoalIds.has(id)), goalId: r.goalId !== null && goalIds.has(r.goalId) ? r.goalId : null })),
    goals,
    annualGoals: annualGoals.map((g) => ({ ...g, images: g.images.filter((i) => food.photos.some((p) => p.id === i.photoId)) })),
    scheduledPayments,
    pockets,
    pocketMoves: pocketMoves.filter((m) => pocketOf.has(m.pocketId)),
    budgetCategories: budgetCategories.map((c) => ({ ...c, pocketId: pocketOf.get(c.pocketId ?? '')?.currency === c.currency ? c.pocketId : null })),
    budgetMoves: budgetMoves.filter((m) => [m.fromId, m.toId].every((id) => id === null || budgetOf.get(id) === m.currency)),
    ...food,
    books: books.map((b) => ({ ...b, photoId: food.photos.some((p) => p.id === b.photoId) ? b.photoId : null })),
    readingSessions: readingSessions.filter((s) => books.some((b) => b.id === s.bookId)).map((s) => ({ ...s, activityId: activities.some((a) => a.id === s.activityId) ? s.activityId : null })),
    readingSettings: readingSettings && { ...readingSettings, routineId: routines.some((r) => r.id === readingSettings.routineId) ? readingSettings.routineId : null },
    transactions: transactions.map((t) => ({
      ...t,
      // A link between two currencies, or between an expense and income, was never true.
      ...(t.scheduledId !== null && (payments.get(t.scheduledId)?.currency !== t.currency || payments.get(t.scheduledId)?.kind !== t.kind) ? { scheduledId: null, scheduledFor: null } : {}),
      tripId: t.tripId !== null && canPayForShopping(t) && food.shoppingTrips.some((trip) => trip.id === t.tripId) ? t.tripId : null,
      pocketId: pocketOf.get(t.pocketId ?? '')?.currency === t.currency ? t.pocketId : null,
    })),
    dayChecks: [...new Map(dayChecks.map((c) => [`${c.date} ${c.what}`, c])).values()], // one of each for a day
    waterDays: [...new Map(waterDays.map((d) => [d.date, d])).values()],
    modes: readMarks(modes as Record<string, DayMark>),
    daySettings,
    activities: activities.map((a) => ({
      ...a,
      movedFromId: a.movedFromId !== null && activityIds.has(a.movedFromId) ? a.movedFromId : null,
      routineId: a.routineId !== null && routineIds.has(a.routineId) ? a.routineId : null,
      goalId: a.goalId !== null && goalIds.has(a.goalId) ? a.goalId : null,
      annualGoalIds: a.annualGoalIds.filter((id) => annualGoalIds.has(id)),
    })),
  }
}

const damaged = (part: string) => new Error(`The ${part} in this backup are damaged. Nothing was restored.`)

type Loose = Record<string, unknown>
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string'
const isId = (v: unknown) => isText(v) && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v)
const isDate = (v: unknown) => isText(v) && /^\d{4}-\d{2}-\d{2}$/.test(v)
const isTime = (v: unknown) => isText(v) && /^\d{2}:\d{2}$/.test(v)
const isMinutes = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 1440
const orNull = (check: (v: unknown) => boolean) => (v: unknown) => v === null || check(v)
const isKind = (v: unknown) => v === 'none' || DAY_KINDS.includes(v as never)
const isMark = (v: unknown) => isObject(v) && isKind(v.mode) && orNull(isKind)(v.countsAs) && typeof v.relaxed === 'boolean' &&
  (v.label === undefined || (isText(v.label) && v.label.length <= LONGEST_LABEL)) && (v.parts === undefined || areParts(v.parts))
const areParts = (parts: unknown) => {
  if (!Array.isArray(parts) || !parts.every((p) => isObject(p) && PART_KINDS.includes(p.kind as never) && orNull(isTime)(p.from) && orNull(isTime)(p.to) && typeof p.isConfirmed === 'boolean')) return false
  try { cleanParts(parts as DayPart[]); return true } catch { return false }
}
function isDaySettings(s: unknown): s is DaySettings {
  if (!isObject(s) || !Array.isArray(s.weeks) || ![s.workStart, s.workEnd].every(isTime) || ![s.mealStart, s.mealEnd].every(orNull(isTime))) return false
  if (!Array.isArray(s.places) || !s.places.every((p) => isObject(p) && isId(p.id) && isText(p.name))) return false
  if (!s.weeks.every((w) => isObject(w) && isDate(w.from) && Array.isArray(w.days) && w.days.length === 7 && w.days.every((m) => m === null || MODES.includes(m as never)))) return false
  try {
    cleanDaySettings(s as DaySettings)
    return true
  } catch {
    return false
  }
}
const STATUSES = ['open', 'completed', 'not_completed', 'skipped', 'rescheduled']

const isTracking = (v: unknown) => isText(v) && Object.hasOwn(TRACKING, v)
function isLog(v: unknown): boolean {
  try {
    return isObject(v) && Object.keys(cleanLog(v as ActivityLog)).length === Object.keys(v).length
  } catch {
    return false
  }
}

const isMovement = (v: unknown, category: unknown) => v === null || (category === 'movement' && isText(v) && Object.hasOwn(MOVEMENTS, v))

function isActivity(a: unknown): a is Activity {
  return (
    isObject(a) && isId(a.id) && isText(a.title) && a.title !== '' && isText(a.note) &&
    CATEGORIES.includes(a.category as never) && isMovement(a.exercise, a.category) && (a.origin === 'planned' || a.origin === 'extra') &&
    isDate(a.plannedDate) && orNull(isTime)(a.plannedStart) && orNull(isMinutes)(a.plannedMinutes) && typeof a.byWeek === 'boolean' &&
    STATUSES.includes(a.status as string) && orNull(isMinutes)(a.actualMinutes) && orNull(isText)(a.completedAt) &&
    orNull(isDate)(a.movedToDate) && orNull(isId)(a.movedFromId) && orNull(isId)(a.routineId) && orNull(isId)(a.goalId) && orNull(isDate)(a.routineDate) &&
    orNull(isTime)(a.plannedLatest) && isTracking(a.tracking) && isLog(a.log) && orNull(isWorkout)(a.workout) && (a.workout === null || a.category === 'movement') && COMMITMENTS.includes(a.commitment as never) && (a.commitment !== 'class' || (a.plannedStart !== null && a.plannedMinutes !== null)) &&
    Array.isArray(a.annualGoalIds) && a.annualGoalIds.every(isId) && typeof a.optional === 'boolean' && typeof a.excused === 'boolean' && (!a.excused || a.status === 'skipped') && orNull(isDate)(a.completedOn) && typeof a.partial === 'boolean' &&
    (a.status === 'completed' || (a.completedOn === null && !a.partial && Object.keys(a.log as object).length === 0))
  )
}

function isRoutine(r: unknown): r is Routine {
  return (
    isObject(r) && isId(r.id) && isText(r.title) && r.title !== '' && isText(r.note) && CATEGORIES.includes(r.category as never) && isMovement(r.exercise, r.category) &&
    Array.isArray(r.weekdays) && r.weekdays.length > 0 && r.weekdays.every((d) => Number.isInteger(d) && d >= 1 && d <= 7) &&
    orNull(isTime)(r.start) && orNull(isMinutes)(r.minutes) && isDate(r.startsOn) && orNull(isDate)(r.endsOn) &&
    Array.isArray(r.modes) && r.modes.length > 0 && r.modes.every((m) => MODES.includes(m)) &&
    typeof r.byWeek === 'boolean' && (!r.byWeek || (r.start === null && r.latest === null && r.everyDays === null && r.monthWeek === null)) && Array.isArray(r.steps) && r.steps.length <= MOST_STEPS && r.steps.every((s) => isText(s) && s !== '' && s.length <= LONGEST_STEP) &&
    Number.isInteger(r.everyWeeks) && (r.everyWeeks as number) >= 1 && (r.everyWeeks as number) <= 8 &&
    Array.isArray(r.annualGoalIds) && r.annualGoalIds.every(isId) && orNull(isId)(r.goalId) && orNull(isId)(r.seriesId) && orNull(isId)(r.placeId) && (r.monthWeek === null || ([1, 2, 3, 4, 5].includes(r.monthWeek as number) && r.everyWeeks === 1 && r.everyDays === null)) &&
    (r.everyDays === null || (Number.isInteger(r.everyDays) && (r.everyDays as number) >= 2 && (r.everyDays as number) <= LONGEST_INTERVAL)) &&
    (r.latest === null || (isTime(r.latest) && isTime(r.start) && (r.latest as string) > (r.start as string))) &&
    PRIORITIES.includes(r.priority as never) && isTracking(r.tracking) && orNull(isWorkoutPlan)(r.workout) && (r.workout === null || r.category === 'movement') && typeof r.proposed === 'boolean' && orNull(isDate)(r.archivedOn) &&
    (r.remindMinutes === null || r.remindMinutes === 0 || isMinutes(r.remindMinutes)) &&
    ['flexible', 'confirmed', 'paid'].includes(r.commitment as string) && isObject(r.variants) && Object.entries(r.variants).every(([m, v]) => MODES.includes(m as never) && isObject(v) &&
      (v.title === undefined || (isText(v.title) && v.title !== '')) && (v.start === undefined || orNull(isTime)(v.start)) && (v.minutes === undefined || orNull(isMinutes)(v.minutes))) &&
    Array.isArray(r.pauses) && r.pauses.every((p) => isObject(p) && isDate(p.from) && orNull(isDate)(p.to))
  )
}

const isSessionRule = (s: unknown) => isObject(s) && isWhole(1, MOST_SESSIONS)(s.target) && Array.isArray(s.exercises) && s.exercises.every((e) => isText(e) && Object.hasOwn(EXERCISES, e)) &&
  orNull(isMinutes)(s.shortest) && typeof s.countsPartial === 'boolean' && (!s.countsPartial || s.shortest !== null)

function isGoal(g: unknown): g is Goal {
  return (
    isObject(g) && isId(g.id) && isText(g.title) && g.title !== '' && CATEGORIES.includes(g.category as never) &&
    (g.sessions === null ? isWhole(1, 10080)(g.weeklyMinutes) : g.weeklyMinutes === null && isSessionRule(g.sessions)) &&
    orNull(isMinutes)(g.sessionMinutes) && isDate(g.startsOn) && orNull(isDate)(g.endsOn) &&
    Array.isArray(g.modes) && g.modes.length > 0 && g.modes.every((m) => MODES.includes(m)) &&
    Array.isArray(g.annualGoalIds) && g.annualGoalIds.every(isId)
  )
}

function isTransaction(t: unknown): t is Transaction {
  return (
    isObject(t) && isId(t.id) && (t.kind === 'expense' || t.kind === 'income') && isAmount(t.amount) &&
    CURRENCY_CODES.includes(t.currency as never) && isText(t.category) && t.category.trim() !== '' && t.category.length <= 60 &&
    isText(t.description) && t.description.length <= 200 && isDate(t.date) && isText(t.recordedAt) &&
    orNull(isId)(t.scheduledId) && orNull(isDate)(t.scheduledFor) && (t.scheduledId === null || t.scheduledFor !== null) &&
    isText(t.note) && t.note.length <= 500 && orNull(isDate)(t.forMonth) && (t.forMonth === null || (t.kind === 'income' && (t.forMonth as string).endsWith('-01') && (t.forMonth as string) > (t.date as string))) &&
    isText(t.account) && Object.hasOwn(ACCOUNTS, t.account) && (t.account === 'main' || t.currency === 'EUR') &&
    orNull(isId)(t.tripId) && (t.tripId === null || t.kind === 'expense') && orNull(isId)(t.pocketId) && (t.pocketId === null || (t.kind === 'expense' && t.account === 'main')) &&
    Array.isArray(t.parts) && (t.parts.length === 0 || (t.kind === 'expense' && t.account === 'main' && t.parts.length > 1 && t.parts.every((p) => isObject(p) && isText(p.category) && p.category !== '' && p.category.length <= 60 && isAmount(p.amount)) && (t.parts as { amount: number }[]).reduce((sum, p) => sum + p.amount, 0) === t.amount))
  )
}

function isAnnualGoal(g: unknown): g is AnnualGoal {
  return (
    isObject(g) && isId(g.id) && isText(g.title) && g.title !== '' && isText(g.note) && CATEGORIES.includes(g.category as never) &&
    Number.isInteger(g.year) && (g.year as number) >= 2000 && (g.year as number) <= 2200 && MEASURES.includes(g.measure as never) &&
    isWhole(0, 1_000_000)(g.position) && Array.isArray(g.images) && g.images.length <= MOST_IMAGES &&
    g.images.every((i) => isObject(i) && isId(i.photoId) && isText(i.alt) && i.alt.length <= LONGEST_ALT && isNumber(...RATIOS)(i.ratio)) &&
    typeof g.countsWater === 'boolean' && orNull(isDate)(g.achievedOn) && Array.isArray(g.milestones) && (g.measure === 'milestones') === g.milestones.length > 0 &&
    g.milestones.every(isMilestone) &&
    (g.measure === 'none' || g.measure === 'milestones' ? g.target === null : Number.isInteger(g.target) && (g.target as number) >= 1 && (g.target as number) <= MAX_TARGET)
  )
}

const isMilestone = (m: unknown) =>
  isObject(m) && isId(m.id) && isText(m.title) && m.title !== '' && orNull(isDate)(m.doneOn) && orNull(isDate)(m.targetOn) && typeof m.isOfficial === 'boolean' && (!m.isOfficial || m.targetOn !== null) && isText(m.note) && m.note.length <= LONGEST_WHY && isText(m.group) && typeof m.byItself === 'boolean' && orNull(isRule)(m.rule) &&
  Array.isArray(m.via) && m.via.length <= 50 && m.via.every(isId) && orNull(isCourse)(m.course) &&
  Array.isArray(m.history) && m.history.every((e) => isObject(e) && isMoment(e.at) && ['reached', 'reopened', 'date', 'notDone'].includes(e.what as string) && orNull(isDate)(e.on) && (e.by === 'cadence' || e.by === 'you') && isText(e.why) && e.why.length <= LONGEST_WHY)
const isCourse = (c: unknown) =>
  isObject(c) && (c.kind === 'course' || c.kind === 'project') && orNull(isId)(c.helps) && isText(c.next) && c.next.length <= LONGEST_WHY && Array.isArray(c.units) && c.units.length <= MOST_UNITS &&
  c.units.every((u) => isObject(u) && isText(u.title) && u.title !== '' && orNull(isDate)(u.doneOn) && isText(u.url) && (u.url === '' || /^https?:\/\//i.test(u.url))) && [c.startOn, c.startedOn, c.pausedOn].every(orNull(isDate)) && isWhole(1, 30)(c.sessions) && orNull(isId)(c.goalId)
function isRule(r: unknown): boolean {
  if (!isObject(r)) return false
  const areExercises = Array.isArray(r.exercises) && r.exercises.every((e) => isText(e) && Object.hasOwn(EXERCISES, e))
  const isShaped = r.kind === 'distance' ? isText(r.exercise) && Object.hasOwn(EXERCISES, r.exercise) && typeof r.km === 'number'
    : r.kind === 'weeks' || r.kind === 'months' ? areExercises && isDate(r.from) && isDate(r.to)
    : r.kind === 'sessions' ? areExercises && (r.withResult === undefined || typeof r.withResult === 'boolean') : r.kind === 'time' || r.kind === 'readings' || r.kind === 'readingTime' ? true : r.kind === 'reading' ? isDate(r.from) && isDate(r.to)
    : r.kind === 'books' ? Array.isArray(r.languages) && r.languages.every((l) => isText(l) && Object.hasOwn(LANGUAGES, l)) : r.kind === 'saved' && orNull(isId)(r.pocketId)
  if (r.only !== undefined && !(Array.isArray(r.only) && r.only.length <= 50 && r.only.every(isId))) return false
  try { if (isShaped) assertRule(r as Rule); return isShaped } catch { return false }
}

const isPocket = (p: unknown): p is Pocket =>
  isObject(p) && isId(p.id) && isText(p.name) && p.name.trim() !== '' && CURRENCY_CODES.includes(p.currency as never) && orNull(isAmount)(p.target) && isText(p.note) && p.note.length <= 500
const isPocketMove = (m: unknown): m is PocketMove =>
  isObject(m) && isId(m.id) && isId(m.pocketId) && (m.kind === 'in' || m.kind === 'out') && isAmount(m.amount) && isDate(m.date) && isMoment(m.recordedAt) && isText(m.note) && m.note.length <= 500

const isBook = (b: unknown): b is Book =>
  isObject(b) && isId(b.id) && isText(b.title) && b.title.trim() !== '' && b.title.length <= 300 && isText(b.author) && b.author.length <= 200 && isText(b.language) && Object.hasOwn(LANGUAGES, b.language) && isText(b.genre) && b.genre.length <= 60 &&
  (b.unit === 'pages' || b.unit === 'percent') && orNull(isWhole(1, MOST_PAGES))(b.total) && isWhole(0, b.unit === 'percent' ? 100 : (b.total as number | null) ?? MOST_PAGES)(b.startAt) && isText(b.status) && Object.hasOwn(BOOK_STATUSES, b.status) &&
  orNull(isDate)(b.startedOn) && orNull(isDate)(b.targetOn) && orNull(isDate)(b.halfOn) && (b.halfOn === null || (b.targetOn !== null && (b.halfOn as string) <= (b.targetOn as string))) && orNull(isDate)(b.finishedOn) && (b.finishedOn === null || b.status === 'finished') && orNull(isWhole(1, 5))(b.rating) && (b.level === null || (isText(b.level) && Object.hasOwn(LEVELS, b.level))) &&
  isText(b.note) && b.note.length <= 2000 && isText(b.review) && b.review.length <= 4000 && orNull(isId)(b.photoId) && isWhole(0, 100_000)(b.position)
const isReadingSession = (s: unknown): s is ReadingSession =>
  isObject(s) && isId(s.id) && isId(s.bookId) && isDate(s.date) && isWhole(0, MOST_PAGES)(s.fromAt) && isWhole(0, MOST_PAGES)(s.toAt) && (s.toAt as number) > (s.fromAt as number) && orNull(isWhole(1, LONGEST_SESSION))(s.minutes) && orNull(isId)(s.activityId) && isMoment(s.recordedAt)
function isReadingSettings(s: unknown): s is ReadingSettings {
  if (!isObject(s) || Object.keys(NO_READING_SETTINGS).some((key) => !(key in s)) || !isObject(s.speeds) || !Object.keys(s.speeds).every((l) => Object.hasOwn(LANGUAGES, l)) || !isObject(s.windows) || !Object.values(s.windows).every((w) => isObject(w) && typeof w.isDriving === 'boolean')) return false
  if (!Array.isArray(s.homeMinutes) || !Array.isArray(s.genres) || !s.genres.every((g) => isText(g) && g.length <= 60) || !Array.isArray(s.languages) || !s.languages.every((l) => isText(l) && Object.hasOwn(LANGUAGES, l)) || !orNull(isId)(s.routineId)) return false
  try { cleanReadingSettings(s as unknown as ReadingSettings); return true } catch { return false }
}

const isDayCheck = (c: unknown): c is DayCheck => isObject(c) && isId(c.id) && isDate(c.date) && CHECKED.includes(c.what as never) && isMoment(c.checkedAt)
const isWaterDay = (d: unknown): d is WaterDay => isObject(d) && isId(d.id) && isDate(d.date) && isWhole(0, MOST_WATER)(d.ml) && isWhole(...TARGETS)(d.targetMl)
const isMonth = (d: unknown): d is string => isDate(d) && (d as string).endsWith('-01')
const isBudgetCategory = (c: unknown): c is BudgetCategory =>
  isObject(c) && isId(c.id) && isText(c.name) && c.name.trim() !== '' && c.name.length <= 100 && CURRENCY_CODES.includes(c.currency as never) && (c.kind === 'spending' || c.kind === 'savings') &&
  Array.isArray(c.covers) && c.covers.length <= 40 && c.covers.every((k) => isText(k) && k !== '' && k.length <= 60) && orNull(isId)(c.pocketId) && isText(c.rollover) && Object.hasOwn(ROLLOVERS, c.rollover) &&
  isWhole(0, 100_000)(c.position) && orNull(isMonth)(c.endsOn)
const isBudgetMove = (m: unknown): m is BudgetMove =>
  isObject(m) && isId(m.id) && isMonth(m.month) && CURRENCY_CODES.includes(m.currency as never) && orNull(isId)(m.fromId) && orNull(isId)(m.toId) && isMoment(m.recordedAt) &&
  (m.kind === 'carry' ? m.fromId === null && (isAmount(m.amount) || (m.amount === 0 && m.toId === null)) : m.kind === 'allocate' && m.fromId !== m.toId && isAmount(m.amount))

function isScheduled(p: unknown): p is ScheduledPayment {
  return (
    isObject(p) && isId(p.id) && isText(p.name) && p.name !== '' && orNull(isAmount)(p.amount) &&
    (p.kind === 'expense' || p.kind === 'income') && typeof p.fundsNextMonth === 'boolean' && (p.kind === 'income' || !p.fundsNextMonth) && CURRENCY_CODES.includes(p.currency as never) &&
    isText(p.category) && p.category.trim() !== '' && p.category.length <= 60 && isText(p.paidFrom) && p.paidFrom.length <= 100 &&
    isText(p.frequency) && Object.hasOwn(FREQUENCIES, p.frequency) && isDate(p.firstDue) && orNull(isDate)(p.endsOn) && orNull(isDate)(p.pausedOn) &&
    Array.isArray(p.skippedDates) && p.skippedDates.every(isDate) && isObject(p.postponed) && Object.entries(p.postponed).every((e) => e.every(isDate)) &&
    orNull((v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 60)(p.remindDays)
  )
}

type FoodPart = FoodLists & { foodSettings: FoodSettings | null }

function readFood(file: Loose): FoodPart {
  const lists = Object.fromEntries(FOOD_LISTS.map((name) => {
    const saved = file[name] ?? NO_FOOD[name]
    const newer = (record: Loose): Loose => (name === 'foods' ? { ...usualPack(record.ideaKey as string), priceAt: null } : name === 'recipes' ? { drawing: null } : name === 'photos' ? { origin: 'upload' } : name === 'plannedMeals' ? { used: null } : {})
    const list = Array.isArray(saved) ? saved.map((record: unknown) => (isObject(record) ? { ...newer(record), ...record } : record)) : saved
    if (!Array.isArray(list) || !list.every(FOOD_CHECKS[name].isValid)) throw damaged(FOOD_CHECKS[name].called)
    return [name, list]
  })) as unknown as FoodLists
  const settings = file.foodSettings ?? null
  if (settings !== null && !isSettings(settings)) throw damaged('food preferences')

  const known = (list: { id: string }[]) => {
    const ids = new Set(list.map((item) => item.id))
    return (id: string | null) => (id !== null && ids.has(id) ? id : null)
  }
  const [photo, meal, food, trip] = [known(lists.photos), known(lists.plannedMeals), known(lists.foods), known(lists.shoppingTrips)]
  return {
    ...lists,
    foodSettings: settings,
    recipes: lists.recipes.map((r) => ({ ...r, photoId: photo(r.photoId) })),
    foodLog: lists.foodLog.map((e) => ({ ...e, photoId: photo(e.photoId), mealId: meal(e.mealId) })),
    shoppingItems: lists.shoppingItems.map((i) => ({ ...i, foodId: food(i.foodId), tripId: trip(i.tripId) })),
  }
}

const isNumber = (from: number, to: number) => (v: unknown) => typeof v === 'number' && v >= from && v <= to
const isWhole = (from: number, to: number) => (v: unknown) => Number.isInteger(v) && isNumber(from, to)(v)
const isListOf = (check: (v: unknown) => boolean) => (v: unknown) => Array.isArray(v) && v.every(check)
const isOneOf = (options: readonly string[]) => (v: unknown) => options.includes(v as string)
const isName = (v: unknown) => isText(v) && v.trim() !== '' && v.length <= 300
const isMoment = (v: unknown) => isText(v) && !Number.isNaN(Date.parse(v))
const isFlag = (v: unknown) => typeof v === 'boolean'
const isIngredient = (v: unknown) => isObject(v) && isId(v.foodId) && isNumber(0, 1_000_000)(v.quantity)
const isPart = (v: unknown) => isObject(v) && isId(v.recipeId) && isNumber(0.01, 20)(v.portions) &&
  (v.cooked === undefined || (isObject(v.cooked) && isMoment(v.cooked.at) && isListOf(isIngredient)(v.cooked.used)))
const isKcal = orNull(isWhole(0, 20_000))
const isCents = orNull(isWhole(0, 100_000_000))

/** A record is valid when each of its fields is. Listing the fields by type means none can be forgotten. */
const hasFields = <T>(fields: { [Field in Exclude<keyof T, 'stamp'>]-?: (v: unknown) => boolean }) => (record: unknown): record is T =>
  isObject(record) && Object.entries<(v: unknown) => boolean>(fields).every(([name, check]) => check(record[name]))

const FOOD_CHECKS: { [Name in keyof FoodLists]: { called: string; isValid: (v: unknown) => boolean } } = {
  foods: { called: 'ingredients', isValid: hasFields<Food>({
    id: isId, name: isName, unit: isOneOf(UNITS), pieceGrams: orNull(isNumber(0.01, 100_000)), aisle: isOneOf(AISLES), kcal: orNull(isNumber(0, 1000)), protein: orNull(isNumber(0, 100)),
    source: isText, pack: orNull(isNumber(0.001, 1_000_000)), packName: (v) => isText(v) && v.length <= 50, price: isCents, priceFor: orNull(isNumber(0.001, 1_000_000)), priceAt: orNull(isMoment), stock: isNumber(0, 1_000_000), stockAt: orNull(isMoment), ideaKey: orNull(isText),
  }) },
  // Only real pictures: another kind of address could run code or call a server.
  photos: { called: 'photos', isValid: hasFields<Photo>({ id: isId, origin: isOneOf(ORIGINS), data: (v) => isText(v) && v.length <= MAX_PHOTO && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]*$/.test(v) }) },
  recipes: { called: 'recipes', isValid: hasFields<Recipe>({
    id: isId, name: isName, kind: isOneOf(KINDS), role: orNull(isOneOf(ROLES)), slots: isListOf(isOneOf(SLOTS)), styles: isListOf(isOneOf(STYLES)), servings: isWhole(1, 50),
    prepMinutes: orNull(isWhole(0, 1440)), cookMinutes: orNull(isWhole(0, 1440)), ingredients: isListOf(isIngredient), steps: isListOf(isText), kcal: isKcal, protein: isKcal,
    fridgeDays: orNull(isWhole(0, 30)), freezerMonths: orNull(isWhole(0, 24)), office: isFlag, mealPrep: isFlag, favourite: isFlag, note: isText, source: isText, photoId: orNull(isId), drawing: orNull((v) => isText(v) && v !== '' && v.length <= 40), ideaKey: orNull(isText),
  }) },
  plannedMeals: { called: 'planned meals', isValid: hasFields<PlannedMeal>({
    id: isId, date: isDate, slot: isOneOf(SLOTS), name: isName, parts: isListOf(isPart), changes: isListOf(isIngredient), cookedAt: orNull(isMoment), used: orNull(isListOf(isIngredient)),
  }) },
  foodLog: { called: 'food records', isValid: hasFields<FoodEntry>({
    id: isId, date: isDate, slot: isOneOf(SLOTS), mealId: orNull(isId), name: isName, note: isText, kcal: isKcal, protein: isKcal, photoId: orNull(isId), recordedAt: isMoment,
  }) },
  shoppingTrips: { called: 'shopping trips', isValid: hasFields<ShoppingTrip>({ id: isId, date: isDate, store: (v) => isText(v) && v.length <= 100 }) },
  shoppingItems: { called: 'shopping items', isValid: hasFields<ShoppingItem>({
    id: isId, foodId: orNull(isId), name: isName, quantity: orNull(isNumber(0.001, 1_000_000)), estimate: isCents, price: isCents, boughtAt: orNull(isMoment), tripId: orNull(isId),
  }) },
}

const isSettings = hasFields<FoodSettings>({
  kcalTarget: orNull(isWhole(1, 20_000)), weeklyBudget: isCents, weekdayMinutes: isWhole(5, 240), likes: isListOf(isText), dislikes: isListOf(isText), notAtWork: isListOf(isText),
  hiddenIdeas: isListOf(isText), cardLimit: isCents, cardBalance: isWhole(0, 100_000_000), cardBalanceAt: orNull(isMoment),
})
