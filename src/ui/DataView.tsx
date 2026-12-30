import { useState, type ChangeEvent, type ReactNode } from 'react'
import type { Repository } from '../data/Repository'
import { fromBackup, toBackup, type AllData } from '../domain/backup'
import { nowInstant, type IsoDate } from '../domain/dates'
import { saveFile } from './saveFile'
import { messageOf } from './usePlan'

type Props = { repository: Repository; top: ReactNode; today: IsoDate }

export function DataView({ repository, top, today }: Props) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [toRestore, setToRestore] = useState<AllData | null>(null)

  async function run(action: () => Promise<string>) {
    setBusy(true)
    setMessage('')
    try {
      setMessage(await action())
    } catch (cause) {
      setMessage(messageOf(cause))
    }
    setBusy(false)
  }

  const exportAll = () =>
    run(async () => {
      const data = await repository.readAll()
      await saveFile(`cadence-backup-${today}.json`, toBackup(data, nowInstant()))
      return `Exported ${count(data)}.`
    })

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // so choosing the same file again works
    if (file) void run(async () => {
      setToRestore(null)
      setToRestore(fromBackup(await file.text()))
      return ''
    })
  }

  const restore = (data: AllData) =>
    run(async () => {
      // A suggested routine that you already approved, changed or have is never replaced by the suggestion.
      const known = new Set((await repository.listRoutines()).map((r) => r.id))
      await repository.restore({ ...data, routines: data.routines.filter((r) => !r.proposed || !known.has(r.id)) })
      setToRestore(null)
      return `Restored ${count(data)}.`
    })

  return (
    <div className="app">
      <header>
        {top}
        <div className="heading">
          <h1>Data</h1>
          <p>Your information belongs to you. Take a copy whenever you like.</p>
        </div>
      </header>
      <main>
        <section className="panel stack">
          <h2>Export</h2>
          <p>One file with every activity, routine, goal, mode, expense, income, scheduled payment, savings pocket, recipe, meal and shopping list, with your photos. It is not encrypted, so keep it somewhere private.</p>
          <div><button className="primary" disabled={busy} onClick={() => void exportAll()}>Export everything</button></div>
        </section>
        <section className="panel stack">
          <h2>Restore</h2>
          <p>Adds what is in the file. Records you already have are replaced by the version in the file. Nothing is deleted.</p>
          <label className="file">
            Backup file
            <input type="file" accept=".json,application/json" disabled={busy} onChange={choose} />
          </label>
          {toRestore && (
            <div className="row">
              <span>This file has {count(toRestore)}.</span>
              <button className="primary" disabled={busy} onClick={() => void restore(toRestore)}>Restore</button>
            </div>
          )}
        </section>
        <p role="status">{message}</p>
      </main>
    </div>
  )
}

function count({ activities, routines, goals, annualGoals, transactions, scheduledPayments, pockets, modes, foods, recipes, plannedMeals, foodLog, shoppingTrips, photos, waterDays }: AllData): string {
  const amount = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  return [
    amount(activities.length, 'activity', 'activities'),
    amount(routines.length, 'routine', 'routines'),
    amount(goals.length, 'goal', 'goals'),
    amount(annualGoals.length, 'annual goal', 'annual goals'),
    amount(transactions.length, 'money record', 'money records'),
    amount(scheduledPayments.length, 'scheduled payment', 'scheduled payments'),
    amount(pockets.length, 'savings pocket', 'savings pockets'),
    amount(foods.length, 'ingredient', 'ingredients'),
    amount(recipes.length, 'recipe', 'recipes'),
    amount(plannedMeals.length, 'planned meal', 'planned meals'),
    amount(foodLog.length, 'food record', 'food records'),
    amount(waterDays.length, 'day of water', 'days of water'),
    amount(shoppingTrips.length, 'shopping trip', 'shopping trips'),
    amount(photos.length, 'photo', 'photos'),
    amount(Object.keys(modes).length, 'day with a mode', 'days with a mode'),
  ].join(', ')
}
