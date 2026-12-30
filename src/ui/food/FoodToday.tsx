import type { Repository } from '../../data/Repository'
import { weekOf, type IsoDate } from '../../domain/dates'
import { SLOTS, type FoodSettings } from '../../domain/food/food'
import { eatenTotals, nutritionOfMeal, weekReference, type FoodEntry } from '../../domain/food/meals'
import { formatMoney } from '../../domain/money'
import { Icon } from '../Icon'
import { Problem } from '../Problem'
import './food.css'
import { Cover } from './Cover'
import { kcalText, pictureOfEntry, pictureOfPlan, useCard, whole, type FoodStoreView } from './useFood'

type Props = { food: FoodStoreView; today: IsoDate; onOpen: () => void }

/** Calories written down today and this week, beside the reference you chose. A difference is only a number. */
export function FoodToday({ food: { kitchen, error, reload }, today, onOpen }: Props) {
  const week = weekOf(today)
  const reference = kitchen?.settings.kcalTarget ?? null
  return (
    <section className="tile food" aria-label="Food today">
      <h2>Food<button className="link" onClick={onOpen}>Open Food</button></h2>
      <Problem message={error} onReload={() => void reload()} />
      {kitchen && (
        <>
          <Logged name="Today" entries={kitchen.foodLog.filter((entry) => entry.date === today)} reference={reference} />
          <Logged name="This week" entries={kitchen.foodLog.filter((entry) => week.includes(entry.date))} reference={weekReference(reference)} />
          {reference === null && <p className="hint">You can set a daily reference in Food.</p>}
        </>
      )}
    </section>
  )
}

function Logged({ name, entries, reference }: { name: string; entries: FoodEntry[]; reference: number | null }) {
  const { kcal, withoutKcal } = eatenTotals(entries)
  const difference = reference === null ? null : kcal - reference
  return (
    <div className="logged">
      <h3>{name}</h3>
      <p className="figure">{whole(kcal)}<span>{reference === null ? 'kcal' : `of ${whole(reference)} kcal`}</span></p>
      {reference !== null && <div className="energy-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (kcal / reference) * 100)}%` }} /></div>}
      <p className="hint">{[
        difference !== null && (difference === 0 ? 'The same as your reference.' : `${whole(Math.abs(difference))} kcal ${difference < 0 ? 'below' : 'above'} your reference.`),
        entries.length === 0 && 'Nothing written down yet.',
        withoutKcal > 0 && `${withoutKcal} ${withoutKcal === 1 ? 'record has' : 'records have'} no calories, so they are not in it.`,
      ].filter(Boolean).join(' ')}</p>
    </div>
  )
}

/** The four moments of today: what you ate or, until then, what you planned. */
export function MealsToday({ repository, food: { kitchen }, today, onOpen }: Props & { repository: Repository }) {
  if (!kitchen) return null
  const entries = kitchen.foodLog.filter((entry) => entry.date === today)
  return (
    <section className="tile" aria-label="Today’s meals">
      <h2>Today’s meals<button className="link" onClick={onOpen}>Open Food</button></h2>
      <ul className="meals-today">
        {SLOTS.map((slot) => {
          const eaten = entries.filter((entry) => entry.slot === slot)
          const waiting = kitchen.plannedMeals.filter((meal) => meal.date === today && meal.slot === slot && !kitchen.foodLog.some((entry) => entry.mealId === meal.id))
          return (
            <li key={slot}>
              <h3 className="capital">{slot}</h3>
              {eaten.length + waiting.length === 0 && <p className="hint">Nothing planned</p>}
              {eaten.map((entry) => (
                <div key={entry.id} className="meal-line eaten"><Cover repository={repository} picture={pictureOfEntry(entry, kitchen)} /><p><strong>{entry.name}</strong><small><Icon name="check" />Eaten, {kcalText(entry.kcal).toLowerCase()}</small></p></div>
              ))}
              {waiting.map((meal) => (
                <div key={meal.id} className="meal-line"><Cover repository={repository} picture={pictureOfPlan(meal, kitchen)} /><p><strong>{meal.name}</strong><small>Planned, {kcalText(nutritionOfMeal(meal, kitchen.recipesById, kitchen.foodsById).kcal).toLowerCase()}</small></p></div>
              ))}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** The meal card can only buy food, so its balance is never added to the rest of the money. */
export function CardLine({ repository, settings, today }: { repository: Repository; settings: FoodSettings; today: IsoDate }) {
  const card = useCard(repository, settings, today)
  if (settings.cardLimit === null || !card.isLoaded) return null
  return <p className="kept-apart"><span>Meal card, kept apart</span><strong>{card.balance === null ? 'Not checked yet' : formatMoney(card.balance, 'EUR')}</strong></p>
}
