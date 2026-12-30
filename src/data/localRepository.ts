import { NO_READING_SETTINGS } from '../domain/reading'
import type { AllData } from '../domain/backup'
import type { DayCheck } from '../domain/dayCheck'
import { NO_DAY_SETTINGS } from '../domain/days'
import { OLDER_ACTIVITY, OLDER_ANNUAL_GOAL, OLDER_BOOK, OLDER_GOAL, OLDER_ROUTINE, OLDER_SCHEDULED, OLDER_TRANSACTION, readMarks, withMilestones } from '../domain/defaults'
import { FOOD_LISTS, type FoodLists } from '../domain/food/data'
import { NO_SETTINGS, type Food } from '../domain/food/food'
import { usualPack } from '../domain/food/ideas'
import { monthRange } from '../domain/dates'
import { canPayForShopping, monthOf, type Transaction } from '../domain/money'
import { isSame, revisionOf, stampFor, type Stamped } from '../domain/stamp'
import type { WaterDay } from '../domain/water'
import { ConflictError, LISTS, type ListName, type Lists, type Repository } from './Repository'

type Store = Pick<Storage, 'getItem' | 'setItem'>
type Saved = Stamped & { id: string }

/** Records saved by an older version lack the newer fields. */
const UPGRADES: { [Name in ListName]?: (record: Lists[Name][number]) => Lists[Name][number] } = {
  activities: (a) => ({ ...OLDER_ACTIVITY, ...a, optional: false }),
  routines: (r) => ({ ...OLDER_ROUTINE, ...r }),
  books: (b) => ({ ...OLDER_BOOK, ...b }),
  scheduledPayments: (p) => ({ ...OLDER_SCHEDULED, ...p }),
  transactions: (t) => ({ ...OLDER_TRANSACTION, ...t }),
  goals: (g) => ({ ...OLDER_GOAL, ...g }),
  annualGoals: (g) => withMilestones({ ...OLDER_ANNUAL_GOAL, ...g }),
  foods: (f) => ({ ...f, ...((f as Partial<Food>).pack === undefined ? { ...usualPack(f.ideaKey), priceAt: null } : {}) }),
  recipes: (r) => ({ ...r, drawing: r.drawing ?? null }),
  photos: (p) => ({ ...p, origin: p.origin ?? 'upload' }),
  plannedMeals: (m) => ({ ...m, used: m.used ?? null }),
}

/** Who points at a removed record, and with which field. */
const LINKS: [list: ListName, field: string, to: ListName][] = [
  ['activities', 'routineId', 'routines'], ['activities', 'goalId', 'goals'], ['activities', 'movedFromId', 'activities'], ['routines', 'goalId', 'goals'],
  ['transactions', 'scheduledId', 'scheduledPayments'], ['transactions', 'tripId', 'shoppingTrips'], ['transactions', 'pocketId', 'pockets'], ['recipes', 'photoId', 'photos'], ['budgetCategories', 'pocketId', 'pockets'], ['books', 'photoId', 'photos'], ['readingSessions', 'activityId', 'activities'],
  ['foodLog', 'photoId', 'photos'], ['foodLog', 'mealId', 'plannedMeals'], ['shoppingItems', 'foodId', 'foods'], ['shoppingItems', 'tripId', 'shoppingTrips'],
]

