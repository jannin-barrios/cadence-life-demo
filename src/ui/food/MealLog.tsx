import type { Repository } from '../../data/Repository'
import type { IsoDate } from '../../domain/dates'
import './food.css'
import { LogDialog } from './LogDialog'
import { Problem } from '../Problem'
import { useFood } from './useFood'

/** Logging food from Home. It loads what the dialog needs only once you open it. */
export function MealLog({ repository, day, today, onClose, onSaved }: { repository: Repository; day: IsoDate; today: IsoDate; onClose: () => void; onSaved: () => void }) {
  const { kitchen, error, reload, save, latest } = useFood(repository)
  if (!kitchen) return <Problem message={error} onReload={() => void reload()} />
  return (
    <LogDialog
      {...{ kitchen, day, today, latest, onClose }}
      entry={null}
      onSave={async (changes) => {
        const problem = await save(changes)
        if (problem === null) onSaved()
        return problem
      }}
      onDelete={async () => null}
    />
  )
}
