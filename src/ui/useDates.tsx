import { useState, type ReactNode } from 'react'
import type { Repository } from '../data/Repository'
import { undoMilestone } from '../data/takeBack'
import type { AnnualGoal } from '../domain/annualGoal'
import { courseDates, type CourseDate } from '../domain/course'
import { nowInstant, type IsoDate } from '../domain/dates'
import { deadlinesOf, missDeadline, reachDeadline, type Deadline } from '../domain/deadline'
import { linksOf } from '../domain/links'
import type { ReadingDate } from '../domain/readingPlan'
import { DeadlineSheet, flagOfCourse, flagOfDeadline, flagOfReading, type Flag } from './Deadlines'
import { CourseSheet } from './goals/Courses'
import { useReadingDates } from './reading/useReading'
import { offerUndo } from './undo'
import type { Change } from './useCheck'
import { withGoal, type Plan } from './usePlan'

type Props = { repository: Repository; plan: Plan | null; today: IsoDate; change: Change<Plan>; onOpenGoal: (goalId: string) => void; onOpenBook: (bookId: string) => void }
export type Dates = {
  deadlines: Deadline[]; courses: CourseDate[]; readings: ReadingDate[]; flags: Flag[]
  /** Opens the milestone or the course of a date. */
  open: (milestoneId: string) => void
  reach: (deadline: Deadline) => Promise<string | null>
  miss: (deadline: Deadline) => Promise<string | null>
  /** The sheet that is open, if there is one. */
  sheets: ReactNode
}

/** The dates of your milestones, courses and books, for every screen that shows a day. What you answer changes the goal itself. */
export function useDates({ repository, plan, today, change, onOpenGoal, onOpenBook }: Props): Dates {
  const [openId, setOpenId] = useState<string | null>(null) // the id of the milestone
  const readings = useReadingDates(repository, today) ?? []
  const deadlines = deadlinesOf(plan?.annualGoals ?? [], today)
  const courses = courseDates(plan?.roadmaps ?? [], today)

  const save = (goal: AnnualGoal) => change(() => repository.save({ annualGoals: [goal] }))
  const undo = (d: Deadline) => undoMilestone(repository, d.goal.id, d.milestone.id, nowInstant)
  const reach = (d: Deadline) => {
    const goal = reachDeadline(d, today, nowInstant(), today)
    return change(async () => { await repository.save({ annualGoals: [goal] }); offerUndo(`Done: ${d.milestone.title}`, undo(d)) }, undefined, withGoal(goal))
  }
  const miss = (d: Deadline) => { const goal = missDeadline(d, nowInstant()); return change(() => repository.save({ annualGoals: [goal] }), undefined, withGoal(goal)) }

  const flags = [
    ...deadlines.map((d): Flag => ({
      ...flagOfDeadline(d, () => setOpenId(d.milestone.id)),
      // Its records have a say in one with a rule, so that one is confirmed in its goal.
      ...(d.milestone.rule !== null ? {} : d.state === 'reached' ? { onUndo: () => change(undo(d)) } : { onDone: () => reach(d) }),
    })),
    ...courses.map((d) => flagOfCourse(d, () => setOpenId(d.view.milestone.id))),
    ...readings.map((d) => flagOfReading(d, () => onOpenBook(d.book.id))),
  ]
  const deadline = deadlines.find((d) => d.milestone.id === openId)
  const map = plan?.roadmaps.find((r) => r.courses.some((v) => v.milestone.id === openId))
  const close = () => setOpenId(null)
  const sheets = (
    <>
      {map && <CourseSheet goal={map.goal} map={map} view={map.courses.find((v) => v.milestone.id === openId)!} weeklyGoals={plan!.goals} today={today} onClose={close} onSave={save} onOpenGoal={() => onOpenGoal(map.goal.id)} />}
      {deadline && <DeadlineSheet {...{ deadline, today }} workedOn={plan ? linksOf(deadline.goal, deadline.milestone, { ...plan, library: null }, today).series.map((s) => s.current.title) : []} onClose={close} onSave={save} onOpenGoal={() => onOpenGoal(deadline.goal.id)} />}
    </>
  )
  return { deadlines, courses, readings, flags, open: setOpenId, reach, miss, sheets }
}
