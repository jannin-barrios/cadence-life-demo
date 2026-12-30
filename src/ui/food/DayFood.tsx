import { useCallback, useState } from 'react'
import type { Repository } from '../../data/Repository'
import { undoCheck } from '../../data/takeBack'
import { CHECKED, checkDay, checkOf, type MainMeal } from '../../domain/dayCheck'
import { formatDate, nowInstant, weekOf, type IsoDate } from '../../domain/dates'
import { SLOTS, type Slot } from '../../domain/food/food'
import { eatenTotals, nutritionOfMeal, weekReference, type FoodEntry, type PlannedMeal } from '../../domain/food/meals'
import { Icon } from '../Icon'
import { Problem } from '../Problem'
import { offerUndo } from '../undo'
import { useTaps } from '../useOnce'
import { useStored } from '../usePlan'
import { WeekStrip } from '../WeekStrip'
import { Cover } from './Cover'
import { LogDialog } from './LogDialog'
import { MealDialog } from './MealDialog'
import { QuickFoodDialog } from './QuickFoodDialog'
import { kcalText, nutritionText, photoOf, pictureOfEntry, pictureOfPlan, whole, type FoodStoreView, type Kitchen } from './useFood'

type Props = { repository: Repository; food: FoodStoreView; kitchen: Kitchen; day: IsoDate; today: IsoDate; onDay: (day: IsoDate) => void; onPlan: () => void }

/** A snack never has to be answered. */
const isMain = (slot: Slot): slot is MainMeal => (CHECKED as readonly string[]).includes(slot)

