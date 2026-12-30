import { useState } from 'react'
import { sortForTimeline, upNext, type Activity } from '../domain/activity'
import { addDays, formatDate, weekOf, type IsoDate } from '../domain/dates'
import type { Due } from '../domain/scheduled'
import { AreaTag } from './Area'
import { ActivityCard, type SaveActivities } from './ActivityCard'
import { ActivitySheet } from './ActivitySheet'
import { hasWorkout } from './movement/words'
import { ActivityDialog, type DialogRequest } from './ActivityDialog'
import type { HomeProps } from './HomeView'
import { kindOfDay } from '../domain/days'
import { DailyChecklist } from './DailyChecklist'
import { DayNotice } from './DayNotice'
import { ModeDialog } from './ModeDialog'
import { MoneyThisMonth } from './MoneyThisMonth'
import { CardLine, FoodToday, MealsToday } from './food/FoodToday'
import { useFood } from './food/useFood'
import { DAYS_AHEAD, goalsOfTheWeek, Movement, WeekAhead } from './HomeTiles'
import { PayDialog } from './PayDialog'
import { Problem } from './Problem'
import { QuickAdd } from './QuickAdd'
import { describeDue, planned } from './ScheduledPayments'
import { useMoney } from './useMoney'
import { TimesToDecide } from './TimesToDecide'
import { everything, usePlan, withActivities } from './usePlan'
import { useNow } from './useToday'
import { TodaysWater, useWater, WaterDialog } from './Water'
import { describeUnplaced } from './words'
import { WeekStrip } from './WeekStrip'

