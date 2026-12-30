import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { Repository } from '../../data/Repository'
import { nextPosition, type AnnualGoal } from '../../domain/annualGoal'
import type { IsoDate } from '../../domain/dates'
import type { Milestone, Proof } from '../../domain/milestone'
import { photoOf } from '../food/useFood'
import { PocketDialogs, type PocketRequest } from '../Pockets'
import { Problem } from '../Problem'
import { everything, usePlan, useStored, yearAround } from '../usePlan'
import { AnnualGoalDialog } from './AnnualGoals'
import { GoalBoard, SHAPES, type Shape } from './GoalBoard'
import { GoalPanel } from './GoalPanel'
import { CourseSheet } from './Courses'
import { ImagesDialog } from './Images'
import { MilestoneDialog, MilestoneSheet, TripDialog } from './MilestoneDialogs'

type Props = { repository: Repository; top: ReactNode; today: IsoDate; /** The goal to open at once, from another screen. */ opened?: string | null }
/** What is open above the page of a goal. The milestone is looked up again each time, so it is never an old copy. */
type Above = { kind: 'milestone' | 'edit' | 'course'; id: string } | { kind: 'new' | 'newCourse' | 'trip' | 'images' | 'goal' } | { kind: 'pocket'; request: PocketRequest }

const SHAPE_KEY = 'cadence:goals-shape'
function rememberedShape(): Shape {
  try { return localStorage.getItem(SHAPE_KEY) === 'bingo' ? 'bingo' : 'board' } catch { return 'board' }
}

