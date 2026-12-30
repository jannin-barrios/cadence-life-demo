import type { Activity, Category } from './activity'
import type { IsoDate } from './dates'

export type DayOfArea = {
  date: IsoDate
  minutes: number // logged, never taken from the plan
  untimed: number // done, without a duration
  open: number // still planned
}

/** One area of life, day by day. Moved activities count on their new day only. */
export function areaByDay(activities: Activity[], category: Category, week: IsoDate[]): DayOfArea[] {
  return week.map((date) => {
    const ofDay = activities.filter((a) => a.category === category && a.plannedDate === date)
    const done = ofDay.filter((a) => a.status === 'completed')
    return {
      date,
      minutes: done.reduce((sum, a) => sum + (a.actualMinutes ?? 0), 0),
      untimed: done.filter((a) => a.actualMinutes === null).length,
      open: ofDay.filter((a) => a.status === 'open').length,
    }
  })
}
