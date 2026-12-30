import { useState, type CSSProperties } from 'react'
import type { Repository } from '../../data/Repository'
import type { AnnualGoal } from '../../domain/annualGoal'
import { nextSession } from '../../domain/consistency'
import { formatDate, weekOf, type IsoDate } from '../../domain/dates'
import { EXERCISES, isExercise } from '../../domain/exercise'
import { isLinked, linksOf } from '../../domain/links'
import { isOver, marksItself, sessionsFor, weeksOf, type Milestone, type Proof, type Rule } from '../../domain/milestone'
import type { Pocket } from '../../domain/savings'
import { daysReached, type WaterDay } from '../../domain/water'
import { describeLog } from '../../domain/tracking'
import { Icon } from '../Icon'
import { PocketFacts } from '../Pockets'
import '../routines/routines.css'
import type { Plan } from '../usePlan'
import { useSheet } from '../useSheet'
import { weekOfGoal } from '../weekOfGoal'
import { Branches, helpingOf } from './AnnualGoals'
import { CourseList } from './Courses'
import { Collage } from './Images'
import { adviceFor, dayAndMonth, describeProgress, nextOf, stepsOf, type Advice, type Step } from './standing'

const SHOWN = 3 // images, before you ask for the rest
const RECENT = 4 // sessions

type Props = {
  goal: AnnualGoal
  repository: Repository
  plan: Plan
  proof: Proof
  /** null = this goal does not follow it. */
  water: WaterDay[] | null
  today: IsoDate
  onClose: () => void
  onMilestone: (milestone: Milestone) => void
  onEditMilestone: (milestone: Milestone | 'new') => void
  onTrip: () => void
  onCourse: (id: string | null) => void // null adds one
  onSave: (pocket: Pocket) => void
  onPocket: (pocket: Pocket) => void
  onEdit: () => void
  onImages: () => void
  onAchieved: (on: IsoDate | null) => void
}

