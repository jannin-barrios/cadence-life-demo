import { useCallback, useState, type ReactNode } from 'react'
import type { Repository } from '../data/Repository'
import { saveTransaction } from '../data/reviews'
import { addMonths, formatDate, monthRange, type IsoDate } from '../domain/dates'
import { ownKinds } from '../domain/budget'
import { ACCOUNTS, CURRENCIES, formatMoney, groupByDay, partsOf, type Account, type Transaction, type TransactionKind } from '../domain/money'
import { monthOutlook, unpaid, type Outlook } from '../domain/scheduled'
import './money.css'
import { BudgetDialogs } from './budget/BudgetDialogs'
import { BudgetView, type BudgetRequest } from './budget/BudgetView'
import { MealCard } from './food/MealCard'
import { PocketDialogs, Pockets, type PocketRequest } from './Pockets'
import { MonthNav } from './MonthNav'
import { Problem } from './Problem'
import { ScheduledPayments } from './ScheduledPayments'
import { TransactionDialog } from './TransactionDialog'
import { useStored } from './usePlan'

const withoutAmount = (count: number) => `${count === 1 ? 'One planned amount is' : `${count} planned amounts are`} not known yet, so ${count === 1 ? 'it is' : 'they are'} not counted.`

type Start = { kind: TransactionKind; account: Account; category?: string }
const EXPENSE: Start = { kind: 'expense', account: 'main' }

type Props = { repository: Repository; top: ReactNode; today: IsoDate }