/** Home on a phone: the day in order, to do and record it, and below it the same cards as on a computer. */
export function PhoneHome({ repository, top, today, onOpen, onOpenDay, onOpenGoal, onOpenBook }: HomeProps) {
  const [chosenDay, setChosenDay] = useState<IsoDate | null>(null) // null follows today, also past midnight
  const day = chosenDay ?? today
  const [dialog, setDialog] = useState<DialogRequest | 'mode' | null>(null)
  const [paying, setPaying] = useState<Due | null>(null)
  const [openedId, setOpenedId] = useState<string | null>(null) // its id, so the sheet follows the saved version
  const now = useNow()
  const week = weekOf(day)
  // The day you look at, and always this week, yesterday and the days ahead.
  const [monday, lastDay] = [weekOf(addDays(today, -1))[0]!, addDays(today, DAYS_AHEAD - 1)]
  const { data: plan, error, reload, change } = usePlan(repository, week[0]! < monday ? week[0]! : monday, week[6]! > lastDay ? week[6]! : lastDay)
  const money = useMoney(repository, today)
  const food = useFood(repository)
  const water = useWater(repository, today)

  const save: SaveActivities = (changed, shown) => change(() => repository.save({ activities: changed }), shown, shown ? undefined : withActivities(changed))
  // A moved activity is on its new day. This list is only for what belongs to this one.
  const activities = sortForTimeline((plan?.activities ?? []).filter((a) => a.plannedDate === day && a.status !== 'rescheduled'))
  const opened = plan ? everything(plan).find((a) => a.id === openedId) : undefined
  const next = day === today ? upNext(activities, now) : null
  const mode = plan ? kindOfDay(plan.days, day) : undefined
  const dues = money.dues.filter((due) => due.date === day)
  const isEmpty = activities.length + dues.length === 0
  const isAhead = day > today // a day that has not come shows its plan. The others show what they still ask for

  const card = (activity: Activity, highlight?: string) => (
    <ActivityCard
      key={activity.id}
      activity={activity}
      highlight={highlight}
      conflict={plan?.conflicts.get(activity.id)}
      noTime={describeUnplaced(plan?.unplaced.get(activity.id))}
      onSave={save}
      onEdit={() => setDialog({ kind: 'edit', activity })}
      onMove={() => setDialog({ kind: 'move', activity })}
      onLog={() => setDialog({ kind: 'log', activity })}
      onWorkout={plan && hasWorkout(activity, plan.routines) ? () => setOpenedId(activity.id) : undefined}
    />
  )

  return (
    <div className="app home">
      <header>
        {top}
        <div className="heading">
          <h1>{day === today ? 'Today' : formatDate(day, { weekday: 'long' })}</h1>
          <p className="date">{formatDate(day, { weekday: day === today ? 'long' : undefined, day: 'numeric', month: 'long' })}</p>
          {plan && <button className="mode" onClick={() => setDialog('mode')}>{mode ? `${mode} day` : 'Set mode'}</button>}
        </div>
        <WeekStrip day={day} today={today} activities={plan?.activities ?? []} onSelect={(date) => setChosenDay(date === today ? null : date)} />
      </header>

      <main>
        <Problem message={error} onReload={() => void reload()} />
        {plan === null && !error && <p className="hint loading">Loading your day…</p>}
        {plan && (
          <section key={day} aria-label="Plan of the day">
            <DayNotice {...{ today }} day={day} days={plan.days} activities={plan.activities} onChangeDay={() => setDialog('mode')} onAddClass={() => setDialog({ kind: 'add', day: day, canLog: day <= today, isClass: true })} />
            <TimesToDecide {...{ plan, today }} onSave={save} onChoose={(activity) => setDialog({ kind: 'move', activity, sameDay: true })} />
            {isEmpty && <div className="panel empty"><h2>Nothing planned{day === today ? ' today' : ''}</h2><p>Use the plus to add something.</p></div>}
            {!isEmpty && isAhead && (
              <ol className="cards">
                {dues.map((due) => (
                  <li key={`${due.payment.id} ${due.date}`} className="card untimed open" aria-label={due.payment.name}>
                    <div className="what">
                      <strong className="title">{due.payment.name}</strong>
                      <p className="meta"><strong className={due.status === 'overdue' && due.payment.kind === 'expense' ? 'cue late' : 'cue'}>{describeDue(due, today)}</strong><AreaTag area="money">{due.payment.kind === 'income' ? 'Income' : 'Payment'}</AreaTag><strong>{planned(due.payment)}</strong></p>
                    </div>
                    <button className="check" aria-label={`Mark ${due.payment.name} as ${due.payment.kind === 'income' ? 'received' : 'paid'}`} onClick={() => setPaying(due)}><i /></button>
                  </li>
                ))}
                {activities.map((activity) => card(activity))}
              </ol>
            )}
            {next && <ol className="cards">{card(next, next.plannedStart! <= now ? 'Now' : 'Up next')}</ol>}
            {!isEmpty && !isAhead && <button className="link" onClick={() => onOpenDay(day)}>See all of {day === today ? 'today' : 'that day'}</button>}
          </section>
        )}
        {plan && day === today && <TodaysWater {...{ water, today }} />}
        {plan && !isAhead && (
          <DailyChecklist
            {...{ repository, plan, change, money, food, water, day, today, onOpen, onOpenGoal, onOpenBook }} onDay={(date) => setChosenDay(date === today ? null : date)}
            onInspect={(a) => setOpenedId(a.id)} onMove={(activity) => setDialog({ kind: 'move', activity })} onLog={(activity) => setDialog({ kind: 'log', activity })}
          />
        )}
        {plan && <WeekAhead activities={plan.activities} dues={money.dues} today={today} onOpenDay={onOpenDay} onOpen={() => onOpen('Calendar')} />}
        <MoneyThisMonth money={money} today={today} onOpen={() => onOpen('Money')}>{food.kitchen && <CardLine key={money.transactions.length} {...{ repository, today }} settings={food.kitchen.settings} />}</MoneyThisMonth>
        <FoodToday food={food} today={today} onOpen={() => onOpen('Food')} />
        <MealsToday {...{ repository, food, today }} onOpen={() => onOpen('Food')} />
        {plan && <Movement routines={plan.routines} activities={plan.activities} goals={goalsOfTheWeek(plan, today)} today={today} onOpen={() => onOpen('Calendar')} />}
      </main>

      <WaterDialog {...{ water, today }} />
      <QuickAdd onOpenFood={() => onOpen('Food')} onMealSaved={() => void food.reload()} {...{ repository, day, today, money }} goals={plan?.goals ?? []} onSave={save} />
      {paying && (
        <PayDialog
          {...{ repository, today }}
          due={paying}
          onClose={() => setPaying(null)}
          change={money.change}
        />
      )}
      {opened && plan && !dialog && (
        <ActivitySheet plan={plan}
          activity={opened}
          {...{ repository, today, onOpenGoal }}
          sameDay={plan.activities.filter((a) => a.plannedDate === opened.plannedDate)}
          conflict={plan.conflicts.get(opened.id)}
          noTime={describeUnplaced(plan.unplaced.get(opened.id))}
          onSave={save}
          onEdit={() => setDialog({ kind: 'edit', activity: opened })}
          onMove={() => setDialog({ kind: 'move', activity: opened })}
          onLog={() => setDialog({ kind: 'log', activity: opened })}
          onClose={() => setOpenedId(null)}
        />
      )}
      {dialog === 'mode' && plan && <ModeDialog {...{ repository, today, change }} day={day} days={plan.days} onClose={() => setDialog(null)} />}
      {dialog !== null && dialog !== 'mode' && (
        <ActivityDialog request={dialog} tools={{ repository, today, change }} goals={plan?.goals ?? []} onClose={() => setDialog(null)} onSave={save} onDelete={(activity) => change(() => repository.save({ remove: { activities: [activity] } }))} />
      )}
    </div>
  )
}
