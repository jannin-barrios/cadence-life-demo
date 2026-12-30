import type { Activity } from '../domain/activity'
import type { AnnualGoal } from '../domain/annualGoal'
import type { AllData } from '../domain/backup'
import type { IsoDate } from '../domain/dates'
import { FOOD_LISTS, type FoodData, type FoodLists } from '../domain/food/data'
import type { FoodSettings, Photo } from '../domain/food/food'
import type { DayCheck } from '../domain/dayCheck'
import type { WaterDay } from '../domain/water'
import type { Goal } from '../domain/goal'
import type { Transaction } from '../domain/money'
import type { BudgetPlan } from '../domain/budget'
import type { Reading, ReadingSettings } from '../domain/reading'
import type { DayMarks, DaySettings } from '../domain/days'
import type { MarkChange } from '../domain/dayChange'
import type { Routine } from '../domain/routine'
import type { Pocket, PocketMove, Savings } from '../domain/savings'
import type { ScheduledPayment } from '../domain/scheduled'

/** Every list of records with an id. In this order nothing is saved before what it points at. */
export const LISTS = ['goals', 'annualGoals', 'routines', 'scheduledPayments', 'pockets', 'budgetCategories', 'activities', ...FOOD_LISTS, 'books', 'readingSessions', 'transactions', 'pocketMoves', 'budgetMoves', 'dayChecks', 'waterDays'] as const satisfies readonly (keyof AllData)[]
export type Lists = FoodLists & Pick<AllData, 'goals' | 'annualGoals' | 'routines' | 'scheduledPayments' | 'activities' | 'transactions' | 'budgetCategories' | 'budgetMoves' | 'books' | 'readingSessions' | 'dayChecks' | 'waterDays'> & { pockets: Pocket[]; pocketMoves: PocketMove[] }
export type ListName = keyof Lists

/** One change of the user, however many records it touches. */
export type Changes = Partial<Lists> & {
  marks?: MarkChange
  daySettings?: DaySettings
  foodSettings?: FoodSettings
  readingSettings?: ReadingSettings
  /** Records that pointed at a removed one stay, without the link. */
  remove?: Partial<Lists>
}

/** Somebody saved a newer version of a record, or deleted it, after this page read it. Nothing was saved. */
export class ConflictError extends Error {
  constructor() {
    super('This was changed somewhere else after it was opened here, so nothing was saved. The newest version is loaded now: open it again and repeat your change.')
  }
}

/**
 * Everything the screens are allowed to know about storage.
 * The demo keeps everything in the visitor's browser. Another version could keep it somewhere else, and no screen would change.
 */
export interface Repository {
  /**
   * Creates, updates and removes: all of it or nothing. A record that has changed since it was read is not overwritten or removed:
   * that throws a ConflictError. Saving the same thing twice does nothing the second time, so it is safe to try again.
   */
  save(changes: Changes): Promise<void>

  /**
   * Stored activities planned between two dates, both included. Also returns those whose routine
   * meant a day in that range, even if you moved them away, so the routine does not suggest them again,
   * and those that happened in it although they were planned for another day.
   */
  listActivities(from: IsoDate, to: IsoDate): Promise<Activity[]>
  listRoutines(): Promise<Routine[]>
  listGoals(): Promise<Goal[]>
  listAnnualGoals(): Promise<AnnualGoal[]>
  /** Income and expenses between two dates, both included. */
  listTransactions(from: IsoDate, to: IsoDate): Promise<Transaction[]>
  /** The same for the month of a day, and also the income that came earlier and is for it. */
  listMonth(day: IsoDate): Promise<Transaction[]>
  listScheduledPayments(): Promise<ScheduledPayment[]>
  /** Every transaction that confirms a scheduled payment or expected income, whatever its date. */
  listPaid(): Promise<Transaction[]>
  /** Every pocket, what was put aside, and every expense that a pocket paid, whatever its date. */
  savings(): Promise<Savings>
  /** The categories of your budget, and every decision about them. */
  budget(): Promise<BudgetPlan>
  /** Your books, every reading session, and how you read. */
  reading(): Promise<Reading>
  /** What you settled about each day: its spending, and the meals that you did not eat. */
  listDayChecks(from: IsoDate, to: IsoDate): Promise<DayCheck[]>
  /** The water you wrote down, a record for each day. */
  listWater(): Promise<WaterDay[]>
  /** The days whose kind you chose yourself. The others follow your usual week. */
  listMarks(from: IsoDate, to: IsoDate): Promise<DayMarks>
  daySettings(): Promise<DaySettings>

  food: FoodStore

  readAll(): Promise<AllData>
  /** Adds everything from a backup. Records with the same id are replaced on purpose, others are kept. */
  restore(data: AllData): Promise<void>
}

export interface FoodStore {
  /** Everything except the photos. */
  load(): Promise<FoodData>
  settings(): Promise<FoodSettings>
  photo(id: string): Promise<Photo | null>
}
