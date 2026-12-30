import type { AnnualGoal } from '../domain/annualGoal'
import { coursesOf, roadmapOf, type Roadmap } from '../domain/course'
import { addDays, type IsoDate } from '../domain/dates'
import { loadDays } from './loadDays'
import type { Repository } from './Repository'

/** The courses of each goal that has any. They need every session since the first one began, whatever days the screen shows. */
export async function loadRoadmaps(repository: Repository, goals: AnnualGoal[], today: IsoDate): Promise<Roadmap[]> {
  const own = goals.filter((g) => coursesOf(g).length > 0)
  if (own.length === 0) return []
  const dates = own.flatMap(coursesOf).flatMap(({ course, targetOn }) => [course.startedOn, course.startOn, targetOn]).filter((d) => d !== null).concat(today).sort()
  const { stored, routines, days } = await loadDays(repository, dates[0]!, addDays(dates.at(-1)!, 70))
  return own.map((goal) => roadmapOf(goal, routines, stored, days, today))
}
