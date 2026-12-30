import { useState } from 'react'
import { addDays, formatDate, nowInstant, type IsoDate } from '../domain/dates'
import { missDeadline, moveDeadline, reachDeadline, type Deadline } from '../domain/deadline'
import type { Category } from '../domain/activity'
import type { AnnualGoal } from '../domain/annualGoal'
import type { CourseDate } from '../domain/course'
import type { ReadingDate } from '../domain/readingPlan'
import { AreaTag } from './Area'
import { Dialog } from './Dialog'
import { Icon, type IconName } from './Icon'
import { TickBox } from './TickBox'

const fullDay = (date: IsoDate) => formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' })
export const OWN_TARGET = 'Your own target'
/** Whose date it is, and where it stands. A day that passed is never a failure. */
export function describeDeadline({ milestone, state }: Deadline): string {
  if (state === 'reached') return `Reached on ${formatDate(milestone.doneOn!, { day: 'numeric', month: 'long' })}`
  const whose = milestone.isOfficial ? 'Official deadline' : OWN_TARGET
  return state === 'notDone' ? 'Not done, still open in its goal' : state === 'passed' ? `${whose}, still open` : whose
}

/** A day to reach something, as every calendar shows it: a milestone of the year, or halfway and the end of a book. */
export type Flag = { id: string; date: IsoDate; title: string; name: string; from: string; area: Category; state: Deadline['state']; about: string; icon: IconName; onOpen: () => void
  /** One tap says that it is reached, and one takes that back. Without them, it is confirmed where it opens. */
  onDone?: () => Promise<string | null>; onUndo?: () => Promise<string | null> }

export const flagOfDeadline = (d: Deadline, onOpen: () => void): Flag => ({
  id: d.milestone.id, date: d.date, title: d.milestone.title, name: `Milestone: ${d.milestone.title}, ${d.goal.title}`, from: d.goal.title, area: d.goal.category, state: d.state, about: describeDeadline(d), icon: 'flag', onOpen,
})
/** It never says late: a day that passes has already moved on. */
export function flagOfReading({ id, book, kind, date, isReached, by }: ReadingDate, onOpen: () => void): Flag {
  const what = kind === 'half' ? (isReached ? 'Halfway' : '50% checkpoint') : isReached ? 'Finished' : 'Estimated finish'
  return {
    id, date, title: `${kind === 'half' ? '50%' : isReached ? 'Finished' : 'Finish'}: ${book.title}`, name: `${what}: ${book.title}`, from: what, area: 'learning', state: isReached ? 'reached' : 'open',
    about: isReached ? 'From what you logged' : by === 'records' ? 'Forecast from your sessions' : 'An estimate, not a deadline', icon: 'learning', onOpen,
  }
}

/** The first day of a course is the day of its first session. The last one is an estimate until you say that you completed it. */
export function flagOfCourse({ id, goal, view: { milestone, isMoved }, kind, date, state }: CourseDate, onOpen: () => void): Flag {
  const isReached = state === 'reached'
  const what = kind === 'start' ? (isReached ? 'Started' : 'Start') : isReached ? 'Completed' : 'Review'
  return {
    id, date, title: `${what}: ${milestone.title}`, name: `${what} a ${milestone.course.kind}: ${milestone.title}`, from: goal.title, area: goal.category, state, icon: 'learning', onOpen,
    about: isReached ? (milestone.course.kind === 'project' ? 'Project' : 'Course') : kind === 'start' ? (isMoved ? 'With its first session, after the one before it' : 'With its first session') : 'An estimate, not a deadline',
  }
}

/** In a list of a day. `isEarlier` = it is not of this day, but it is still open. */
export function FlagRow({ flag: { title, from, date, area, state, about, icon, onOpen, onDone }, isEarlier = false }: { flag: Flag; isEarlier?: boolean }) {
  return (
    <li className={`deadline-row ${state}`} aria-label={title}>
      <button onClick={onOpen}>
        <span className="deadline-flag"><Icon name={state === 'reached' ? 'check' : icon} /></span>
        <span>
          <strong>{title}</strong>
          <span className="meta"><AreaTag area={area} /><span>{from}</span><span>{about}{isEarlier && ` since ${formatDate(date, { day: 'numeric', month: 'long' })}`}</span></span>
        </span>
      </button>
      {onDone && <TickBox name={title} onTick={onDone} />}
    </li>
  )
}

