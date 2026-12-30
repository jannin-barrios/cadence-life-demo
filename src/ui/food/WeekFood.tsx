import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import type { Repository } from '../../data/Repository'
import { addDays, formatDate, weekOf, type IsoDate } from '../../domain/dates'
import { minutesOf, SLOTS, type Slot } from '../../domain/food/food'
import { nutritionOfMeal, planMeal, usedAt, type PlannedMeal } from '../../domain/food/meals'
import { costOfWeek } from '../../domain/food/shopping'
import { acceptAll, isAway, mealKey, suggestWeek, weekToPlan, type Proposal, type Rejected } from '../../domain/food/suggest'
import { formatMoney } from '../../domain/money'
import { Icon } from '../Icon'
import { MonthNav } from '../MonthNav'
import { Problem } from '../Problem'
import { usePlan } from '../usePlan'
import { WeekStrip } from '../WeekStrip'
import { Cover } from './Cover'
import { pictureOfMeal } from './drawings'
import { costText, MealDialog } from './MealDialog'
import { PickMealDialog } from './PickMealDialog'
import { kcalText, pictureOfPlan, type FoodStoreView, type Kitchen } from './useFood'

type Props = {
  repository: Repository
  food: FoodStoreView
  kitchen: Kitchen
  day: IsoDate
  today: IsoDate
  onDay: (day: IsoDate) => void
  rejected: Rejected
  onReject: Dispatch<SetStateAction<Rejected>>
}

const toMeal = (proposal: Proposal): PlannedMeal => planMeal({ ...proposal, parts: proposal.parts.map((r) => ({ recipeId: r.id, portions: 1 })) })

