import { useCallback } from 'react'
import type { Repository } from '../data/Repository'
import { addMonths, monthRange, type IsoDate } from '../domain/dates'
import { budgetsOf, NO_BUDGET } from '../domain/budget'
import { NO_SAVINGS } from '../domain/savings'
import { unpaid } from '../domain/scheduled'
import { useStored } from './usePlan'

/** This month's money for Home, with the same sums as the Money page: what is left, spent and due, and what each part is for. */
export function useMoney(repository: Repository, today: IsoDate) {
  const { from } = monthRange(today)
  const stored = useStored(useCallback(async () => {
    const [transactions, payments, paid, savings, plan] = await Promise.all([
      repository.listMonth(from), repository.listScheduledPayments(), repository.listPaid(), repository.savings(), repository.budget(),
    ])
    return { transactions, payments, paid, savings, plan }
  }, [repository, from]))
  const { transactions = [], payments = [], paid = [], savings = NO_SAVINGS, plan = NO_BUDGET } = stored.data ?? {}
  const dues = unpaid(payments, paid, today, addMonths(today, 2))
  return { ...stored, transactions, payments, paid, dues, budgets: budgetsOf(from, plan, { transactions, open: dues, savings }) }
}
export type Money = ReturnType<typeof useMoney>
