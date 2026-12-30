import { useState } from 'react'
import type { AnnualGoal } from '../../domain/annualGoal'
import { createCourse, currentOf, DEFAULT_SESSIONS, MOST_UNITS, editCourse, leftOf, pauseCourse, resumeCourse, startCourse, type CourseInput, type CourseState, type CourseView, type Roadmap } from '../../domain/course'
import { formatDate, nowInstant, type IsoDate } from '../../domain/dates'
import { takesLinks, type Goal } from '../../domain/goal'
import { reach, reopen, type Milestone, type Unit } from '../../domain/milestone'
import { Dialog, readForm } from '../Dialog'
import { messageOf } from '../usePlan'
import { dayAndMonth } from './standing'

export const COURSE_STATES: Record<CourseState, string> = { planned: 'Not started', active: 'In progress', paused: 'Paused', completed: 'Completed' }
const longDay = (date: IsoDate) => formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })
const sessionsText = (v: CourseView) => `${v.done.length} of ${v.milestone.course.sessions} ${v.milestone.course.sessions === 1 ? 'session' : 'sessions'} done`

/** Where a course stands. A day that passed is only an estimate that was wrong. */
function describeCourse(view: CourseView, today: IsoDate): string {
  const { state, start, finish, isMoved, needsDay, milestone: { course } } = view
  if (state === 'completed') return `Completed on ${longDay(finish!)}, with ${sessionsText(view)}.`
  if (state === 'paused') return `Paused since ${longDay(course.pausedOn!)}, with ${sessionsText(view)}. Nothing piles up while it waits.`
  if (state === 'active') return `In progress since ${longDay(start!)}. ${sessionsText(view)}.${finish !== null && finish < today ? ' That day has passed, so choose another one when you want. Or pause it to begin the next one, and go on later.' : ''}`
  if (start === null) return 'Not started, and without a day yet.'
  if (needsDay) return 'Not started. There is no free session near that day, so choose another moment.'
  return `Not started. It begins with the session of ${longDay(start)}, and takes no other hour.${isMoved ? ' It waits for the one before it.' : ''}`
}

const isProject = (view: CourseView) => view.milestone.course.kind === 'project'
/** The courses inside it, each with its link. Completing one is something that you say. */
function Units({ view }: { view: CourseView }) {
  const { units } = view.milestone.course
  if (units.length === 0) return isProject(view) ? null : <p className="hint">Course still to choose</p>
  return (
    <ul className="course-units">
      {units.map((u, i) => <li key={i}>{u.url ? <a href={u.url} target="_blank" rel="noopener noreferrer">{u.title}</a> : u.title}{u.doneOn && <span className="hint">Completed {dayAndMonth(u.doneOn)}</span>}</li>)}
    </ul>
  )
}

/** The chosen course and what comes next, wherever its routine or one of its sessions shows. */
export function CourseNote({ view, isCatchUp = false }: { view: CourseView; isCatchUp?: boolean }) {
  const { milestone: { title, course }, state } = view
  return (
    <div className="course-note" role="group" aria-label={isProject(view) ? 'Project' : 'Course'}>
      <p><strong>{title}</strong><span className="hint">{COURSE_STATES[state]}, {sessionsText(view)}</span></p>
      <Units view={view} />
      {course.next && <p><span className="hint">Next: </span>{course.next}</p>}
      {view.helps && <p><span className="hint">It prepares: </span>{view.helps.title}</p>}
      {isCatchUp && <p className="hint">A spare session, because one did not happen. Only if you want it.</p>}
    </div>
  )
}

