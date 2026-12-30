import { useCallback, useState, type ReactNode } from 'react'
import type { Repository } from '../data/Repository'
import { saveTransaction } from '../data/reviews'
import { undoCheck, undoDue, undoEaten } from '../data/takeBack'
import { complete, hasFacts, markNotCompleted, reopen, skip, type Activity } from '../domain/activity'
import { checklistOf, GROUPS, isForLater, isOpenNow, isPending, leftOver, reopenedDays, type Group, type Item } from '../domain/checklist'
import { addDays, formatDate, formatMinutes, nowExact, nowInstant, type IsoDate } from '../domain/dates'
import { checkDay, checkOf, type Checked, type DayCheck } from '../domain/dayCheck'
import type { Slot } from '../domain/food/food'
import { eatPlanned, takeOut, type FoodEntry, type PlannedMeal } from '../domain/food/meals'
import { CURRENCY_CODES, formatMoney, type Transaction } from '../domain/money'
import { ownDate, skipDue, type Due } from '../domain/scheduled'
import { isFollowed, levelOn, litres } from '../domain/water'
import './checklist.css'
import { OWN_TARGET, describeDeadline } from './Deadlines'
import { LogDialog } from './food/LogDialog'
import { now as rightNow, photoOf, type FoodStoreView } from './food/useFood'
import { Icon, type IconName } from './Icon'
import { PayDialog } from './PayDialog'
import { Problem } from './Problem'
import { describeDue, planned } from './ScheduledPayments'
import { TransactionDialog } from './TransactionDialog'
import { offerUndo } from './undo'
import { checkWith, type Change } from './useCheck'
import { useDates } from './useDates'
import type { Money } from './useMoney'
import { useTaps } from './useOnce'
import { useStored, type Plan } from './usePlan'
import { useNow } from './useToday'
import { describeWater, type Water } from './Water'
import { Few, SettledRow, ShowCompleted } from './WeekTop'
import { describe } from './words'

type Action = { label: string; run: () => unknown }
/** How one line looks. `verb` is the answer you give most often. The other ones open below it. */
type Line = { title: string; about: string; time?: string | null; icon: IconName; isLate?: boolean; verb: Action; others: Action[]; onOpen?: Action }
type Open = { kind: 'pay'; due: Due; isLater: boolean } | { kind: 'eat'; entry: FoodEntry | null; slot: Slot } | { kind: 'spend'; transaction: Transaction | null }

const DAYS_WATCHED = 14 // an earlier day whose reviewed spending changes is brought back to you

