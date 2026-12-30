import { useEffect, useState } from 'react'
import { isSuggested, logMinutes, sortForTimeline, summariseDay, upNext, type Activity, type Status } from '../domain/activity'
import { formatDate, formatMinutes, weekOf, type IsoDate } from '../domain/dates'
import { overlaps } from '../domain/period'
import { ActivityCard, type SaveActivities } from './ActivityCard'
import { cueOf, describe, describeUnplaced } from './words'
import { ActivitySheet } from './ActivitySheet'
import { hasWorkout } from './movement/words'
import { ActivityDialog, type DialogRequest } from './ActivityDialog'
import { kindOfDay } from '../domain/days'
import { DayNotice } from './DayNotice'
import { CardLine, FoodToday, MealsToday } from './food/FoodToday'
import { useFood } from './food/useFood'
import './calendar.css'
import { DailyChecklist } from './DailyChecklist'
import type { HomeProps } from './HomeView'
import { goalsOfTheWeek, Movement, WeekAhead } from './HomeTiles'
import { ModeDialog } from './ModeDialog'
import { MoneyThisMonth } from './MoneyThisMonth'
import { Problem } from './Problem'
import { ProgressRing } from './ProgressRing'
import { QuickAdd } from './QuickAdd'
import { Rhythm } from './Rhythm'
import { useMoney } from './useMoney'
import { TimesToDecide } from './TimesToDecide'
import { everything, usePlan, withActivities, yearAround } from './usePlan'
import { useNow } from './useToday'
import { TodaysWater, useWater, WaterDialog } from './Water'

