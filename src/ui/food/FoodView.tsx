import { useState, type ReactNode } from 'react'
import type { Repository } from '../../data/Repository'
import { formatDate, weekdayOf, type IsoDate } from '../../domain/dates'
import { weekToPlan, type Rejected } from '../../domain/food/suggest'
import { Problem } from '../Problem'
import '../money.css'
import { CookFood } from './CookFood'
import { DayFood } from './DayFood'
import './food.css'
import { LogDialog } from './LogDialog'
import { PreferencesDialog } from './PreferencesDialog'
import { RecipesFood } from './RecipesFood'
import { ShopFood } from './ShopFood'
import { useFood } from './useFood'
import { WeekFood } from './WeekFood'

const PARTS = ['Day', 'Week', 'Shop', 'Cook', 'Recipes'] as const
type Part = (typeof PARTS)[number]
const THURSDAY = 4

type Props = { repository: Repository; top: ReactNode; today: IsoDate }

/** Food, in the order of a week: plan it, buy it, cook it, eat it. The recipes are behind all of it. */
export function FoodView({ repository, top, today }: Props) {
  const food = useFood(repository)
  const { kitchen, error, reload } = food
  const [shown, setShown] = useState<Part>('Day')
  const [day, setDay] = useState(today)
  const [planDay, setPlanDay] = useState(() => (weekdayOf(today) >= THURSDAY ? weekToPlan(today)[0]! : today))
  const [rejected, setRejected] = useState<Rejected>({})
  const [dialog, setDialog] = useState<'log' | 'recipe' | 'preferences' | null>(null)
  const show = (part: Part) => { setShown(part); window.scrollTo(0, 0) }
  const plan = () => show('Week')

  return (
    <div className="app food-page">
      <header>
        {top}
        <div className="heading">
          <h1>Food</h1>
          <p className="date">{shown === 'Day' ? formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' }) : ABOUT[shown]}</p>
          {kitchen && <button className="mode" onClick={() => setDialog('preferences')}>Preferences</button>}
        </div>
        <div className="switch" role="group" aria-label="Part of Food">
          {PARTS.map((part) => <button key={part} aria-pressed={part === shown} onClick={() => show(part)}>{part}</button>)}
        </div>
      </header>
      <Problem message={error} onReload={() => void reload()} />
      {!kitchen && !error && <main><p className="hint loading">Loading your food…</p></main>}
      {kitchen && shown === 'Day' && <DayFood {...{ repository, food, kitchen, day, today }} onDay={setDay} onPlan={() => { setPlanDay(day); plan() }} />}
      {kitchen && shown === 'Week' && <WeekFood {...{ repository, food, kitchen, today, rejected }} day={planDay} onDay={setPlanDay} onReject={setRejected} />}
      {kitchen && shown === 'Shop' && <ShopFood {...{ repository, food, kitchen, today }} onPlan={plan} />}
      {kitchen && shown === 'Cook' && <CookFood {...{ food, kitchen, today }} onPlan={plan} />}
      {kitchen && shown === 'Recipes' && <RecipesFood {...{ repository, food, kitchen }} adding={dialog === 'recipe'} onAdded={() => setDialog(null)} />}

      {kitchen && (shown === 'Recipes'
        ? <button className="primary quick-add" onClick={() => setDialog('recipe')}>Add recipe</button>
        : <button className="primary quick-add" onClick={() => setDialog('log')}>Log food</button>)}
      {kitchen && dialog === 'log' && (
        <LogDialog kitchen={kitchen} entry={null} day={shown === 'Day' ? day : today} today={today} latest={food.latest} onClose={() => setDialog(null)} onSave={food.save} onDelete={async () => null} />
      )}
      {kitchen && dialog === 'preferences' && <PreferencesDialog {...{ repository, food, today }} settings={kitchen.settings} onClose={() => setDialog(null)} />}
    </div>
  )
}

const ABOUT = {
  Week: 'Decide what you want to eat',
  Shop: 'For the meals you accepted',
  Cook: 'One session for several days',
  Recipes: 'What you like to eat',
}