/** One goal, on its own: what you want, where you stand, and what is behind it. It shows only what this goal has. */
export function GoalPanel({ goal, repository, plan, proof, water, today, onClose, onMilestone, onEditMilestone, onTrip, onCourse, onSave, onPocket, onEdit, onImages, onAchieved }: Props) {
  const { sheet, leave } = useSheet(onClose)
  const [showsAll, setShowsAll] = useState(false)
  const steps = stepsOf(goal, proof)
  const helping = helpingOf(goal, plan.routines, today)
  const next = nextOf(steps, today)?.milestone.id
  const progress = describeProgress(goal, proof)
  const advice = adviceFor(goal, steps, helping.flatMap((s) => s.parts.map((r) => r.id)), proof, today)
  const recent = sessionsFor(goal, proof).slice(-RECENT).reverse()
  const plain = steps.filter((s) => s.milestone.course === null)
  const groups = [...new Set(plain.map((s) => s.milestone.group))]
  const pocketsOf = (list: Step[]) => {
    const ids = new Set(list.flatMap(({ milestone: { rule } }) => (rule?.kind === 'saved' && rule.pocketId !== null ? [rule.pocketId] : [])))
    return proof.savings?.pockets.filter((p) => ids.has(p.id)) ?? []
  }
  // A weekly goal shows here when you linked it, or when a routine that helps this one counts for it.
  const weekly = plan.goals.filter((g) => g.annualGoalIds.includes(goal.id) || helping.some(({ current: r }) => r.goalId === g.id || isExercise(r.exercise) && g.sessions?.exercises.includes(r.exercise)))
  const reached = water && daysReached(water, goal.year, today)
  const act = (advice: Advice) => {
    if (advice.act?.kind === 'milestone') (advice.act.milestone.course ? onCourse(advice.act.milestone.id) : onMilestone(advice.act.milestone))
    if (advice.act?.kind === 'edit') onEditMilestone(advice.act.milestone)
    if (advice.act?.kind === 'pocket') onPocket(advice.act.pocket)
    if (advice.act?.kind === 'achieve') onAchieved(today)
  }

  return (
    <dialog {...sheet} className="goal-panel">
      <div className="goal-page">
        <button className="round close" aria-label="Close" onClick={() => void leave()}><Icon name="close" /></button>
        {goal.images.length > 0 && <Collage goal={goal} images={showsAll ? goal.images : goal.images.slice(0, SHOWN)} repository={repository} />}
        <div className="goal-title">
          <h2 id="dialog-title">{goal.title}</h2>
          {goal.note && <p>{goal.note}</p>}
          <p className="goal-when">{goal.achievedOn ? `Achieved on ${dayAndMonth(goal.achievedOn)}` : `By 31 December ${goal.year}`}{progress && <span>{progress.text}</span>}</p>
          {progress !== null && progress.untimed > 0 && <p className="hint">{progress.untimed} done without a duration, so not counted.</p>}
        </div>

        {advice && (
          <div className="goal-next" role="group" aria-label="Next step">
            <p>{advice.text}</p>
            {advice.act && <button className="small" onClick={() => act(advice)}>{{ milestone: 'Look at it', edit: 'Set it up', pocket: 'Decide it', achieve: 'I achieved it' }[advice.act.kind]}</button>}
          </div>
        )}

        <Measures {...{ goal, steps, proof, today }} />
        {weekly.map((g) => { const w = weekOfGoal(g, plan, weekOf(today)); return <p key={g.id} className="goal-week"><strong>This week{(weekly.length > 1 || g.annualGoalIds.includes(goal.id)) && `, ${g.title}`}</strong><span>{w.text}</span></p> })}
        {reached && <p className="goal-week"><strong>Water</strong><span>Target reached on {reached.week === 1 ? '1 day' : `${reached.week} days`} this week, {reached.year} in {goal.year}</span></p>}

        {goal.measure === 'milestones' && (
          <section aria-label="Milestones">
            <h3>Milestones</h3>
            {groups.map((group) => {
              const mine = plain.filter((s) => s.milestone.group === group)
              return (
                <div key={group} className={group ? 'goal-group' : undefined} role={group ? 'group' : undefined} aria-label={group || undefined}>
                  {group && <h4>{group}</h4>}
                  {pocketsOf(mine).map((pocket) => (
                    <div key={pocket.id} className="goal-pocket">
                      {(pocket.name !== group || !group) && <strong>{pocket.name}</strong>}
                      <PocketFacts pocket={pocket} savings={proof.savings!} />
                      <div className="actions"><button className="small" onClick={() => onSave(pocket)}>Put aside<span className="visually-hidden"> for {pocket.name}</span></button><button className="light" onClick={() => onPocket(pocket)}>Budget and movements<span className="visually-hidden"> of {pocket.name}</span></button></div>
                    </div>
                  ))}
                  <ol className="steps">{mine.map((step) => <StepRow key={step.milestone.id} step={step} isNext={step.milestone.id === next} isPast={isOver(step.milestone, today)} today={today} inCalendar={inCalendar(goal, step.milestone, proof, today)} onOpen={() => onMilestone(step.milestone)} />)}</ol>
                </div>
              )
            })}
            <div className="actions">
              <button className="light" onClick={() => onEditMilestone('new')}>Add milestone</button>
              {(goal.category === 'personal' || goal.milestones.some((m) => m.rule?.kind === 'saved')) && <button className="light" onClick={onTrip}>Add a trip</button>}
            </div>
          </section>
        )}

        {goal.measure === 'milestones' && (plain.length < steps.length || goal.category === 'work' || goal.category === 'learning') && <CourseList map={plan.roadmaps.find((r) => r.goal.id === goal.id)} today={today} onOpen={onCourse} onAdd={() => onCourse(null)} />}

        <section aria-label="What helps">
          <h3>What helps</h3>
          {(helping.length > 0 || weekly.length === 0) && <Branches goal={goal} routines={plan.routines} activities={proof.activities} today={today} />}
          {helping.length === 0 && weekly.length > 0 && <p className="hint">{weekly.map((g) => g.title).join(', ')}, each week.</p>}
          {recent.length > 0 && (
            <ul className="goal-recent" aria-label="Recent activity">
              {recent.map((a) => <li key={a.id}><span>{a.title}{a.partial && ', in part'}<small>{describeLog(a.log)}</small></span><span>{dayAndMonth(a.completedOn ?? a.plannedDate)}</span></li>)}
            </ul>
          )}
        </section>

        <div className="actions goal-actions">
          {(goal.achievedOn !== null || advice?.act?.kind !== 'achieve') && <button className="light" onClick={() => onAchieved(goal.achievedOn ? null : today)}>{goal.achievedOn ? 'Not achieved yet' : 'I achieved it'}</button>}
          <button className="light" onClick={onImages}>{goal.images.length > 0 ? 'Arrange images' : 'Add images'}</button>
          {goal.images.length > SHOWN && <button className="light" onClick={() => setShowsAll(!showsAll)}>{showsAll ? 'Show fewer images' : `Show all ${goal.images.length} images`}</button>}
          <button className="light" onClick={onEdit}>Edit goal</button>
        </div>
      </div>
    </dialog>
  )
}

/** What it has in the calendar: the next session that feeds it, or its books. Its own day is written apart. '' = nothing to add. */
function inCalendar(goal: AnnualGoal, m: Milestone, proof: Proof, today: IsoDate): string {
  if (m.doneOn !== null || goal.achievedOn !== null) return ''
  const links = linksOf(goal, m, proof, today)
  if (!isLinked(links)) return 'Not in your calendar yet. Give it a day, or say where you work on it.'
  const next = nextSession(links.series.flatMap((s) => s.parts.map((r) => r.id)), proof.activities, today)
  if (next) return `In your calendar: ${next.title}, ${formatDate(next.plannedDate, { weekday: 'short', day: 'numeric', month: 'short' })}`
  if (links.series.length > 0) return `In your calendar: ${links.series.map((s) => s.current.title).join(', ')}`
  return links.hasBooks ? 'In your calendar: the days of your books' : ''
}