const SHOWN = 3
const NO_UNIT: Unit = { title: '', url: '', doneOn: null }
/** The courses of a goal, in order. The ones that matter now come first. */
export function CourseList({ map, today, onOpen, onAdd }: { map: Roadmap | undefined; today: IsoDate; onOpen: (id: string) => void; onAdd: () => void }) {
  const [showsAll, setShowsAll] = useState(false)
  const courses = map?.courses ?? []
  const current = map && currentOf(map)
  const from = Math.max(0, courses.findIndex((v) => v === current))
  const shown = showsAll ? courses : courses.slice(from, from + SHOWN)
  return (
    <section aria-label="Courses">
      <h3>{courses.some(isProject) ? 'Courses and projects' : 'Courses'}</h3>
      {map && map.routines.length === 0 && <p className="hint">They have no sessions yet. Add a routine that helps this goal, and choose “Course: topic and what you learned” for what to write down.</p>}
      <ol className="steps courses">
        {shown.map((v) => (
          <li key={v.milestone.id} className={`step ${v.state}`} aria-label={v.milestone.title}>
            <button onClick={() => onOpen(v.milestone.id)}>
              <span className="course-month">{v.start ? formatDate(v.start, { month: 'short' }) : 'Later'}</span>
              <span>
                <span className="step-name">{v.milestone.title}</span>
                <small className="step-mode">{COURSE_STATES[v.state]}{v.state !== 'planned' && `, ${sessionsText(v)}`}</small>
                <small>{v.state === 'completed' ? dayAndMonth(v.finish!) : v.state === 'paused' ? 'It goes on when you say' : v.start === null ? 'Without a day yet' : v.needsDay ? 'No free session near that day. Choose another moment' : `${dayAndMonth(v.start)} to about ${dayAndMonth(v.finish!)}${v.finish! < today ? ', still open' : ''}`}</small>
                {v.state !== 'completed' && <small>{v.milestone.course.units.map((u) => u.title).join(', ') || (isProject(v) ? 'Project' : 'Course still to choose')}</small>}
                {v.milestone.group && <small>{v.milestone.group}</small>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="actions">
        {courses.length > SHOWN && <button className="light" onClick={() => setShowsAll(!showsAll)}>{showsAll ? 'Show fewer' : `Show all ${courses.length}`}</button>}
        <button className="light" onClick={onAdd}>Add a course or project</button>
      </div>
    </section>
  )
}

type Props = {
  goal: AnnualGoal
  map: Roadmap | undefined
  view: CourseView | null // null adds one
  weeklyGoals: Goal[]
  today: IsoDate
  onClose: () => void
  onSave: (goal: AnnualGoal) => Promise<string | null>
  onOpenGoal?: () => void
}

/** One course: what you chose, its two days, and where it stands. Its sessions never finish it. */
export function CourseSheet({ goal, map, view, weeklyGoals, today, onClose, onSave, onOpenGoal }: Props) {
  const [why, setWhy] = useState('')
  const [problem, setProblem] = useState('')
  const m = view?.milestone
  const course = m?.course
  const [kind, setKind] = useState(course?.kind ?? 'course')
  const [units, setUnits] = useState<Unit[]>(course?.units.length ? course.units : [NO_UNIT])
  const change = (at: number, next: Partial<Unit>) => setUnits(units.map((u, i) => (i === at ? { ...u, ...next } : u)))
  const others = goal.milestones.filter((x) => x.id !== m?.id && ((x.course === null && x.doneOn === null) || x.id === course?.helps))
  const isDone = view?.state === 'completed'
  const replace = (next: Milestone): AnnualGoal => ({ ...goal, milestones: goal.milestones.map((x) => (x.id === next.id ? next : x)) })
  async function act(next: () => AnnualGoal) {
    try { setProblem(await onSave(next()) ?? '') } catch (cause) { setProblem(messageOf(cause)) }
  }
  const links = weeklyGoals.filter(takesLinks)
  return (
    <Dialog
      title={m ? m.title : 'New course or project'}
      onClose={onClose}
      danger={!m ? undefined : isDone ? { label: 'Not completed', confirm: 'Open it again?', run: () => onSave(replace(reopen(m, why, nowInstant()))) } : { label: 'I completed it', confirm: 'Completed today?', isGood: true, run: () => onSave(replace(reach(m, today, why, nowInstant(), today))) }}
      onSubmit={async (form) => {
        const { text, textOrNull, numberOrNull } = readForm(form)
        const input: CourseInput = { title: text('title'), kind, units, note: text('note'), group: text('group'), helps: textOrNull('helps'), next: text('next'), startOn: course?.startedOn ? course.startOn : textOrNull('startOn'), targetOn: textOrNull('targetOn'), sessions: numberOrNull('sessions') ?? 0, goalId: textOrNull('goal') }
        return onSave(m ? editCourse(goal, m.id, input) : { ...goal, milestones: [...goal.milestones, createCourse(input)] })
      }}
    >
      {onOpenGoal && <p className="deadline-of">{kind === 'project' ? 'Project' : 'Course'} of <button type="button" className="link" onClick={onOpenGoal}>{goal.title}</button></p>}
      {view && map && (
        <div className="how-checked">
          <p role="status">{describeCourse(view, today)}</p>
          <Units view={view} />
          <div className="actions">
            {view.state === 'planned' && <button type="button" className="small" onClick={() => void act(() => startCourse(map, m!.id, today))}>Start it today</button>}
            {view.state === 'active' && <button type="button" className="light" onClick={() => void act(() => pauseCourse(goal, view, today))}>Pause</button>}
            {view.state === 'paused' && <button type="button" className="small" onClick={() => void act(() => resumeCourse(map, view, today))}>Go on with it</button>}
          </div>
          {problem && <p role="alert" className="error">{problem}</p>}
        </div>
      )}
      <label>What it is about<input name="title" defaultValue={m?.title} maxLength={200} required autoComplete="off" /></label>
      <div className="switch two" role="group" aria-label="Kind">
        {(['course', 'project'] as const).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{k === 'course' ? 'Course' : 'Project'}</button>)}
      </div>
      {units.map((u, i) => {
        const nth = i === 0 ? '' : ` ${i + 1}`
        return (
          <div key={i} className="course-unit">
            <label>{kind === 'project' ? 'What it uses' : 'Course or unit'}{nth}<input value={u.title} onChange={(e) => change(i, { title: e.target.value })} maxLength={200} placeholder={kind === 'project' ? 'Nothing else' : 'Still to choose'} autoComplete="off" /></label>
            <label>Link{nth} (optional)<input type="url" value={u.url} onChange={(e) => change(i, { url: e.target.value })} maxLength={500} placeholder="https://" autoComplete="off" /></label>
            {u.title !== '' && kind === 'course' && <label className="tick"><input type="checkbox" checked={u.doneOn !== null} onChange={(e) => change(i, { doneOn: e.target.checked ? today : null })} />I completed “{u.title}”{u.doneOn && `, ${dayAndMonth(u.doneOn)}`}</label>}
          </div>
        )
      })}
      {units.length < MOST_UNITS && <button type="button" className="light" onClick={() => setUnits([...units, NO_UNIT])}>Add another link</button>}
      <label>{kind === 'project' ? 'What it must give' : 'What to keep in mind'} (optional)<textarea name="note" rows={2} maxLength={500} defaultValue={m?.note} /></label>
      <label>Next lesson or action (optional)<input name="next" defaultValue={course?.next} maxLength={500} autoComplete="off" /></label>
      <div className="row" key={`${view?.state} ${m?.targetOn}`}>
        {!course?.startedOn && <label>Begins about<input name="startOn" type="date" defaultValue={course?.startOn ?? ''} /></label>}
        <label>Review about<input name="targetOn" type="date" defaultValue={m?.targetOn ?? ''} /></label>
      </div>
      <label>Sessions it asks for<input name="sessions" type="number" inputMode="numeric" min={1} max={30} defaultValue={course?.sessions ?? DEFAULT_SESSIONS} required /></label>
      <p className="hint">One a week, in its own routine. The week after them stays free, and is offered only if one did not happen. {view && leftOf(view) === 0 && !isDone ? 'They are all done, so say when the course is finished. ' : ''}These days are estimates: the courses after it wait for this one.</p>
      {(links.length > 0 || course?.goalId) && (
        <label>Its time counts for this weekly goal
          <select name="goal" defaultValue={course?.goalId ?? ''}><option value="">None</option>{links.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}{course?.goalId && !links.some((g) => g.id === course.goalId) && <option value={course.goalId}>A goal that ended</option>}</select>
        </label>
      )}
      <label>Skill it builds (optional)<input name="group" defaultValue={m?.group} maxLength={100} autoComplete="off" placeholder="Such as Data analysis" /></label>
      {others.length > 0 && (
        <label>Milestone it prepares
          <select name="helps" defaultValue={others.some((x) => x.id === course?.helps) ? course!.helps! : ''}><option value="">None</option>{others.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select>
        </label>
      )}
      {m && <label>{isDone ? 'Why you change it (optional)' : 'What shows that you completed it (optional)'}<textarea rows={2} maxLength={500} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={isDone ? undefined : kind === 'project' ? 'A public link, a demo, a document' : 'A project, notes, a certificate'} /></label>}
    </Dialog>
  )
}