/** The week's meals: the ones you approved, and a suggestion for each one that is still open. */
export function WeekFood({ repository, food, kitchen, day, today, onDay, rejected, onReject }: Props) {
  const [dialog, setDialog] = useState<{ kind: 'edit' | 'pick'; date: IsoDate; slot: Slot; meal?: PlannedMeal; proposal?: Proposal } | null>(null)
  const [busy, setBusy] = useState(false)
  const week = useMemo(() => weekOf(day), [day])
  const { data: plan, error, reload } = usePlan(repository, week[0]!, week[6]!)
  const proposals = useMemo(
    () => (plan ? suggestWeek(week, { food: kitchen, ideas: kitchen.ideas, activities: plan.activities, modes: plan.modes, rejected }, today) : []),
    [kitchen, plan, week, today, rejected],
  )
  const meals = kitchen.plannedMeals.filter((meal) => week.includes(meal.date))
  const isNext = week[0] === weekToPlan(today)[0] && week[0]! > today
  const cost = costOfWeek(kitchen.foods, kitchen.larder, today, week)
  const { weeklyBudget } = kitchen.settings

  const accept = useCallback(async (chosen: Proposal[]) => {
    setBusy(true)
    await food.save(acceptAll(chosen.map((proposal) => ({ proposal, meal: toMeal(proposal) })), kitchen, kitchen.ideas))
    setBusy(false)
  }, [food, kitchen])
  const another = ({ date, slot, key }: Proposal) => onReject((before) => ({ ...before, [mealKey(date, slot)]: [...(before[mealKey(date, slot)] ?? []), key] }))

  return (
    <main className="wide food-week">
      <Problem message={error} onReload={() => void reload()} />
      <section aria-label="The week">
        <div className="heading week-heading">
          <h2>{isNext ? 'Next week' : week.includes(today) ? 'This week' : 'Week'} from {formatDate(week[0]!, { day: 'numeric', month: week[0]!.slice(5, 7) === week[6]!.slice(5, 7) ? undefined : 'long' })} to {formatDate(week[6]!, { day: 'numeric', month: 'long' })}</h2>
          <p>{meals.length === 0 ? 'Nothing decided yet.' : `${meals.length} ${meals.length === 1 ? 'meal' : 'meals'} decided.`} {meals.length > 0 && week[6]! >= today && costText(cost)}{weeklyBudget !== null && ` Your budget is ${formatMoney(weeklyBudget, 'EUR')}.`}</p>
          <MonthNav onPrevious={() => onDay(addDays(week[0]!, -7))} onNext={() => onDay(addDays(week[0]!, 7))} />
        </div>
        {proposals.length > 0 && <button className="accept-all" disabled={busy} onClick={() => void accept(proposals)}>Accept all {proposals.length} suggestions</button>}
      </section>
      <WeekStrip day={day} today={today} onSelect={onDay} noteOf={(date) => {
        const open = proposals.filter((p) => p.date === date).length
        return open === 0 ? null : `${open} to decide`
      }} />
      <ol className="week-meals">
        {week.map((date) => {
          const moves = (plan?.activities ?? []).filter((a) => a.plannedDate === date && a.category === 'movement' && a.status !== 'rescheduled' && a.status !== 'skipped')
          return (
            <li key={date} data-shown={date === day} aria-label={formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}>
              <h3 aria-current={date === today ? 'date' : undefined}><span>{formatDate(date, { weekday: 'long' })}</span> {formatDate(date, { day: 'numeric' })}</h3>
              <p className="day-shape">
                {moves.map((a) => <span key={a.id} className="tag movement"><Icon name="movement" />{a.title}</span>)}
                {plan && isAway(date, plan.modes[date]) && <span className="tag work"><Icon name="work" />Packed lunch</span>}
              </p>
              {SLOTS.map((slot) => {
                const approved = meals.filter((meal) => meal.date === date && meal.slot === slot)
                const proposal = proposals.find((p) => p.date === date && p.slot === slot)
                const hasRefused = (rejected[mealKey(date, slot)] ?? []).length > 0
                if (approved.length > 0) return <div key={slot} className="slot">{approved.map((meal) => {
                  const isDone = usedAt(meal, kitchen.foodLog) !== null
                  return (
                    <button key={meal.id} className="meal approved" aria-label={`${slot}: ${meal.name}`} onClick={() => setDialog({ kind: 'edit', date, slot, meal })}>
                      <Cover repository={repository} picture={pictureOfPlan(meal, kitchen)} />
                      <span className="meal-text"><small className="capital">{slot}</small><strong>{meal.name}</strong><small>{isDone ? (meal.cookedAt ? 'Cooked' : 'Eaten') : kcalText(nutritionOfMeal(meal, kitchen.recipesById, kitchen.foodsById).kcal)}</small></span>
                      <Icon name="check" />
                    </button>
                  )
                })}</div>
                if (!proposal) return (
                  <div key={slot} className="meal none">
                    <small className="capital">{slot}</small>
                    {plan && date >= today && <p className="hint">{hasRefused ? 'No more ideas for this one.' : 'Nothing fits your preferences.'}</p>}
                    <div className="meal-actions">
                      {hasRefused && <button className="link" onClick={() => onReject((before) => ({ ...before, [mealKey(date, slot)]: [] }))}>Start again</button>}
                      <button className="link" aria-label={`Choose ${slot} for ${formatDate(date, { weekday: 'long' })}`} onClick={() => setDialog({ kind: 'pick', date, slot })}>Choose</button>
                    </div>
                  </div>
                )
                const minutes = proposal.parts.map(minutesOf).filter((m) => m !== null)
                return (
                  <article key={slot} className="meal suggested" aria-label={`Suggested ${slot}: ${proposal.name}`}>
                    <button className="meal-open" aria-label={`Edit portions or ingredients of ${proposal.name}`} onClick={() => setDialog({ kind: 'edit', date, slot, proposal })}>
                      <Cover repository={repository} picture={pictureOfMeal(proposal.name, proposal.parts, kitchen.foodsById)} />
                      <span className="meal-text">
                        <small className="capital">{slot}</small>
                        <strong>{proposal.name}</strong>
                        <small>{[minutes.length > 0 && `${Math.max(...minutes)} min`, kcalText(nutritionOfMeal(toMealParts(proposal), kitchen.recipesById, kitchen.foodsById).kcal)].filter(Boolean).join(', ')}</small>
                        {proposal.reasons.length > 0 && <em>{proposal.reasons.join('. ')}.</em>}
                      </span>
                    </button>
                    <div className="meal-actions">
                      <button className="accept" disabled={busy} aria-label={`Accept ${proposal.name}`} onClick={() => void accept([proposal])}>Accept</button>
                      <button className="light" aria-label={`Suggest another ${slot} for ${formatDate(date, { weekday: 'long' })}`} onClick={() => another(proposal)}>Another</button>
                      <button className="light" aria-label={`Choose ${slot} for ${formatDate(date, { weekday: 'long' })}`} onClick={() => setDialog({ kind: 'pick', date, slot })}>Choose</button>
                    </div>
                  </article>
                )
              })}
            </li>
          )
        })}
      </ol>

      {dialog?.kind === 'edit' && (
        <MealDialog
          kitchen={kitchen} {...dialog}
          onClose={() => setDialog((open) => (open?.kind === 'edit' ? null : open))}
          onSave={food.save}
          onRemove={dialog.meal ? () => food.removeMeal(dialog.meal!) : undefined}
          onChooseAnother={() => setDialog({ ...dialog, kind: 'pick' })}
        />
      )}
      {dialog?.kind === 'pick' && <PickMealDialog kitchen={kitchen} date={dialog.date} slot={dialog.slot} replaces={dialog.meal} onClose={() => setDialog(null)} onSave={dialog.meal ? food.replaceMeal : food.save} />}
    </main>
  )
}

const toMealParts = (proposal: Proposal) => ({ parts: proposal.parts.map((r) => ({ recipeId: r.id, portions: 1 })), changes: [] })