type Props = {
  repository: Repository
  plan: Plan
  change: Change<Plan>
  money: Money
  food: FoodStoreView
  water: Water
  day: IsoDate
  today: IsoDate
  /** Chooses the day of the list, for a screen that has no other way to do it. */
  onDay: (day: IsoDate) => void
  hasDays?: boolean
  onOpen: (screen: 'Money' | 'Food') => void
  onOpenGoal: (goalId: string) => void
  onOpenBook: (bookId: string) => void
  onInspect: (activity: Activity) => void
  onMove: (activity: Activity) => void
  onLog: (activity: Activity) => void
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const spentText = (expenses: Transaction[]) => `${plural(expenses.length, 'expense')}, ${CURRENCY_CODES.flatMap((currency) => {
  const amounts = expenses.filter((t) => t.currency === currency).map((t) => t.amount)
  return amounts.length === 0 ? [] : [formatMoney(amounts.reduce((sum, amount) => sum + amount, 0), currency)]
}).join(' and ')}`

/**
 * What a day still asks you to write down or confirm, from every part of Cadence. It keeps nothing of its own:
 * each line is a record of Calendar, Money, Food or Goals, and answering here changes that record.
 */
export function DailyChecklist({ repository, plan, change, money, food, water, day, today, onDay, hasDays = false, onOpen, onOpenGoal, onOpenBook, onInspect, onMove, onLog }: Props) {
  const now = useNow()
  const tap = useTaps()
  const before = addDays(day, -1)
  const [shownId, setShownId] = useState<string | null>(null) // the line that shows its other answers
  const [open, setOpen] = useState<Open | null>(null)
  const looked = useStored(useCallback(async () => {
    const from = addDays(day, -DAYS_WATCHED)
    const [checks, transactions] = await Promise.all([repository.listDayChecks(from, day), repository.listTransactions(from, day)])
    return { checks, transactions }
  }, [repository, day]))
  const dated = useDates({ repository, plan, today, change, onOpenGoal, onOpenBook })
  const check = checkWith(repository, change)

  const { kitchen } = food
  if (!looked.data || !kitchen || !money.data || !water.data) {
    return (
      <section className="tile checklist" aria-label="Daily Checklist">
        <h2>Daily Checklist</h2>
        {looked.error || food.error || money.error || water.error ? <Problem message={looked.error || food.error || money.error || water.error} onReload={() => { void looked.reload(); void water.reload(); void food.reload(); void money.reload() }} /> : <p className="hint">Looking at your day…</p>}
      </section>
    )
  }
  const { checks, transactions } = looked.data
  const drunk = water.data
  const listOf = (date: IsoDate) => checklistOf({
    day: date, today, now, activities: plan.activities, tasks: plan.tasks, dues: money.dues, paid: money.paid, transactions,
    plannedMeals: kitchen.plannedMeals, foodLog: kitchen.foodLog, checks, water: date === today || isFollowed(drunk, date) ? levelOn(drunk, date) : null, deadlines: dated.deadlines, courses: dated.courses, readings: dated.readings,
  })
  const items = listOf(day)
  const [pending, later, settled] = [items.filter(isPending), items.filter(isForLater), items.filter((it) => it.isSettled)]
  const isToday = day === today
  const forgotten = isToday ? leftOver(listOf(before).filter((it) => it.kind !== 'due')) : 0 // what is late to pay is in today already
  const reopened = isToday ? reopenedDays(checks, transactions, before)[0] : undefined // yesterday is counted below
  const thatDay = isToday ? 'today' : 'that day'

  const settle = (what: Checked, text: string, shown: Transaction[] = []) => {
    const own = checkDay(day, what, nowExact(), today, checkOf(checks, day, what))
    return looked.change(async () => {
      if (what === 'spending') { // what you confirm is what you saw
        const there = (await repository.listTransactions(day, day)).filter((t) => t.kind === 'expense')
        if (there.length !== shown.length || !there.every((t) => shown.some((s) => s.id === t.id && s.stamp === t.stamp))) throw new Error('The spending of this day has just changed. Look at it again before you confirm it.')
      }
      await repository.save({ dayChecks: [own] })
      offerUndo(text, undoCheck(repository, own))
    }, undefined, (data) => ({ ...data, checks: [...data.checks.filter((c) => c.date !== day || c.what !== what), { ...own, stamp: undefined }] }))
  }
  const unsettle = (own: DayCheck) => looked.change(undoCheck(repository, own), undefined, (data) => ({ ...data, checks: data.checks.filter((c) => c.date !== own.date || c.what !== own.what) }))
  const eat = (meal: PlannedMeal) => {
    const entry = eatPlanned(meal, kitchen.recipesById, kitchen.foodsById, rightNow())
    return food.change(async () => {
      await repository.save({ plannedMeals: [takeOut(meal, kitchen.foodLog, kitchen.recipesById)], foodLog: [entry] })
      offerUndo(`Eaten: ${meal.name}`, undoEaten(repository, entry))
    }, undefined, (data) => ({ ...data, foodLog: [...data.foodLog.filter((e) => e.id !== entry.id), entry] }))
  }

  function lineOf(it: Item): Line {
    switch (it.kind) {
      case 'due': {
        const { due } = it
        const isIncome = due.payment.kind === 'income'
        const pay = (isLater: boolean) => setOpen({ kind: 'pay', due, isLater })
        return {
          title: due.payment.name, about: `${describeDue(due, today)}, ${planned(due.payment)}`, icon: 'money', isLate: due.status === 'overdue' && !isIncome,
          verb: { label: isIncome ? 'Received' : 'Paid', run: () => pay(false) },
          others: [
            { label: 'Not yet', run: () => pay(true) },
            { label: isIncome ? 'It will not come' : 'Skip this one', run: () => money.change(async () => { await repository.save({ scheduledPayments: [skipDue(due.payment, ownDate(due))] }); offerUndo(`Skipped: ${due.payment.name}`, undoDue(repository, due)) }) },
          ],
          onOpen: { label: 'Open Money', run: () => onOpen('Money') },
        }
      }
      case 'activity': {
        const a = it.activity
        const isWeekly = it.group === 'week'
        return {
          title: a.title, time: isWeekly ? null : a.plannedStart, icon: a.category,
          about: [isWeekly && a.plannedStart ? `${formatDate(a.plannedDate, { weekday: 'long' })}, ${a.plannedStart}` : '', a.plannedMinutes === null ? '' : formatMinutes(a.plannedMinutes), a.optional ? 'optional' : '', a.plannedMinutes === null ? a.note.split('\n')[0]! : ''].filter(Boolean).join(', '),
          verb: { label: 'Done', run: () => check(complete(a, nowInstant())) },
          others: [
            ...(a.routineId !== null && !isWeekly ? [{ label: 'Done in part', run: () => onLog(a) }] : []),
            { label: 'Not done', run: () => check(markNotCompleted(a)) },
            { label: isWeekly ? 'Skip this week' : 'Skip', run: () => check(skip(a)) },
            { label: 'Reschedule', run: () => onMove(a) },
          ],
          onOpen: { label: 'Open', run: () => onInspect(a) },
        }
      }
      case 'meal': {
        const [meal] = it.planned
        const log = { label: meal ? 'Something else' : 'Log', run: () => setOpen({ kind: 'eat', entry: null, slot: it.slot }) }
        const isOne = it.planned.length === 1
        return {
          title: capital(it.slot), icon: 'food', about: meal ? `Planned: ${it.planned.map((m) => m.name).join(' and ')}` : 'Nothing written down yet',
          verb: isOne ? { label: 'Ate it', run: () => eat(meal!) } : { ...log, label: 'Log' },
          others: [...(isOne ? [log] : []), { label: 'Not eaten', run: () => settle(it.slot, `Not eaten: ${it.slot}`) }],
          onOpen: { label: 'Open Food', run: () => onOpen('Food') },
        }
      }
      case 'spending': {
        const none = it.expenses.length === 0
        return {
          title: 'Review spending', icon: 'money', about: `${none ? 'No expense written down' : spentText(it.expenses)}${it.check ? '. It changed after you reviewed it' : ''}`,
          verb: { label: none ? 'No expenses' : 'That is all', run: () => settle('spending', none ? `No expenses ${thatDay}` : `Spending reviewed: ${spentText(it.expenses)}`, it.expenses) },
          others: [{ label: 'Add an expense', run: () => setOpen({ kind: 'spend', transaction: null }) }],
          onOpen: { label: 'Open Money', run: () => onOpen('Money') },
        }
      }
      case 'water': return {
        title: 'Water', icon: 'water', about: `${describeWater(it.level)}, ${litres(it.level.targetMl - it.level.ml)} to go`,
        verb: { label: 'Log', run: () => water.edit(day) }, others: [],
      }
      case 'deadline': {
        const { deadline } = it
        const toGoal = { label: 'Open the goal', run: () => onOpenGoal(deadline.goal.id) }
        const isChecked = deadline.milestone.rule !== null // its records have a say, so it is confirmed where they are
        const whose = describeDeadline(deadline)
        return {
          title: deadline.milestone.title, icon: 'flag', about: `Milestone of ${deadline.goal.title}${whose === OWN_TARGET ? '' : `, ${whose.toLowerCase()}`}`,
          verb: isChecked ? { label: 'Check', run: toGoal.run } : { label: 'Done', run: () => dated.reach(deadline) },
          others: [{ label: 'Not done', run: () => dated.miss(deadline) }, { label: 'Another day', run: () => dated.open(deadline.milestone.id) }],
          onOpen: toGoal,
        }
      }
      case 'course': {
        const { goal, view: { milestone } } = it.course
        return { title: milestone.title, icon: 'learning', about: 'Review. An estimate, not a deadline', verb: { label: 'Review', run: () => dated.open(milestone.id) }, others: [], onOpen: { label: 'Open the goal', run: () => onOpenGoal(goal.id) } }
      }
      case 'book': {
        const { book, kind } = it.reading
        return { title: `${kind === 'half' ? 'Halfway through' : 'Finish'} ${book.title}`, icon: 'learning', about: 'An estimate, not a deadline', verb: { label: 'Open', run: () => onOpenBook(book.id) }, others: [] }
      }
      case 'paid': return { title: it.transaction.description, icon: 'money', about: '', verb: { label: 'Open', run: () => onOpen('Money') }, others: [] }
    }
  }

  const row = (it: Item): ReactNode => {
    const line = lineOf(it)
    const isShown = shownId === it.id
    const actions = [...line.others, ...(line.onOpen ? [line.onOpen] : [])]
    const run = (action: Action) => tap(it.id, async () => { setShownId(null); await action.run() })
    return (
      <li key={it.id} aria-label={line.title} className={line.isLate ? 'late' : undefined}>
        <div className="check-line">
          <button className="row-title" aria-expanded={actions.length > 0 ? isShown : undefined} onClick={() => (actions.length > 0 ? setShownId(isShown ? null : it.id) : void line.verb.run())}>
            <Icon name={line.icon} />
            <span><strong>{line.title}</strong>{(line.time || line.about) && <small>{line.time && <time>{line.time}</time>}{line.about}</small>}</span>
          </button>
          <button className="answer" aria-label={`${line.verb.label}: ${line.title}`} onClick={() => run(line.verb)}>{line.verb.label}</button>
        </div>
        {isShown && <div className="actions">{actions.map((a) => <button key={a.label} className="light" onClick={() => run(a)}>{a.label}</button>)}</div>}
      </li>
    )
  }

  function settledRow(it: Item): ReactNode {
    switch (it.kind) {
      case 'activity': return <SettledRow key={it.id} title={it.activity.title} about={describe(it.activity)} isDone={it.activity.status === 'completed'} erases={hasFacts(it.activity)} onOpen={() => onInspect(it.activity)} onUndo={it.activity.origin === 'planned' ? () => check(reopen(it.activity)) : undefined} />
      case 'meal': {
        const [entry] = it.eaten
        if (!entry) return <SettledRow key={it.id} title={capital(it.slot)} about="Not eaten" isDone={false} onOpen={() => onOpen('Food')} onUndo={() => unsettle(it.check!)} />
        // One tap wrote it from the plan, so one tap can take it back. What you typed is corrected in its form.
        const isFromPlan = it.eaten.length === 1 && entry.mealId !== null && entry.photoId === null && entry.note === ''
        return <SettledRow key={it.id} title={capital(it.slot)} about={it.eaten.map((e) => e.name).join(', ')} isDone onOpen={() => (it.eaten.length === 1 ? setOpen({ kind: 'eat', entry, slot: it.slot }) : onOpen('Food'))} onUndo={isFromPlan ? () => food.change(undoEaten(repository, entry), undefined, (data) => ({ ...data, foodLog: data.foodLog.filter((e) => e.id !== entry.id) })) : undefined} />
      }
      case 'spending': return <SettledRow key={it.id} title="Spending reviewed" about={it.expenses.length === 0 ? 'No expenses' : spentText(it.expenses)} isDone onOpen={() => onOpen('Money')} onUndo={() => unsettle(it.check!)} />
      case 'water': return <SettledRow key={it.id} title="Water" about={describeWater(it.level)} isDone onOpen={() => water.edit(day)} />
      // Money that moved is corrected in its own form, where you see what it settles.
      case 'paid': return <SettledRow key={it.id} title={it.transaction.description || capital(it.transaction.category)} about={`${it.transaction.kind === 'income' ? 'Received' : 'Paid'}, ${formatMoney(it.transaction.amount, it.transaction.currency)}`} isDone onOpen={() => setOpen({ kind: 'spend', transaction: it.transaction })} />
      case 'deadline': { const flag = dated.flags.find((f) => f.id === it.id)!; return <SettledRow key={it.id} title={flag.title} about={flag.about} isDone={flag.state === 'reached'} onOpen={flag.onOpen} onUndo={flag.onUndo} /> }
      case 'course': case 'book': { const flag = dated.flags.find((f) => f.id === it.id)!; return <SettledRow key={it.id} title={flag.title} about={flag.about} isDone onOpen={flag.onOpen} /> }
      case 'due': return null
    }
  }

  const groups = (Object.keys(GROUPS) as Group[]).map((group) => ({ group, open: items.filter((it) => it.group === group && isOpenNow(it)) })).filter(({ group, open }) => open.length > 0 || (group === 'food' && isToday))
  const soon = later.map((it) => { const line = lineOf(it); return line.time ? `${line.time} ${line.title}` : line.title.toLowerCase() })
  const name = isToday ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : formatDate(day, { weekday: 'short', day: 'numeric', month: 'short' })
  const payment = open?.kind === 'spend' ? money.payments.find((p) => p.id === open.transaction?.scheduledId) : undefined

  return (
    <>
    <section className="tile checklist" aria-label="Daily Checklist">
      <h2>Daily Checklist
        {hasDays && (
          <span className="list-day">
            <button className="round" aria-label="Checklist of the day before" onClick={() => onDay(before)}><Icon name="back" /></button>
            <span>{name}</span>
            <button className="round" aria-label="Checklist of the day after" disabled={day >= today} onClick={() => onDay(addDays(day, 1))}><Icon name="forward" /></button>
          </span>
        )}
      </h2>
      <p className="to-check" aria-live="polite">{pending.length > 0 ? <><strong>{pending.length}</strong> to check</> : later.length > 0 ? 'Everything so far is checked.' : `Everything ${thatDay} is checked.`}</p>
      <Problem message={looked.error} onReload={() => void looked.reload()} />
      <div className="check-groups">
        {groups.map(({ group, open: ofGroup }) => (
          <section key={group} aria-label={GROUPS[group]}>
            <h3>{GROUPS[group]}{group === 'food' && <button className="link" onClick={() => setOpen({ kind: 'eat', entry: null, slot: 'snack' })}>Add a snack</button>}</h3>
            {ofGroup.length > 0 && (group === 'week' ? <Few items={ofGroup} row={row} /> : <ul>{ofGroup.map(row)}</ul>)}
          </section>
        ))}
      </div>
      <div className="check-folds">
        {later.length > 0 && <details className="fold"><summary><span>Later today ({later.length})</span><small>{soon.slice(0, 3).join(', ')}{soon.length > 3 && ` and ${soon.length - 3} more`}</small></summary><ul>{later.map(row)}</ul></details>}
        <ShowCompleted count={settled.length}>{settled.map(settledRow)}</ShowCompleted>
        {reopened && <button className="link" onClick={() => onDay(reopened)}>Spending of {formatDate(reopened, { weekday: 'long', day: 'numeric', month: 'long' })} changed after you reviewed it</button>}
        {forgotten > 0 && <button className="link" onClick={() => onDay(before)}>Yesterday has {forgotten} left</button>}
      </div>
    </section>

      {open?.kind === 'pay' && <PayDialog {...{ repository, today }} due={open.due} isLater={open.isLater} change={money.change} onClose={() => setOpen(null)} />}
      {open?.kind === 'eat' && <LogDialog {...{ kitchen, day, today }} entry={open.entry} slot={open.slot} latest={food.latest} onClose={() => setOpen(null)} onSave={food.save} onDelete={(entry) => food.save({ remove: { foodLog: [entry], photos: photoOf(entry.photoId) } })} />}
      {open?.kind === 'spend' && (
        <TransactionDialog
          {...{ repository, day, today }} transaction={open.transaction} pays={payment?.name} onClose={() => setOpen(null)}
          onSave={(t) => money.change(() => saveTransaction(repository, open.transaction, t))}
          onDelete={(t) => money.change(() => saveTransaction(repository, t, null))}
        />
      )}
      {dated.sheets}
    </>
  )
}