/** Keeps everything in this browser only. It checks every save, so a record never points at something that is gone. */
export function createLocalRepository(store: Store, prefix: string, seed: () => AllData): Repository {
  /** What a change has written so far. It reaches the browser's storage at the end, all of it or nothing. */
  let pending: Map<string, string> | null = null
  const keyOf = (name: keyof AllData) => `${prefix}:${name}:v1`

  function read<Name extends keyof AllData>(name: Name): AllData[Name] {
    const saved = pending?.get(keyOf(name)) ?? store.getItem(keyOf(name))
    if (saved !== null) return JSON.parse(saved) as AllData[Name]
    // Everything that is missing is saved at once. Otherwise a reload could mix the ids of two seeds.
    const first = seed()
    for (const part of Object.keys(first) as (keyof AllData)[]) if (store.getItem(keyOf(part)) === null) store.setItem(keyOf(part), JSON.stringify(first[part]))
    return first[name]
  }
  const write = <Name extends keyof AllData>(name: Name, value: AllData[Name]) => void pending!.set(keyOf(name), JSON.stringify(value))

  function together(change: () => void) {
    pending = new Map()
    const before = new Map<string, string>()
    try {
      change()
      for (const [key, value] of pending) {
        const old = store.getItem(key)
        store.setItem(key, value)
        if (old !== null) before.set(key, old)
      }
    } catch (cause) {
      for (const [key, value] of before) store.setItem(key, value)
      throw cause
    } finally {
      pending = null
    }
  }

  const upgraded = (name: ListName, record: Saved) => (UPGRADES[name] as ((record: Saved) => Saved) | undefined)?.(record) ?? record
  function readList<Name extends ListName>(name: Name): Lists[Name] {
    const list = (read(name) as Saved[]).map((record) => ({ ...upgraded(name, record), stamp: record.stamp ?? stampFor(record.id, 1) }))
    return (name === 'transactions' ? withTrueLinks(list as unknown as Transaction[]) : list) as unknown as Lists[Name]
  }
  /** Links that an older version could leave between two currencies. The transaction itself stays whole. */
  function withTrueLinks(list: Transaction[]): Transaction[] {
    const payments = new Map(readList('scheduledPayments').map((p) => [p.id, p]))
    return list.map((t) => {
      const payment = payments.get(t.scheduledId ?? '')
      return { ...t, tripId: canPayForShopping(t) ? t.tripId : null, ...(payment && (payment.currency !== t.currency || payment.kind !== t.kind) ? { scheduledId: null, scheduledFor: null } : {}) }
    })
  }

  /** One counter for everything, so that of any two records you can tell which one was saved later. */
  function freshStamp(key: string) {
    const counter = `${prefix}:revisions`
    const next = Number(pending?.get(counter) ?? store.getItem(counter) ?? 1) + 1
    if (pending) pending.set(counter, String(next))
    else store.setItem(counter, String(next))
    return stampFor(key, next)
  }
  /** The record to store in place of the old one. A newer one than you read is never replaced. */
  function newer<T extends Stamped>(key: string, old: T | undefined, changed: T): T {
    const seen = revisionOf(key, changed)
    if (old === undefined && seen !== null) throw new ConflictError() // you deleted it somewhere else
    if (old !== undefined && isSame(old, changed)) return old
    if (old !== undefined && seen !== revisionOf(key, old)) throw new ConflictError()
    return { ...changed, stamp: freshStamp(key) }
  }

  function saveList(name: ListName, changed: Saved[] | undefined) {
    if (!changed || changed.length === 0) return
    const records = new Map((readList(name) as Saved[]).map((r) => [r.id, r]))
    for (const record of changed) records.set(record.id, newer(record.id, records.get(record.id), upgraded(name, record)))
    assertOnce(name, [...records.values()])
    write(name, [...records.values()] as never)
  }
  /** What can be true only once: paying a due date, a routine on a day, eating a planned meal. */
  function assertOnce(name: ListName, records: unknown[]) {
    const isRepeated = <T,>(keys: (record: T) => unknown[]) => {
      const known = (records as T[]).map(keys).filter((key) => key.every((k) => k !== null)).map((key) => key.join())
      return new Set(known).size < known.length
    }
    if (name === 'transactions' && isRepeated<Lists['transactions'][number]>((t) => [t.scheduledId, t.scheduledFor])) throw new Error('This payment is already marked as paid.')
    if (name === 'activities' && isRepeated<Lists['activities'][number]>((a) => [a.routineId, a.routineDate])) throw new ConflictError()
    if (name === 'budgetMoves' && isRepeated<Lists['budgetMoves'][number]>((m) => [m.kind === 'carry' && m.toId === null ? m.month : null, m.currency])) throw new ConflictError()
    if (name === 'dayChecks' && isRepeated<Lists['dayChecks'][number]>((c) => [c.date, c.what])) throw new ConflictError()
    if (name === 'waterDays' && isRepeated<Lists['waterDays'][number]>((d) => [d.date])) throw new ConflictError()
    if (name === 'foodLog' && isRepeated<Lists['foodLog'][number]>((e) => [e.mealId])) throw new ConflictError()
  }
  function removeFrom(name: ListName, removed: Saved[] | undefined) {
    if (!removed || removed.length === 0) return
    const ids = new Set(removed.map((r) => r.id))
    for (const old of readList(name) as Saved[]) {
      const read = removed.find((r) => r.id === old.id)
      if (read?.stamp !== undefined && read.stamp !== old.stamp) throw new ConflictError()
    }
    write(name, (readList(name) as Saved[]).filter((r) => !ids.has(r.id)) as never)
    if (name === 'budgetCategories' && readList('budgetMoves').some((m) => ids.has(m.fromId ?? '') || ids.has(m.toId ?? ''))) throw new ConflictError() // it was used in the meantime
    if (name === 'books') write('readingSessions', readList('readingSessions').filter((s) => !ids.has(s.bookId)))
    if (name === 'pockets') write('pocketMoves', readList('pocketMoves').filter((m) => !ids.has(m.pocketId))) // what was in it goes with it
    for (const [list, field] of LINKS.filter(([, , to]) => to === name)) {
      write(list, (readList(list) as unknown as (Saved & Record<string, unknown>)[]).map((r) => (ids.has(r[field] as string) ? { ...r, [field]: null, stamp: freshStamp(r.id) } : r)) as never)
    }
  }

  const allMarks = () => Object.fromEntries(Object.entries(readMarks(read('modes'))).map(([date, mark]) => [date, { ...mark, stamp: mark.stamp ?? stampFor(date, 1) }]))
  const settingsOf = <Name extends 'daySettings' | 'foodSettings' | 'readingSettings'>(name: Name): AllData[Name] => {
    const saved = read(name)
    return saved && { ...(name === 'daySettings' ? { places: [] } : {}), ...saved, stamp: saved.stamp ?? stampFor(name, 1) }
  }
  const inRange = (from: string, to: string) => (date: string | null) => date !== null && date >= from && date <= to // ISO dates sort in calendar order

  return {
    async save({ marks, daySettings, foodSettings, readingSettings, remove = {}, ...lists }) {
      together(() => {
        for (const name of LISTS) saveList(name, lists[name])
        if (marks) {
          const all = allMarks()
          for (const [date, mark] of Object.entries(marks.set)) all[date] = newer(date, all[date], mark) as (typeof all)[string]
          for (const [date, mark] of Object.entries(marks.clear)) {
            if (all[date] && all[date].stamp !== mark.stamp) throw new ConflictError()
            delete all[date]
          }
          write('modes', all)
        }
        if (daySettings) write('daySettings', newer('daySettings', settingsOf('daySettings') ?? undefined, daySettings))
        if (foodSettings) write('foodSettings', newer('foodSettings', settingsOf('foodSettings') ?? undefined, foodSettings))
        if (readingSettings) write('readingSettings', newer('readingSettings', settingsOf('readingSettings') ?? undefined, readingSettings))
        for (const name of [...LISTS].reverse()) removeFrom(name, remove[name])
      })
    },

    async listActivities(from, to) {
      const isInside = inRange(from, to)
      return readList('activities').filter((a) => isInside(a.plannedDate) || isInside(a.routineDate) || isInside(a.completedOn))
    },
    listRoutines: async () => readList('routines'),
    listGoals: async () => readList('goals'),
    listAnnualGoals: async () => readList('annualGoals'),
    listTransactions: async (from, to) => readList('transactions').filter((t) => inRange(from, to)(t.date)),
    async listMonth(day) {
      const { from, to } = monthRange(day)
      return readList('transactions').filter((t) => inRange(from, to)(t.date) || monthOf(t) === from)
    },
    listScheduledPayments: async () => readList('scheduledPayments'),
    listPaid: async () => readList('transactions').filter((t) => t.scheduledId !== null),
    savings: async () => ({ pockets: readList('pockets'), moves: readList('pocketMoves'), spent: readList('transactions').filter((t) => t.pocketId !== null) }),
    budget: async () => ({ categories: readList('budgetCategories'), moves: readList('budgetMoves') }),
    reading: async () => ({ books: readList('books'), sessions: readList('readingSessions'), settings: settingsOf('readingSettings') ?? NO_READING_SETTINGS }),
    listDayChecks: async (from, to) => readList('dayChecks').filter((c) => inRange(from, to)(c.date)),
    listWater: async () => readList('waterDays'),
    listMarks: async (from, to) => Object.fromEntries(Object.entries(allMarks()).filter(([date]) => inRange(from, to)(date))),
    daySettings: async () => settingsOf('daySettings') ?? NO_DAY_SETTINGS,
    food: {
      async load() {
        const { foods, recipes, plannedMeals, foodLog, shoppingTrips, shoppingItems } = Object.fromEntries(FOOD_LISTS.map((name) => [name, readList(name)])) as unknown as FoodLists
        return { foods, recipes, plannedMeals, foodLog, shoppingTrips, shoppingItems, settings: settingsOf('foodSettings') ?? NO_SETTINGS }
      },
      settings: async () => settingsOf('foodSettings') ?? NO_SETTINGS,
      photo: async (id) => readList('photos').find((photo) => photo.id === id) ?? null,
    },

    async readAll() {
      const lists = Object.fromEntries(LISTS.map((name) => [name, readList(name)])) as unknown as Lists
      return { ...lists, foodSettings: settingsOf('foodSettings'), readingSettings: settingsOf('readingSettings'), modes: allMarks(), daySettings: settingsOf('daySettings') }
    },
    async restore({ modes, daySettings, foodSettings, readingSettings, ...lists }) {
      together(() => {
        for (const name of LISTS) {
          const restored = (lists[name] as Saved[]).map((r) => ({ ...r, stamp: freshStamp(r.id) }))
          const sameAs = (r: Saved) => (name === 'dayChecks' ? `${(r as DayCheck).date} ${(r as DayCheck).what}` : name === 'waterDays' ? (r as WaterDay).date : r.id) // one of each for a day, whatever its id is
          write(name, [...new Map([...(readList(name) as Saved[]), ...restored].map((r) => [sameAs(r), r])).values()] as never)
        }
        write('modes', { ...allMarks(), ...Object.fromEntries(Object.entries(modes).map(([date, mark]) => [date, { ...mark, stamp: freshStamp(date) }])) })
        if (daySettings) write('daySettings', { ...daySettings, stamp: freshStamp('daySettings') })
        if (foodSettings) write('foodSettings', { ...foodSettings, stamp: freshStamp('foodSettings') })
        if (readingSettings) write('readingSettings', { ...readingSettings, stamp: freshStamp('readingSettings') })
      })
    },
  }
}