/** One day of food: what was planned, and what you really ate. They are kept apart. */
export function DayFood({ repository, food, kitchen, day, today, onDay, onPlan }: Props) {
  const [logging, setLogging] = useState<FoodEntry | Slot | null>(null)
  const [quick, setQuick] = useState(false)
  const [opened, setOpened] = useState<PlannedMeal | null>(null)
  const entries = kitchen.foodLog.filter((entry) => entry.date === day)
  const planned = kitchen.plannedMeals.filter((meal) => meal.date === day)
  const canLog = day <= today
  const tap = useTaps()
  const week = weekOf(day)

  const checked = useStored(useCallback(() => repository.listDayChecks(day, day), [repository, day]))
  const notEaten = (slot: MainMeal) => checked.change(async () => {
    const own = checkDay(day, slot, nowInstant(), today)
    await repository.save({ dayChecks: [own] })
    offerUndo(`Not eaten: ${slot}`, undoCheck(repository, own))
  })

  const removeEntry = (entry: FoodEntry) => food.save({ remove: { foodLog: [entry], photos: photoOf(entry.photoId) } })

  return (
    <main className="food-day">
      <WeekStrip day={day} today={today} onSelect={onDay} noteOf={(date) => {
        const meals = kitchen.plannedMeals.filter((meal) => meal.date === date).length
        return meals === 0 ? null : `${meals} ${meals === 1 ? 'meal' : 'meals'} planned`
      }} />
      <Energy entries={entries} isThisWeek={week.includes(today)} week={kitchen.foodLog.filter((entry) => week.includes(entry.date))} reference={kitchen.settings.kcalTarget} onQuick={canLog ? () => setQuick(true) : undefined} />
      <Problem message={checked.error} onReload={() => void checked.reload()} />
      <div className="day-slots">
        {SLOTS.map((slot) => {
          const meals = planned.filter((meal) => meal.slot === slot && !kitchen.foodLog.some((entry) => entry.mealId === meal.id)) // on whatever day you ate it
          const eaten = entries.filter((entry) => entry.slot === slot)
          // What you wrote down says more than this answer.
          const answer = isMain(slot) && eaten.length === 0 ? checkOf(checked.data ?? [], day, slot) : undefined
          return (
            <section key={slot} aria-label={slot}>
              <h2><span className="capital">{slot}</span>{canLog && <span className="slot-answers">{isMain(slot) && eaten.length === 0 && !answer && checked.data && <button className="link" aria-label={`Not eaten: ${slot}`} onClick={() => tap(slot, () => notEaten(slot))}>Not eaten</button>}<button className="link" aria-label={`Add to ${slot}`} onClick={() => setLogging(slot)}>Add</button></span>}</h2>
              {answer && <p className="hint slot-empty">Not eaten. <button className="link" aria-label={`Undo not eaten: ${slot}`} onClick={() => void checked.change(undoCheck(repository, answer))}>Undo</button></p>}
              {meals.length + eaten.length === 0 && !answer && <p className="hint slot-empty">{canLog ? 'Nothing here yet.' : 'Nothing planned.'}</p>}
              {meals.length + eaten.length > 0 && (
                <ul className="panel dishes">
                  {meals.map((meal) => (
                    <li key={meal.id} className="dish open">
                      <Cover repository={repository} picture={pictureOfPlan(meal, kitchen)} />
                      <button className="dish-name" onClick={() => setOpened(meal)}><strong>{meal.name}</strong><small>Planned, {kcalText(nutritionOfMeal(meal, kitchen.recipesById, kitchen.foodsById).kcal).toLowerCase()}</small></button>
                      {canLog && <button className="check" aria-label={`Ate ${meal.name}`} onClick={() => tap(meal.id, () => food.eat(meal))}><i /></button>}
                    </li>
                  ))}
                  {eaten.map((entry) => {
                    const meal = planned.find((m) => m.id === entry.mealId)
                    return (
                      <li key={entry.id} className="dish completed">
                        <Cover repository={repository} picture={pictureOfEntry(entry, kitchen)} />
                        <button className="dish-name" onClick={() => setLogging(entry)}><strong>{entry.name}</strong><small>{nutritionText(entry)}</small>{entry.note && <small>{entry.note}</small>}</button>
                        {meal
                          ? <button className="check" aria-label={`Undo ${entry.name}`} onClick={() => tap(meal.id, () => removeEntry(entry))}><i><Icon name="check" /></i></button>
                          : <span className="check"><i><Icon name="check" /></i></span>}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
      </div>
      {planned.length === 0 && day >= today && <button className="link" onClick={onPlan}>Plan {day === today ? 'this week' : formatDate(day, { weekday: 'long' })}</button>}

      {logging && (
        <LogDialog
          kitchen={kitchen}
          entry={typeof logging === 'string' ? null : logging}
          slot={typeof logging === 'string' ? logging : undefined}
          day={day} today={today}
          onClose={() => setLogging(null)}
          latest={food.latest}
          onSave={food.save}
          onDelete={removeEntry}
        />
      )}
      {quick && <QuickFoodDialog day={day} latest={food.latest} onClose={() => setQuick(false)} onSave={food.save} />}
      {opened && (
        <MealDialog
          kitchen={kitchen} date={opened.date} slot={opened.slot} meal={opened}
          onClose={() => setOpened(null)}
          onSave={food.save}
          onRemove={() => food.removeMeal(opened)}
        />
      )}
    </main>
  )
}

/** Calories eaten, beside the reference you chose. Being above or below it is only a number, so nothing here says so. */
function Energy({ entries, week, isThisWeek, reference, onQuick }: { entries: FoodEntry[]; week: FoodEntry[]; isThisWeek: boolean; reference: number | null; onQuick?: () => void }) {
  const { kcal, protein, withoutKcal } = eatenTotals(entries)
  const weekly = eatenTotals(week)
  const notes = [
    protein > 0 && `${whole(protein)} g of protein.`,
    withoutKcal > 0 && `${withoutKcal} ${withoutKcal === 1 ? 'record has' : 'records have'} no calories.`,
    reference === null && 'You can set a daily reference in Preferences.',
  ].filter(Boolean)
  return (
    <section className="energy" aria-label="Calories eaten">
      <p className="figure">{whole(kcal)}<span>kcal eaten{reference !== null && `, reference ${whole(reference)}`}</span></p>
      {reference !== null && <Beside kcal={kcal} reference={reference} />}
      {notes.length > 0 && <p className="hint">{notes.join(' ')}</p>}
      {reference !== null && (
        <div className="energy-week">
          <p><strong>{isThisWeek ? 'This week' : 'The whole week'}</strong> {whole(weekly.kcal)} kcal, reference {whole(weekReference(reference)!)}</p>
          <Beside kcal={weekly.kcal} reference={weekReference(reference)!} />
          <p className="hint">{weekly.days === 0 ? 'Nothing written down yet.' : `Written down on ${weekly.days} of 7 days.`} The references are flexible, and no day has to make up for another.</p>
        </div>
      )}
      {onQuick && <div className="actions"><button className="small" onClick={onQuick}>Packaged food or snack</button></div>}
    </section>
  )
}
function Beside({ kcal, reference }: { kcal: number; reference: number }) {
  const scale = Math.max(kcal, reference)
  return <div className="energy-bar" aria-hidden="true"><i style={{ width: `${(kcal / scale) * 100}%` }} /><b style={{ left: `${(reference / scale) * 100}%` }} /></div>
}