type SheetProps = { /** The routines where you work on it. */ workedOn?: string[]; deadline: Deadline; today: IsoDate; onClose: () => void; onSave: (goal: AnnualGoal) => Promise<string | null>; onOpenGoal: () => void }

type Answer = 'done' | 'notDone' | 'later'
const ANSWERS: Record<Answer, { name: string; submit: string }> = { done: { name: 'Done', submit: 'Mark as done' }, notDone: { name: 'Not done', submit: 'Leave it open' }, later: { name: 'Another day', submit: 'Save the date' } }

/** One milestone date. What you answer here changes the milestone in its goal, because it is the same one. A day that passes says nothing by itself. */
export function DeadlineSheet({ workedOn = [], deadline, today, onClose, onSave, onOpenGoal }: SheetProps) {
  const { goal, milestone, state } = deadline
  const isChecked = milestone.rule !== null // its records have a say, so it is confirmed where they are
  const [answer, setAnswer] = useState<Answer>(state === 'reached' || isChecked || deadline.date > today ? 'later' : 'done')
  const [date, setDate] = useState(deadline.date)
  const [on, setOn] = useState(today)
  const [isOfficial, setIsOfficial] = useState(milestone.isOfficial)
  const later = (days: number) => addDays(deadline.date < today ? today : deadline.date, days)
  const answers = (Object.keys(ANSWERS) as Answer[]).filter((a) => a !== 'done' || !isChecked)
  return (
    <Dialog
      title={milestone.title}
      submitLabel={ANSWERS[answer].submit}
      onClose={onClose}
      onSubmit={() => onSave(answer === 'done' ? reachDeadline(deadline, on, nowInstant(), today) : answer === 'notDone' ? missDeadline(deadline, nowInstant()) : moveDeadline(deadline, date, isOfficial))}
    >
      <p className="deadline-of">Milestone of {goal.title}. <button type="button" className="link" onClick={onOpenGoal}>Open the goal</button></p>
      {milestone.note && <p>{milestone.note}</p>}
      {workedOn.length > 0 && <p>You work on it in {workedOn.join(' and ')}. Doing those sessions does not reach it: you say when it is.</p>}
      {state === 'reached' && <p><strong>{describeDeadline(deadline)}</strong>. This was the day you had planned.</p>}
      {state === 'passed' && <p>{fullDay(deadline.date)} has passed, and it is still open. Nothing was decided for you.</p>}
      {state === 'notDone' && <p>You said that it was not done by {fullDay(deadline.date)}. It is still open.</p>}
      {isChecked && state !== 'reached' && <p>Your records have a say in this one, so you confirm it in its goal.</p>}
      {state !== 'reached' && (
        <fieldset className="chips plain">
          <legend>What happened</legend>
          {answers.map((a) => <label key={a}><input type="radio" name="answer" checked={a === answer} onChange={() => setAnswer(a)} />{ANSWERS[a].name}</label>)}
        </fieldset>
      )}
      {answer === 'done' && <label>Day it was reached<input type="date" value={on} max={today} onChange={(e) => setOn(e.target.value)} required /></label>}
      {answer === 'done' && <p className="hint">It is marked in your goal. The day you had planned stays written down.</p>}
      {answer === 'notDone' && <p className="hint">It stays open in your goal, and Cadence stops asking until you choose another day.</p>}
      {answer === 'later' && (
        <>
          <label>Target date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
          {state !== 'reached' && (
            <div className="row deadline-later">
              <button type="button" className="small" onClick={() => setDate(later(7))}>One week later</button>
              <button type="button" className="small" onClick={() => setDate(later(28))}>Four weeks later</button>
            </div>
          )}
          <label className="tick"><input type="checkbox" checked={isOfficial} onChange={(e) => setIsOfficial(e.target.checked)} />This is an official date, from a race, an exam or a booking</label>
          <p className="hint">It lasts all day, takes no time from your plan and stays in Cadence.</p>
        </>
      )}
    </Dialog>
  )
}