export function MoneyView({ repository, top, today }: Props) {
  const [view, setView] = useState<'Month' | 'Budget'>('Month')
  const [budgetRequest, setBudgetRequest] = useState<BudgetRequest | null>(null)
  const [chosenMonth, setChosenMonth] = useState<IsoDate | null>(null) // null follows the current month
  const [open, setOpen] = useState<Transaction | Start | null>(null)
  const [pocket, setPocket] = useState<PocketRequest | null>(null)
  const [account, setAccount] = useState<Account | null>(null) // null shows both in the history
  const [savedTimes, setSavedTimes] = useState(0) // the meal card reads its balance again after every change
  const month = chosenMonth ?? today
  const { from, to } = monthRange(month)
  const isThisMonth = today >= from && today <= to
  const isNextMonth = from > today // the plan of what comes, without anything that happened
  const { data, error, reload, change } = useStored(
    useCallback(async () => {
      const [transactions, payments, paid, savings, plan, goals, before] = await Promise.all([
        repository.listMonth(from), repository.listScheduledPayments(), repository.listPaid(), repository.savings(), repository.budget(), repository.listAnnualGoals(), repository.listMonth(addMonths(from, -1)),
      ])
      return { transactions, payments, paid, savings, plan, goals, before }
    }, [repository, from]),
  )
  const transactions = data?.transactions.filter((t) => t.date >= from && t.date <= to) ?? null // what is for this month, but came earlier, is only in the summary
  const history = transactions?.filter((t) => account === null || t.account === account) ?? []
  // The plan belongs to this month and the next. An earlier month shows only what really happened.
  const hasPlan = isThisMonth || isNextMonth
  const planOpen = data && hasPlan ? unpaid(data.payments, data.paid, today, to) : []
  const goalOf = (pocketId: string) => data?.goals.find((g) => g.milestones.some((m) => m.rule?.kind === 'saved' && m.rule.pocketId === pocketId))?.title
  const paysName = (t: Transaction) => data?.payments.find((p) => p.id === t.scheduledId)?.name

  const showMonthOf = (date: IsoDate) => setChosenMonth(date.slice(0, 7) === today.slice(0, 7) ? null : date)

  async function save(transaction: Transaction) {
    const problem = await change(() => saveTransaction(repository, open && 'id' in open ? open : null, transaction))
    setSavedTimes((times) => times + 1)
    // Follow it to its own month, so it never seems to have disappeared.
    if (problem === null && (transaction.date < from || transaction.date > to)) showMonthOf(transaction.date)
    return problem
  }

  return (
    <div className="app">
      <header>
        {top}
        <div className="heading">
          <h1>Money</h1>
          <p className="date">{formatDate(month, { month: 'long', year: 'numeric' })}</p>
          <MonthNav
            onPrevious={() => showMonthOf(addMonths(from, -1))}
            onNext={() => showMonthOf(addMonths(from, 1))}
            isLast={isNextMonth}
            onToday={isThisMonth ? undefined : () => setChosenMonth(null)}
          />
          <div className="money-views" role="group" aria-label="Money view">{(['Month', 'Budget'] as const).map((name) => <button key={name} aria-pressed={view === name} onClick={() => setView(name)}>{name}</button>)}</div>
        </div>
      </header>
      {view === 'Budget' && (
        <main className="wide budget-page">
          <Problem message={error} onReload={() => void reload()} />
          {data === null && !error && <p className="hint loading">Loading your budget…</p>}
          {data && (
              <BudgetView plan={data.plan} facts={{ transactions: data.transactions, open: planOpen, savings: data.savings }} before={{ transactions: data.before, open: [], savings: data.savings }} month={from} {...{ today, goalOf }}
                onOpen={setBudgetRequest} onSpend={(category) => setOpen({ ...EXPENSE, category })} onSave={(changes) => change(() => repository.save(changes))}
                aside={<>
                {data.plan.categories.length > 0 && !isNextMonth && <Pockets savings={data.savings} onOpen={setPocket} />}
                {!isNextMonth && <MealCard key={savedTimes} {...{ repository, today }} transactions={transactions ?? []} month={from} onAdd={(kind) => setOpen({ kind, account: 'meal_card' })} onChanged={() => setSavedTimes((times) => times + 1)} />}
                </>} />
          )}
        </main>
      )}
      {view === 'Month' && <main className="wide money-page">
        <Problem message={error} onReload={() => void reload()} />
        {transactions === null && !error && <p className="hint loading">Loading your money…</p>}
        {transactions?.length === 0 && (
          <div className="panel empty">
            <h2>{isNextMonth ? `${formatDate(from, { month: 'long' })} has not started` : 'Nothing recorded this month'}</h2>
            <p>{isNextMonth ? 'This is only its plan. What you record appears once it happens.' : 'Add what you spend or receive, in euros or pesos.'}</p>
          </div>
        )}
        {data && (
          <div className="summaries">
            {monthOutlook(data.transactions, planOpen, from, isThisMonth, data.savings).map((outlook) => (
              <CurrencySummary key={outlook.currency} {...outlook} month={from} />
            ))}
            {!isNextMonth && <MealCard key={savedTimes} {...{ repository, today }} transactions={transactions ?? []} month={from} onAdd={(kind) => setOpen({ kind, account: 'meal_card' })} onChanged={() => setSavedTimes((times) => times + 1)} />}
          </div>
        )}
        {data && !isNextMonth && <Pockets savings={data.savings} onOpen={setPocket} />}
        {data && hasPlan && <ScheduledPayments {...{ repository, today, change }} payments={data.payments} paid={data.paid} ownKinds={ownKinds(data.plan)} />}
        {transactions && transactions.length > 0 && <div className="ledgers">
          {transactions.some((t) => t.account === 'meal_card') && (
            <div className="filter" role="group" aria-label="Show in the history">
              {([[null, 'All'], ['main', ACCOUNTS.main], ['meal_card', ACCOUNTS.meal_card]] as const).map(([key, name]) => <button key={name} className="light" aria-pressed={key === account} onClick={() => setAccount(key)}>{name}</button>)}
            </div>
          )}
          {groupByDay(history).map((day) => (
          <section key={day.date}>
            <h2 className="day-name">{day.date === today ? 'Today' : formatDate(day.date, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
            <ul className="panel ledger">
              {day.transactions.map((t) => (
                <li key={t.id}>
                  <button className="entry" onClick={() => setOpen(t)}>
                    <span>
                      <span className={t.description ? undefined : 'capital'}>{t.description || t.category}</span>
                      {(t.description || paysName(t) || t.account !== 'main' || t.pocketId || t.forMonth || t.note) && <small>{t.description && <span className="capital">{partsOf(t).map((p) => p.category).join(' and ')}</span>}{[paysName(t) && 'scheduled', t.pocketId && `from ${data?.savings.pockets.find((p) => p.id === t.pocketId)?.name ?? 'savings'}`, t.account !== 'main' && ACCOUNTS[t.account].toLowerCase(), t.forMonth && `for ${formatDate(t.forMonth, { month: 'long' })}`, t.note].filter(Boolean).map((word, i) => `${t.description || i > 0 ? ', ' : ''}${word}`)}</small>}
                    </span>
                    <strong>{t.kind === 'income' ? '+' : ''}{formatMoney(t.amount, t.currency)}</strong>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}</div>}
      </main>}
      {budgetRequest && data && <BudgetDialogs request={budgetRequest} plan={data.plan} savings={data.savings} month={from} today={today} usedKinds={[...new Set([...data.transactions.filter((t) => t.kind === 'expense').flatMap((t) => partsOf(t).map((p) => p.category)), ...data.payments.filter((p) => p.kind === 'expense').map((p) => p.category)])]} latest={() => repository.budget()} save={(changes) => change(() => repository.save(changes))} onClose={() => setBudgetRequest(null)} />}
      <button className="primary quick-add" onClick={() => setOpen(EXPENSE)}>Add money</button>
      {pocket && data && <PocketDialogs request={pocket} savings={data.savings} {...{ repository, change, today }} onClose={() => setPocket(null)} />}
      {open && (
        <TransactionDialog
          repository={repository}
          transaction={'id' in open ? open : null}
          start={'id' in open ? undefined : open}
          pays={'id' in open ? paysName(open) : undefined}
          day={hasPlan ? today : from}
          today={today}
          onClose={() => setOpen(null)}
          onSave={save}
          onDelete={async (removed) => { const problem = await change(() => saveTransaction(repository, removed, null)); setSavedTimes((times) => times + 1); return problem }}
        />
      )}
    </div>
  )
}

function CurrencySummary({ currency, received, arrivedBefore, keptForLater, spent, stillToPay, stillToReceive, withoutAmount: unknown, left, setAside, fromSavings, spending, month }: Outlook & { month: IsoDate }) {
  const { name } = CURRENCIES[currency]
  const hasPlan = stillToPay > 0 || setAside !== 0 || fromSavings > 0 // otherwise the difference already says it
  return (
    <section aria-label={name}>
      <h2>{name}</h2>
      <div className="panel money">
        <dl>
          <div><dt>Spent</dt><dd>{formatMoney(spent, currency)}</dd></div>
          <div><dt>Received</dt><dd>{formatMoney(received, currency)}</dd></div>
          <div><dt>Difference</dt><dd>{formatMoney(received - spent, currency)}</dd></div>
          {stillToPay > 0 && <div><dt>Still to pay</dt><dd>{formatMoney(stillToPay, currency)}</dd></div>}
          {setAside !== 0 && <div><dt>{setAside > 0 ? 'Put aside' : 'Taken back from savings'}</dt><dd>{formatMoney(Math.abs(setAside), currency)}</dd></div>}
          {fromSavings > 0 && <div><dt>Spent from savings</dt><dd>{formatMoney(fromSavings, currency)}</dd></div>}
          {hasPlan && <div><dt>Left to spend</dt><dd>{formatMoney(left, currency)}</dd></div>}
          {stillToReceive > 0 && <div><dt>Still to receive</dt><dd>{formatMoney(stillToReceive, currency)}</dd></div>}
          {stillToReceive > 0 && <div><dt>Left, if all of it arrives</dt><dd>{formatMoney(left + stillToReceive, currency)}</dd></div>}
        </dl>
        {arrivedBefore > 0 && <p className="hint">{formatMoney(arrivedBefore, currency)} of what you received arrived before {formatDate(month, { month: 'long' })}, and is for it.</p>}
        {keptForLater > 0 && <p className="hint">{formatMoney(keptForLater, currency)} more arrived for {formatDate(addMonths(month, 1), { month: 'long' })}. It is not counted here.</p>}
        {unknown > 0 && <p className="hint">{withoutAmount(unknown)}</p>}
        {hasPlan && <p className="hint">From what you recorded. It is not a bank balance.{fromSavings > 0 && ' What savings paid was put aside before, so it is not taken away twice.'}</p>}
        {spending.length > 0 && (
          <ul aria-label={`Spending by category, ${name}`}>
            {spending.map(({ category, amount }) => (
              <li key={category}>
                <span className="capital">{category}</span>
                <strong>{formatMoney(amount, currency)}</strong>
                <i className="share" style={{ backgroundSize: `${(amount / spent) * 100}% 100%` }} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