/** Home on a computer: the day, the week ahead, the month's money, today's food and the week's movement. Every card opens its own screen. */
export function DesktopHome({ repository, top, today, onOpenDay, onOpen, onOpenGoal, onOpenBook }: HomeProps) {
  const [dialog, setDialog] = useState<DialogRequest | 'mode' | null>(null)
  /** What you tapped in the day. It lets go as soon as its status changes, so the next activity can take its place. */
  const [chosen, setChosen] = useState<{ id: string; status: Status } | null>(null)
  const [untimedId, setUntimedId] = useState<string | null>(null) // just completed, and we may ask how long it took
  const [openedId, setOpenedId] = useState<string | null>(null) // its id, so the sheet follows the saved version
  const [listed, setListed] = useState<IsoDate | null>(null) // the day of the checklist. null follows today, also past midnight
  const now = useNow()
  const week = weekOf(today)
  const listedDay = listed ?? today
  const { data: plan, error, reload, change } = usePlan(repository, ...yearAround(today))
  const money = useMoney(repository, today)
  const food = useFood(repository)
  const water = useWater(repository, today)

  const activities = plan?.activities ?? []
  const opened = plan ? everything(plan).find((a) => a.id === openedId) : undefined
  const ofToday = activities.filter((a) => a.plannedDate === today)
  const goals = (plan?.goals ?? []).filter((goal) => overlaps(goal, week[0]!, week[6]!))
  const next = upNext(ofToday, now)
  const shown = ofToday.find((a) => a.id === chosen?.id && a.status === chosen.status)
    ?? next
    ?? sortForTimeline(ofToday).find(isSuggested)
    ?? sortForTimeline(ofToday).find((a) => a.status === 'open' && a.plannedStart === null)
    ?? null
  const mode = plan ? kindOfDay(plan.days, today) : undefined
  // As it is stored now, because saving the copy from before would look like a change made somewhere else.
  const untimed = activities.find((a) => a.id === untimedId && a.status === 'completed' && a.actualMinutes === null)

  const save: SaveActivities = (changed, shownFirst) => change(() => repository.save({ activities: changed }), shownFirst, shownFirst ? undefined : withActivities(changed))
  const saveFromCard: SaveActivities = async (changed, shownFirst) => {
    const problem = await save(changed, shownFirst)
    const first = changed[0]!
    if (problem === null) setUntimedId(first.status === 'completed' && first.actualMinutes === null ? first.id : null)
    return problem
  }

  function highlightOf(activity: Activity): string {
    if (activity.status !== 'open') return describe(activity)
    return cueOf(activity, activity === next, plan?.routines ?? [], now) ?? (activity.plannedStart === null ? 'Any time today' : isSuggested(activity) ? 'Suggested time' : 'Planned')
  }

  return (
    <div className="app home">
      <header>
        {top}
        <div className="heading">
          <h1>{formatDate(today, { weekday: 'long' })}</h1>
          <p className="date">{formatDate(today, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          {plan && <button className="mode" onClick={() => setDialog('mode')}>{mode ? `${mode} day` : 'Set mode'}</button>}
        </div>
      </header>

      <main>
        <Problem message={error} onReload={() => void reload()} />
        {plan === null && !error && <p className="hint loading">Loading your day…</p>}
        {plan && (
          <>
            <section className="tile day-tile">
              <TodayInNumbers activities={ofToday} />
              <Rhythm activities={ofToday} now={now} chosen={shown} onChoose={({ id, status }) => setChosen({ id, status })} />
            </section>
            <section className="tile now-tile" aria-label="Today">
              {shown ? (
                <ol>
                  <ActivityCard
                    key={shown.id}
                    activity={shown}
                    conflict={plan.conflicts.get(shown.id)}
                    noTime={describeUnplaced(plan.unplaced.get(shown.id))}
                    highlight={highlightOf(shown)}
                    onSave={saveFromCard}
                    onEdit={() => setDialog({ kind: 'edit', activity: shown })}
                    onMove={() => setDialog({ kind: 'move', activity: shown })}
                    onLog={() => setDialog({ kind: 'log', activity: shown })}
                    onWorkout={plan && hasWorkout(shown, plan.routines) ? () => setOpenedId(shown.id) : undefined}
                  />
                </ol>
              ) : (
                <div className="featured"><h2>{ofToday.length === 0 ? 'Nothing planned today' : 'Nothing else planned today'}</h2></div>
              )}
              <TimesToDecide {...{ plan, today }} onSave={save} onChoose={(activity) => setDialog({ kind: 'move', activity, sameDay: true })} />
              <DayNotice {...{ today }} day={today} days={plan.days} activities={plan.activities} onChangeDay={() => setDialog('mode')} onAddClass={() => setDialog({ kind: 'add', day: today, canLog: today <= today, isClass: true })} />
              <button className="link" onClick={() => onOpenDay(today)}>See all of today</button>
            </section>
            <TodaysWater {...{ water, today }} />
            <DailyChecklist
              {...{ repository, plan, change, money, food, water, today, onOpen, onOpenGoal, onOpenBook }} day={listedDay} hasDays onDay={(date) => setListed(date === today ? null : date)}
              onInspect={(a) => setOpenedId(a.id)} onMove={(activity) => setDialog({ kind: 'move', activity })} onLog={(activity) => setDialog({ kind: 'log', activity })}
            />
            <WeekAhead activities={activities} dues={money.dues} today={today} onOpenDay={onOpenDay} onOpen={() => onOpen('Calendar')} />
          </>
        )}
        <MoneyThisMonth money={money} today={today} onOpen={() => onOpen('Money')}>{food.kitchen && <CardLine key={money.transactions.length} {...{ repository, today }} settings={food.kitchen.settings} />}</MoneyThisMonth>
        <div className="food-column">
          <FoodToday food={food} today={today} onOpen={() => onOpen('Food')} />
          <MealsToday {...{ repository, food, today }} onOpen={() => onOpen('Food')} />
        </div>
        {plan && <Movement routines={plan.routines} activities={activities} goals={goalsOfTheWeek(plan, today)} today={today} onOpen={() => onOpen('Calendar')} />}
      </main>

      <WaterDialog {...{ water, today }} />
      <QuickAdd {...{ repository, today, money }} day={today} goals={goals} onSave={save} onOpenFood={() => onOpen('Food')} onMealSaved={() => void food.reload()} />

      {untimed && (
        <AskDuration
          key={untimed.id}
          activity={untimed}
          onClose={() => setUntimedId(null)}
          onLog={(minutes) => void saveFromCard([logMinutes(untimed, minutes)])}
          onOther={() => setDialog({ kind: 'log', activity: untimed })}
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
      {dialog === 'mode' && plan && <ModeDialog {...{ repository, today, change }} day={today} days={plan.days} onClose={() => setDialog(null)} />}
      {dialog !== null && dialog !== 'mode' && (
        <ActivityDialog
          request={dialog}
          tools={{ repository, today, change }}
          goals={goals}
          onClose={() => setDialog(null)}
          onSave={save}
          onDelete={(activity) => change(() => repository.save({ remove: { activities: [activity] } }))}
        />
      )}
    </div>
  )
}

function TodayInNumbers({ activities }: { activities: Activity[] }) {
  const s = summariseDay(activities)
  const left = activities.filter((a) => a.status === 'open').length
  return (
    <div className="in-numbers">
      <ProgressRing activities={activities} done={s.plannedDone} planned={s.planned} />
      <div>
        <h2>Your day</h2>
        <dl>
          <div><dt>Still open</dt><dd>{left}</dd></div>
          <div><dt>Time planned</dt><dd>{formatMinutes(s.plannedMinutes)}</dd></div>
          <div><dt>Time logged</dt><dd>{formatMinutes(s.loggedMinutes)}</dd></div>
        </dl>
      </div>
    </div>
  )
}

/** Asks once, right after Done. Not answering is fine: the time can also be added later, from the day. */
function AskDuration({ activity, onClose, onLog, onOther }: { activity: Activity; onClose: () => void; onLog: (minutes: number) => void; onOther: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 8000)
    return () => clearTimeout(timer)
    // One countdown for each activity, however often the screen is redrawn.
  }, [activity.id])
  const minutes = activity.plannedMinutes
  return (
    <div className="ask" role="status">
      <span>Done. How long did it take?</span>
      {minutes === null ? <button onClick={() => { onClose(); onOther() }}>Log time</button> : <button onClick={() => onLog(minutes)}>Took {formatMinutes(minutes)}</button>}
    </div>
  )
}
