import type { Activity } from '../activity'
import { exerciseOf } from '../exercise'
import type { Routine } from '../routine'

const USUAL_KM = 10 // before your own runs say what is usual
const MUCH_LONGER = 2 // times your longest one
const ALIKE = 0.05 // two watches never agree exactly

const dayOf = (a: Activity) => a.completedOn ?? a.plannedDate

/**
 * What looks like a slip in a run you are about to save: one much longer than any other, such as 52 for 5.2, or the same one written twice.
 * It is a question and never a refusal. null = nothing to ask. `before` = the same run as it was, because what you already accepted is not asked again.
 */
export function doubtAbout(run: Activity, before: Activity | null, activities: Activity[], routines: Routine[]): string | null {
  const km = run.log.distance
  const isRun = (a: Activity) => a.status === 'completed' && a.log.distance !== undefined && exerciseOf(a, routines) === 'running'
  if (km === undefined || !isRun(run)) return null
  if (before && isRun(before) && before.log.distance === km && dayOf(before) === dayOf(run)) return null
  const others = activities.filter((a) => a.id !== run.id && isRun(a))
  const twin = others.find((a) => dayOf(a) === dayOf(run) && Math.abs(a.log.distance! - km) <= km * ALIKE)
  if (twin) return `You already have ${twin.title} on that day, with ${twin.log.distance} km. If this is another run, save it again.`
  // An official time was measured by somebody else.
  if (run.log.race === undefined && km > Math.max(USUAL_KM, MUCH_LONGER * Math.max(0, ...others.map((a) => a.log.distance!)))) return `${km} km is much longer than your other runs. If it is right, save it again.`
  return null
}