function StepRow({ inCalendar, step: { milestone, evidence, standing }, isNext, isPast, today, onOpen }: { step: Step; isNext: boolean; isPast: boolean; today: IsoDate; inCalendar: string; onOpen: () => void }) {
  const reachedBy = milestone.history.findLast((e) => e.what === 'reached' || e.what === 'reopened')?.by
  const about = standing === 'check' ? 'What proved it has changed. Have a look.'
    : milestone.doneOn ? `${dayAndMonth(milestone.doneOn)}${reachedBy === 'cadence' ? ', from your records' : ''}${milestone.rule?.kind === 'saved' && evidence && evidence.blocked === '' ? `. Now ${evidence.text}` : ''}`
    : standing === 'ready' ? 'Your records say yes. Waiting for you.'
    : evidence ? evidence.blocked || [evidence.text, ...(isPast ? ['Its weeks have passed'] : []), ...evidence.notes].join('. ') : milestone.note
  const day = milestone.targetOn && formatDate(milestone.targetOn, { day: 'numeric', month: 'long', year: 'numeric' })
  const aim = milestone.doneOn !== null || !day ? '' : milestone.targetOn! < today ? `${milestone.isOfficial ? 'Official deadline' : 'Target'} was ${day}. Choose another day when you want.` : `${milestone.isOfficial ? 'Official deadline' : 'Target'}: ${day}`
  const share = evidence && milestone.doneOn === null && evidence.blocked === '' && evidence.target > 1 ? Math.min(1, Math.max(0, evidence.done / evidence.target)) : null
  return (
    <li aria-label={milestone.title} className={`step ${standing === 'check' ? 'unproven' : standing}${isNext ? ' is-next' : ''}`} aria-current={isNext ? 'step' : undefined}>
      <button onClick={onOpen}>
        <i aria-hidden="true">{milestone.doneOn && <Icon name="check" />}</i>
        <span><span className="step-name">{milestone.title}{isNext && <em>Next</em>}</span>{milestone.doneOn === null && <small className="step-mode">{milestone.rule === null ? 'You confirm it' : marksItself(milestone) ? 'Automatic' : 'Checked, then you confirm'}</small>}{share !== null && <span className="step-meter" style={{ '--share': share } as CSSProperties} aria-hidden="true" />}{about && <small>{about}</small>}{aim && <small>{aim}</small>}{inCalendar && <small>{inCalendar}</small>}</span>
      </button>
    </li>
  )
}

/** The drawing that fits what this goal measures: a road for distances, a square for each week. Nothing when there is nothing to draw. */
function Measures({ goal, steps, proof, today }: { goal: AnnualGoal; steps: Step[]; proof: Proof; today: IsoDate }) {
  const distances = steps.flatMap((s) => (s.milestone.rule?.kind === 'distance' ? [{ ...s, rule: s.milestone.rule }] : []))
  const periods = steps.flatMap(({ milestone: { rule, title, doneOn } }) => (rule?.kind === 'weeks' && doneOn === null ? [{ rule, title }] : []))
  const period = periods.find(({ rule }) => rule.from <= today && today <= rule.to) ?? periods.find(({ rule }) => rule.from > today)
  return (
    <>
      {distances.length > 0 && <Road stops={distances.map(({ rule }) => rule)} longest={Math.max(...distances.map(({ evidence }) => evidence!.done))} />}
      {period && <Weeks title={period.title} rule={period.rule} weeks={weeksOf(goal, period.rule, proof)} today={today} />}
    </>
  )
}

function Road({ stops, longest }: { stops: Extract<Rule, { kind: 'distance' }>[]; longest: number }) {
  const end = Math.max(...stops.map((s) => s.km))
  return (
    <figure className="road">
      <figcaption><strong>{longest === 0 ? 'No distance yet' : `${longest} km`}</strong><span>{longest === 0 ? `Write the distance down after your ${EXERCISES[stops[0]!.exercise].toLowerCase()}.` : `your longest ${EXERCISES[stops[0]!.exercise].toLowerCase()} this year`}</span></figcaption>
      <div className="road-line" style={{ backgroundSize: `${Math.min(1, longest / end) * 100}% 100%` }}>
        {[...new Set(stops.map((s) => s.km))].sort((a, b) => a - b).map((km) => <span key={km} className={longest >= km ? 'passed' : undefined} style={{ left: `${(km / end) * 100}%` }}>{km}</span>)}
      </div>
    </figure>
  )
}

function Weeks({ title, rule, weeks, today }: { title: string; rule: Extract<Rule, { kind: 'weeks' }>; weeks: ReturnType<typeof weeksOf>; today: IsoDate }) {
  const reached = weeks.filter((w) => w.metOn !== null).length
  const monday = weekOf(today)[0]
  const now = weeks.find((w) => w.monday === monday)
  return (
    <figure className="weeks">
      <figcaption><strong>{reached} of {rule.weeks} {rule.weeks === 1 ? 'week' : 'weeks'}</strong><span>{title}{now && `. This week ${now.count} of ${rule.perWeek}`}</span></figcaption>
      <div aria-hidden="true">{weeks.map((w) => <i key={w.monday} className={`${w.metOn ? 'on' : ''}${w.monday === monday ? ' now' : ''}`} />)}</div>
    </figure>
  )
}
