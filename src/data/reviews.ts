import type { DayCheck } from '../domain/dayCheck'
import type { IsoDate } from '../domain/dates'
import type { Transaction } from '../domain/money'
import type { Repository } from './Repository'

const reviewOf = async (repository: Repository, date: IsoDate): Promise<DayCheck[]> => (await repository.listDayChecks(date, date)).filter((c) => c.what === 'spending')

/** An expense that is removed, or goes to another day, leaves nothing behind to show that the day changed. So the review of that day goes with it, in the same change. */
export async function leavingItsDay(repository: Repository, before: Transaction | null, after: Transaction | null): Promise<DayCheck[]> {
  if (before?.kind !== 'expense' || (after?.kind === 'expense' && after.date === before.date)) return []
  return reviewOf(repository, before.date)
}

/** Saves money you wrote down, or removes it. */
export async function saveTransaction(repository: Repository, before: Transaction | null, after: Transaction | null): Promise<void> {
  const dayChecks = await leavingItsDay(repository, before, after)
  await repository.save({ transactions: after ? [after] : [], remove: { transactions: before && !after ? [before] : [], dayChecks } })
}
