import { useState } from 'react'
import type { Repository } from '../data/Repository'
import { saveTransaction } from '../data/reviews'
import type { Goal } from '../domain/goal'
import type { IsoDate } from '../domain/dates'
import type { SaveActivities } from './ActivityCard'
import { MealLog } from './food/MealLog'
import { ActivityDialog, type DialogRequest } from './ActivityDialog'
import { Icon, type IconName } from './Icon'
import { TransactionDialog } from './TransactionDialog'
import type { Money } from './useMoney'
import { useSheet } from './useSheet'

const KINDS = {
  expense: { name: 'Expense', about: 'Money you spent or received', icon: 'money', area: 'money' },
  meal: { name: 'Meal', about: 'What you ate, planned or not', icon: 'food', area: 'food' },
  workout: { name: 'Workout', about: 'Any kind of movement', icon: 'movement', area: 'movement' },
  activity: { name: 'Activity', about: 'Anything with a time or a day', icon: 'calendar', area: 'work' },
  class: { name: 'Class', about: 'It gives a school day its hours', icon: 'learning', area: 'learning' },
  unplanned: { name: 'Something unplanned', about: 'It already happened', icon: 'spark', area: 'personal' },
} satisfies Record<string, { name: string; about: string; icon: IconName; area: string }>
type Kind = keyof typeof KINDS

type Props = { repository: Repository; day: IsoDate; today: IsoDate; goals: Goal[]; onSave: SaveActivities; money: Money; onOpenFood: () => void; onMealSaved?: () => void }

/** One button for everything you may want to write down. */
export function QuickAdd({ repository, day, today, goals, onSave, money, onOpenFood, onMealSaved }: Props) {
  const [open, setOpen] = useState<'menu' | Kind | null>(null)
  const close = () => setOpen(null)
  const canLog = day <= today
  const [mealSaved, setMealSaved] = useState(false)

  function request(kind: Kind): DialogRequest {
    const add = { kind: 'add', day, canLog } as const
    switch (kind) {
      case 'workout': return { ...add, category: 'movement' }
      case 'class': return { ...add, isClass: true }
      case 'unplanned': return { ...add, day: canLog ? day : today, canLog: true, happened: true } // it cannot have happened in the future
      default: return add
    }
  }

  return (
    <>
      <button className="primary quick-add" onClick={() => setOpen('menu')}>Quick Add</button>
      {open === 'menu' && <Menu onChoose={setOpen} onClose={() => setOpen((shown) => (shown === 'menu' ? null : shown))} />}
      {open === 'expense' && (
        <TransactionDialog
          repository={repository}
          transaction={null}
          day={canLog ? day : today}
          today={today}
          onClose={close}
          onSave={(transaction) => money.change(() => saveTransaction(repository, null, transaction))}
          onDelete={async () => null}
        />
      )}
      {open === 'meal' && <MealLog {...{ repository, today }} day={canLog ? day : today} onClose={close} onSaved={() => { setMealSaved(true); onMealSaved?.() }} />}
      {mealSaved && open === null && <p role="status" className="saved-note">Saved in Food.<button onClick={onOpenFood}>Open Food</button><button aria-label="Close this message" onClick={() => setMealSaved(false)}><Icon name="close" /></button></p>}
      {open !== null && open !== 'menu' && open !== 'expense' && open !== 'meal' && (
        <ActivityDialog request={request(open)} tools={{ repository, today }} goals={goals} onClose={close} onSave={onSave} onDelete={async () => null} />
      )}
    </>
  )
}

function Menu({ onChoose, onClose }: { onChoose: (kind: Kind) => void; onClose: () => void }) {
  const { sheet, leave } = useSheet(onClose)
  return (
    <dialog {...sheet}>
      <div className="sheet">
        <h2 id="dialog-title">Quick Add</h2>
        <ul className="sheet-fields add-menu">
          {(Object.keys(KINDS) as Kind[]).map((kind) => {
            const { name, about, icon, area } = KINDS[kind]
            return (
              <li key={kind}>
                <button className={area} onClick={async () => { await leave(); onChoose(kind) }}>
                  <i><Icon name={icon} /></i><span><strong>{name}</strong><small>{about}</small></span>
                </button>
              </li>
            )
          })}
        </ul>
        <div className="row end sheet-actions"><button className="light" onClick={() => void leave()}>Cancel</button></div>
      </div>
    </dialog>
  )
}
