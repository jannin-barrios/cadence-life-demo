import { hasFacts, reopen, type Activity } from '../domain/activity'
import type { DayCheck } from '../domain/dayCheck'
import type { FoodEntry } from '../domain/food/meals'
import { reopen as reopenMilestone } from '../domain/milestone'
import { unlink, type Transaction } from '../domain/money'
import { ownDate, putBack, unskipDue, type Due, type ScheduledPayment } from '../domain/scheduled'
import type { Undo } from './changeRoutine'
import type { Repository } from './Repository'
import { leavingItsDay } from './reviews'

/**
 * Takes back one thing you just confirmed. Each one reads the record again first, so it undoes only that:
 * the same record goes back, no other is added, and what you changed in the meantime stays.
 */
export const undoActivities = (repository: Repository, changed: Activity[]): Undo => async () => {
  const stored = (await Promise.all([...new Set(changed.map((a) => a.plannedDate))].map((date) => repository.listActivities(date, date)))).flat()
  const back = changed.flatMap((a) => stored.filter((s) => s.id === a.id && s.status === a.status && s.status !== 'open').slice(0, 1))
  if (back.some((s) => hasFacts(s) && !hasFacts(changed.find((a) => a.id === s.id)!))) throw new Error('You wrote down how it went since then. To erase that too, open it and use Undo there.')
  if (back.length > 0) await repository.save({ activities: back.map(reopen) })
}

/** The milestone is open again. That it was confirmed, and taken back, stays in its history. */
export const undoMilestone = (repository: Repository, goalId: string, milestoneId: string, now: () => string): Undo => async () => {
  const goal = (await repository.listAnnualGoals()).find((g) => g.id === goalId)
  if (!goal?.milestones.some((m) => m.id === milestoneId && m.doneOn !== null)) return
  await repository.save({ annualGoals: [{ ...goal, milestones: goal.milestones.map((m) => (m.id === milestoneId ? reopenMilestone(m, '', now()) : m)) }] })
}

export const undoCheck = (repository: Repository, { date, what }: DayCheck): Undo => async () => {
  const stored = (await repository.listDayChecks(date, date)).filter((c) => c.what === what)
  if (stored.length > 0) await repository.save({ remove: { dayChecks: stored } })
}

/** Only what one tap wrote: the planned meal is still planned. */
export const undoEaten = (repository: Repository, entry: Pick<FoodEntry, 'id'>): Undo => async () => {
  const stored = (await repository.food.load()).foodLog.filter((e) => e.id === entry.id)
  if (stored.length > 0) await repository.save({ remove: { foodLog: stored } })
}

/**
 * The due date is open again. A transaction that this confirmation wrote goes away. One that was already there stays, as it was before.
 * @param known the transaction as it was, when it was already recorded
 * @param learned the payment that took its amount from this one
 */
export const undoPaid = (repository: Repository, transaction: Transaction, known: Transaction | null, learned: ScheduledPayment | null): Undo => async () => {
  const [stored, payments] = await Promise.all([repository.listPaid(), learned ? repository.listScheduledPayments() : []])
  const mine = stored.find((t) => t.id === transaction.id && t.scheduledId === transaction.scheduledId && t.scheduledFor === transaction.scheduledFor)
  if (!mine) return
  const payment = payments.find((p) => p.id === learned!.id && p.amount === learned!.amount)
  await repository.save({
    ...(payment ? { scheduledPayments: [{ ...payment, amount: null }] } : {}),
    ...(known ? { transactions: [{ ...unlink(mine), forMonth: known.forMonth }] } : { remove: { transactions: [mine], dayChecks: await leavingItsDay(repository, mine, null) } }),
  })
}

/** A date that you skipped or moved is due again on the day it had. */
export const undoDue = (repository: Repository, due: Due): Undo => async () => {
  const payment = (await repository.listScheduledPayments()).find((p) => p.id === due.payment.id)
  if (payment) await repository.save({ scheduledPayments: [putBack(unskipDue(payment, ownDate(due)), ownDate(due), due.payment.postponed[ownDate(due)])] })
}
