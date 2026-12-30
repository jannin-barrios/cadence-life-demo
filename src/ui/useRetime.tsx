import { useState } from 'react'
import type { Repository } from '../data/Repository'
import { moveTo, type Activity } from '../domain/activity'
import type { IsoDate, IsoTime } from '../domain/dates'
import type { Block } from '../domain/days'
import { blockAtTime } from '../domain/dayChange'
import { isSame, revisionOf } from '../domain/stamp'
import { Icon } from './Icon'
import type { Plan } from './usePlan'
import { describeBlock } from './words'

type Moved = {
  before: Activity // as it was, for Undo
  start: IsoTime
  block: Block | null
  stage: 'ask' | 'saving' | 'moved'
}
type Props = { repository: Repository; plan: Plan | null; today: IsoDate; change: (action: () => Promise<void>) => Promise<string | null>; /** Shows what changes if every session from this one on gets this time. */ onRepeat: (activity: Activity, start: IsoTime) => void }

/**
 * What happens after you drag something to another time. A free time is saved at once, and can be undone.
 * Something firm, or a time that is taken, waits for your answer. Only that day changes. For the future ones too, it first shows which.
 */
export function useRetime({ repository, plan, today, change, onRepeat }: Props) {
  const [moved, setMoved] = useState<Moved | null>(null)
  const current = moved && plan?.activities.find((a) => a.id === moved.before.id)
  const blockAt = (activity: Activity, start: IsoTime) => (plan ? blockAtTime(activity, start, plan.activities, plan.days) : null)

  async function save(next: Moved) {
    setMoved({ ...next, stage: 'saving' })
    const problem = await change(() => repository.save({ activities: moveTo(next.before, next.before.plannedDate, next.start) }))
    setMoved(problem === null ? { ...next, stage: 'moved' } : null)
  }
  function drop({ id }: Activity, start: IsoTime) {
    const before = plan!.activities.find((a) => a.id === id)! // the saved one, also when you drag again before you answer
    if (before.plannedStart === start) return setMoved(null)
    const next: Moved = { before, start, block: blockAt(before, start), stage: 'ask' }
    if (next.block || before.commitment !== 'flexible') setMoved(next)
    else void save(next)
  }

  const canRepeat = moved?.stage === 'moved' && moved.before.routineDate !== null && moved.before.plannedDate >= today && !moved.before.byWeek

  async function undo() {
    const { before } = moved!
    const wasStored = revisionOf(before.id, before) !== null
    await change(async () => {
      const back = { ...current!, plannedStart: before.plannedStart, plannedLatest: before.plannedLatest }
      // A day that only followed its routine follows it again.
      await repository.save(!wasStored && isSame(back, before) ? { remove: { activities: [current!] } } : { activities: [back] })
    })
    setMoved(null)
  }

  const shown = moved && current?.status === 'open' ? moved : null
  const canUndo = current?.plannedStart === moved?.start
  const { title, plannedStart, commitment } = shown?.before ?? {}
  const note = shown && shown.stage !== 'saving' && (
    <div className="saved-note time-note" role={shown.stage === 'ask' ? 'group' : undefined} aria-label={shown.stage === 'ask' ? 'Move it?' : undefined}>
      <span>
        {shown.stage === 'ask' && <><strong>Move {title} to {shown.start}?</strong> {shown.block ? `${describeBlock(shown.block)}.` : `You marked it as ${commitment}.`}</>}
        {shown.stage === 'moved' && `${title} is now at ${shown.start}${shown.before.routineId === null ? '' : ', only this day'}.`}
      </span>
      <div>
      {shown.stage === 'ask' && <><button onClick={() => void save(shown)}>Move it</button><button onClick={() => setMoved(null)}>Keep {plannedStart}</button></>}
      {shown.stage !== 'ask' && canUndo && <button onClick={() => void undo()}>Undo</button>}
      {canRepeat && canUndo && <button onClick={() => { setMoved(null); onRepeat(current!, shown.start) }}>All future ones</button>}
      {shown.stage !== 'ask' && <button aria-label="Close this message" onClick={() => setMoved(null)}><Icon name="close" /></button>}
      </div>
    </div>
  )
  /** While you decide, it stays where you left it. */
  const withMove = (activities: Activity[]) =>
    moved?.stage === 'ask' || moved?.stage === 'saving' ? activities.map((a) => (a.id === moved.before.id ? { ...a, plannedStart: moved.start, plannedLatest: null } : a)) : activities
  return { drop, blockAt, withMove, note: <div aria-live="polite">{note}</div> }
}