export function GoalsView({ repository, top, today, opened = null }: Props) {
  const thisYear = Number(today.slice(0, 4))
  const [chosen, setChosen] = useState<number | null>(null)
  const [shape, setShape] = useState(rememberedShape)
  const [openId, setOpenId] = useState(opened)
  const [above, setAbove] = useState<Above | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [around, to] = yearAround(today)
  const start = `${chosen ?? thisYear}-01-01`
  const { data: plan, error, reload, change } = usePlan(repository, start < around ? start : around, to) // the whole year is read, because the evidence is all of it
  const { data: savings, error: savingsError, reload: reloadSavings } = useStored(useCallback(() => repository.savings(), [repository]))
  const { data: library, error: libraryError } = useStored(useCallback(() => repository.reading(), [repository]))
  const { data: water, error: waterError } = useStored(useCallback(() => repository.listWater(), [repository]))
  const proof = useMemo<Proof | null>(() => (plan && savings && library ? { activities: everything(plan), routines: plan.routines, goals: plan.goals, savings, library } : null), [plan, savings, library])

  const years = [...new Set(plan?.annualGoals.map((g) => g.year))]
  // This year, or the next one that has goals.
  const year = chosen ?? (years.includes(thisYear) ? thisYear : years.find((y) => y > thisYear) ?? thisYear)
  const goals = plan?.annualGoals.filter((g) => g.year === year) ?? []
  const goal = plan?.annualGoals.find((g) => g.id === openId)

  /** A change may touch a goal and a pocket, so both are read again. */
  const changeAll = async (action: () => Promise<void>) => {
    const problem = await change(action)
    await reloadSavings()
    return problem
  }
  const saveGoal = (changed: AnnualGoal) => change(() => repository.save({ annualGoals: [changed] }))
  const done = () => setAbove(null)

  const milestoneOf = (id: string): Milestone | undefined => goal?.milestones.find((m) => m.id === id)
  const roadmap = plan?.roadmaps.find((r) => r.goal.id === goal?.id)
  const milestone = above && 'id' in above ? milestoneOf(above.id) : undefined

  return (
    <div className="app goals-screen">
      <header>
        {top}
        <div className="heading">
          <h1>Goals</h1>
          <p>What you want from the year.</p>
        </div>
      </header>
      <main className="wide">
        <Problem message={error || savingsError || libraryError || waterError} onReload={() => { void reload(); void reloadSavings() }} />
        {!proof && !error && !savingsError && !libraryError && <p className="hint loading">Loading your goals…</p>}
        {proof && plan && (
          <section aria-label={`Goals ${year}`}>
            <div className="board-top">
              <h2 className="board-year">{year}</h2>
              <div className="switch shape" role="group" aria-label="How to show them">
                {(Object.keys(SHAPES) as Shape[]).map((key) => (
                  <button key={key} aria-pressed={key === shape} onClick={() => { setShape(key); try { localStorage.setItem(SHAPE_KEY, key) } catch { /* only until you leave */ } }}>{SHAPES[key]}</button>
                ))}
              </div>
              {years.length > 1 && <label className="board-years">Year<select value={year} onChange={(e) => setChosen(Number(e.target.value))}>{years.map((y) => <option key={y}>{y}</option>)}</select></label>}
            </div>
            {goals.length === 0 && <div className="panel empty"><h3>No goals for {year} yet</h3><p>Add what you want from the year, give it an image that makes you want it, and link the routines that help.</p></div>}
            <GoalBoard {...{ goals, shape, proof, today, repository }} onOpen={(g) => setOpenId(g.id)} />
          </section>
        )}
      </main>
      <button className="primary quick-add" onClick={() => setIsAdding(true)}>Add goal</button>

      {goal && plan && proof && (
        <GoalPanel
          key={goal.id} {...{ goal, repository, plan, proof, today }} water={goal.countsWater ? water : null}
          onClose={() => { setOpenId(null); setAbove(null) }}
          onMilestone={(m) => setAbove({ kind: 'milestone', id: m.id })}
          onEditMilestone={(m) => setAbove(m === 'new' ? { kind: 'new' } : { kind: 'edit', id: m.id })}
          onCourse={(id) => setAbove(id === null ? { kind: 'newCourse' } : { kind: 'course', id })}
          onTrip={() => setAbove({ kind: 'trip' })}
          onSave={(pocket) => setAbove({ kind: 'pocket', request: { kind: 'in', pocket } })}
          onPocket={(pocket) => setAbove({ kind: 'pocket', request: { kind: 'edit', pocket } })}
          onEdit={() => setAbove({ kind: 'goal' })}
          onImages={() => setAbove({ kind: 'images' })}
          onAchieved={(achievedOn) => void saveGoal({ ...goal, achievedOn })}
        />
      )}
      {/* These open above the page of the goal. They are beside it here, because closing one must not close the other. */}
      {goal && proof && above?.kind === 'milestone' && milestone && <MilestoneSheet key={milestone.id} {...{ goal, milestone, proof, today }} onClose={done} onSave={saveGoal} onEdit={() => setAbove({ kind: 'edit', id: milestone.id })} />}
      {goal && proof && (above?.kind === 'new' || (above?.kind === 'edit' && milestone)) && <MilestoneDialog goal={goal} milestone={milestone ?? null} proof={proof} today={today} onClose={done} onSave={saveGoal} />}
      {goal && plan && (above?.kind === 'newCourse' || (above?.kind === 'course' && milestone)) && <CourseSheet {...{ goal, today }} map={roadmap} view={roadmap?.courses.find((v) => v.milestone.id === milestone?.id) ?? null} weeklyGoals={plan.goals} onClose={done} onSave={saveGoal} />}
      {goal && proof && above?.kind === 'trip' && <TripDialog goal={goal} pockets={proof.savings!.pockets} onClose={done} onSave={(changed, pockets = []) => changeAll(() => repository.save({ annualGoals: [changed], pockets }))} />}
      {proof && above?.kind === 'pocket' && <PocketDialogs request={above.request} savings={proof.savings!} {...{ repository, today }} change={changeAll} onClose={done} />}
      {goal && above?.kind === 'images' && <ImagesDialog goal={goal} repository={repository} onClose={done} onSave={(changed, added, removed) => change(() => repository.save({ photos: added, annualGoals: [changed], remove: { photos: removed } }))} />}
      {(isAdding || (goal && above?.kind === 'goal')) && (
        <AnnualGoalDialog
          goal={isAdding ? 'new' : goal!}
          position={nextPosition(plan?.annualGoals ?? [])}
          today={today}
          onClose={() => { setIsAdding(false); done() }}
          // One goal follows your water, so choosing it here takes it from the other one of that year.
          onSave={(changed) => change(() => repository.save({ annualGoals: [changed, ...(changed.countsWater ? (plan?.annualGoals ?? []).filter((g) => g.id !== changed.id && g.year === changed.year && g.countsWater).map((g) => ({ ...g, countsWater: false })) : [])] }))}
          onDelete={(removed) => change(() => repository.save({ remove: { annualGoals: [removed], photos: removed.images.flatMap((i) => photoOf(i.photoId)) } }))}
        />
      )}
    </div>
  )
}
