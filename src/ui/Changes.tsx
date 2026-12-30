import type { Activity } from '../domain/activity'
import type { Affected, Choice, Choices, Preview } from '../domain/dayChange'
import { formatDate, formatMinutes, type IsoDate } from '../domain/dates'
import type { Slot } from '../domain/slots'
import './days.css'
import { COMMITMENT_NAMES, describeBlock, timeOf } from './words'

const shortDay = (date: IsoDate) => formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' })
const slotName = ({ date, start }: Slot) => `${shortDay(date)}, ${start}`
const sessions = (count: number) => `${count} ${count === 1 ? 'session' : 'sessions'}`
const list = (words: string[]) => new Intl.ListFormat('en', { type: 'conjunction' }).format(words)

type Props = {
  preview: Preview
  choices: Choices
  onChoices: (choices: Choices) => void
  excusePast: boolean
  onExcusePast: (excuse: boolean) => void
}

/** What a change would do, before anything is saved. What is firm asks for a decision, and stays unless you say otherwise. */
export function Changes({ preview, choices, onChoices, excusePast, onExcusePast }: Props) {
  const { affected, appearing, adapted, counts, staying, replaced, unknownSchool, past } = preview
  return (
    <>
      {affected.length > 0 && (
        <section className="changes" aria-label="To decide">
          <h3>To decide</h3>
          <ul>{affected.map((group) => <Decision key={group.key} group={group} isSick={preview.isSick} answer={choices[group.key] ?? { choice: group.usual }} onAnswer={(answer) => onChoices({ ...choices, [group.key]: answer })} />)}</ul>
        </section>
      )}
      {(appearing.length > 0 || adapted.length > 0) && (
        <section className="changes" aria-label="Your routines">
          <h3>Your routines</h3>
          <ul className="facts-list">
            {appearing.map(({ title, count, optional }) => <li key={title}><strong>{title}</strong>is added, {sessions(count)}{optional && ', optional'}</li>)}
            {adapted.map(({ before, after }) => <li key={after.id}><strong>{before.title}</strong>{describeAdapted(before, after)}</li>)}
          </ul>
        </section>
      )}
      {counts.length > 0 && (
        <section className="changes" aria-label="Expected sessions">
          <h3>Expected sessions on these days</h3>
          <ul className="facts-list">{counts.map(({ title, before, after }) => <li key={title}><strong>{title}</strong>{after} instead of {before}</li>)}</ul>
        </section>
      )}
      {past && past.expected > 0 && (
        <section className="changes" aria-label="Days that are over">
          <h3>Days that are over</h3>
          <p>What you recorded never changes. Neither do your numbers, unless you ask: {past.done} of {past.expected} routines done on those days.</p>
          {past.excusable.length > 0 && (
            <fieldset className="chips plain">
              <legend className="visually-hidden">Numbers of the past</legend>
              <label><input type="radio" name="past" checked={!excusePast} onChange={() => onExcusePast(false)} />Keep my numbers</label>
              <label><input type="radio" name="past" checked={excusePast} onChange={() => onExcusePast(true)} />Excuse {past.excusable.length} without a record</label>
            </fieldset>
          )}
          {excusePast && <p className="hint" role="status">It becomes {past.done} of {past.expectedIfExcused}. Excused: {list([...new Set(past.excusable.map((a) => a.title))])}.</p>}
        </section>
      )}
      {staying.length > 0 && <p className="hint">Stays as planned: {list(staying.map((a) => `${a.title} on ${shortDay(a.plannedDate)}`))}.</p>}
      {replaced.length > 0 && <p className="hint">Replaces the kind of day you chose before for {replaced.length > 3 ? `${replaced.length} days` : list(replaced.map(shortDay))}.</p>}
      {unknownSchool.length > 0 && <p className="hint">No classes in your calendar yet for {unknownSchool.length > 3 ? `${unknownSchool.length} school days` : list(unknownSchool.map(shortDay))}. Their hours stay unknown, so Cadence offers no free moments there.</p>}
    </>
  )
}

const whySick = (a: Activity) => (a.category === 'movement' ? 'Exercise can wait while you are sick' : a.commitment === 'class' ? 'A class on a sick day' : a.category === 'work' ? 'Work on a sick day' : 'It can wait while you are sick')
const WHY: Record<Affected['why'], string> = { leaves: 'Not a routine for that kind of day', conflict: '', off: 'Work on a day off' }

function Decision({ group, isSick, answer, onAnswer }: { group: Affected; isSick: boolean; answer: Choices[string]; onAnswer: (answer: Choices[string]) => void }) {
  const { sessions: all, why, block, isFirm, slots, moves } = group
  const first = all[0]!
  const isOne = all.length === 1
  const free = moves.filter((slot) => slot !== null).length
  const names: Record<Choice, string> = {
    keep: isOne ? 'Keep it' : 'Keep them', move: isOne ? 'Reschedule it' : 'Reschedule them',
    skip: why === 'leaves' && !isFirm ? 'Leave out' : isOne ? 'Skip this one' : 'Skip these',
  }
  const chosen = answer.slot ?? moves[0]
  return (
    <li className="decision" aria-label={first.title}>
      <p>
        <strong>{first.title}</strong>
        {isFirm && <span className="firm">{first.commitment === 'flexible' ? 'Important' : COMMITMENT_NAMES[first.commitment]}</span>}
        <span className="hint">{isOne ? `${shortDay(first.plannedDate)}, ${timeOf(first).toLowerCase()}` : `${all.length} times, from ${shortDay(first.plannedDate)}`}. {block ? describeBlock(block) : isSick ? whySick(first) : WHY[why]}.</span>
      </p>
      <fieldset className="chips plain">
        <legend className="visually-hidden">What to do with {first.title}</legend>
        {(Object.keys(names) as Choice[]).map((choice) => (
          <label key={choice}><input type="radio" name={group.key} disabled={choice === 'move' && free === 0} checked={answer.choice === choice} onChange={() => onAnswer({ choice })} />{names[choice]}</label>
        ))}
      </fieldset>
      {free === 0 && <p className="hint">No free moment in the week after it.</p>}
      {answer.choice === 'move' && isOne && (
        <fieldset className="chips plain slots lands">
          <legend>Free moments</legend>
          {slots.map((slot) => <label key={slot.date}><input type="radio" name={`${group.key} slot`} checked={slot.date === chosen?.date} onChange={() => onAnswer({ choice: 'move', slot })} />{slotName(slot)}</label>)}
        </fieldset>
      )}
      {answer.choice === 'move' && !isOne && <p className="hint" role="status">{list(moves.flatMap((slot) => (slot ? [slotName(slot)] : [])))}.{free < all.length && ` ${all.length - free} without a free moment stay where they are.`}</p>}
    </li>
  )
}

function describeAdapted(before: Activity, after: Activity): string {
  const what = [
    before.title !== after.title && `becomes ${after.title}`,
    before.plannedStart !== after.plannedStart && `goes to ${after.plannedStart ?? 'any time'}`,
    before.plannedMinutes !== after.plannedMinutes && after.plannedMinutes !== null && `lasts ${formatMinutes(after.plannedMinutes)}`,
  ].filter((part) => part !== false)
  return `${list(what)} on ${shortDay(after.plannedDate)}`
}
