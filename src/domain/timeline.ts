import type { Activity } from './activity'
import type { IsoTime } from './dates'

export const minuteOf = (time: IsoTime) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** An activity without a duration still needs a height you can see and tap. It changes the drawing only. */
const SHORTEST = 30
const MINUTES_IN_A_DAY = 24 * 60

/** Where something goes in a day's column. Things at the same time share the width: lane 0 of 2, lane 1 of 2. */
type Place = { from: number; to: number; lane: number; lanes: number }
export type Slot = Place & { activity: Activity }

const tall = (from: number, minutes: number) => {
  const start = Math.min(from, MINUTES_IN_A_DAY - SHORTEST)
  return { from: start, to: Math.min(start + Math.max(SHORTEST, minutes), MINUTES_IN_A_DAY), lane: 0, lanes: 1 }
}
export const placeInDay = (activities: Activity[]): Slot[] => shareWidth(slotsOf(activities))

const slotsOf = (activities: Activity[]): Slot[] =>
  activities
    .filter((a) => a.plannedStart !== null)
    .map((activity) => ({ activity, ...tall(minuteOf(activity.plannedStart!), activity.plannedMinutes ?? activity.actualMinutes ?? 0) }))

function shareWidth<Item extends Place>(items: Item[]): Item[] {
  const slots = items.sort((a, b) => a.from - b.from || b.to - a.to)

  // A group is a run of activities that touch each other. Only they need to share the width.
  let group: Item[] = []
  let groupEnds = 0
  const share = () => {
    const lanes = Math.max(0, ...group.map((slot) => slot.lane)) + 1
    for (const slot of group) slot.lanes = lanes
  }
  for (const slot of slots) {
    if (slot.from >= groupEnds) {
      share()
      group = []
    }
    const taken = new Set(group.filter((other) => other.to > slot.from).map((other) => other.lane))
    while (taken.has(slot.lane)) slot.lane++
    group.push(slot)
    groupEnds = Math.max(groupEnds, slot.to)
  }
  share()
  return slots
}

/** Where something lands when you drag it: on a quarter of an hour, and whole inside the hours you see. All in minutes. */
export const QUARTER = 15
export function landing(from: number, moved: number, length: number, { first, last }: { first: number; last: number }): number {
  const snapped = Math.round((from + moved) / QUARTER) * QUARTER
  const latest = Math.floor((last * 60 - Math.max(QUARTER, length)) / QUARTER) * QUARTER
  return Math.max(first * 60, Math.min(snapped, latest))
}

/** The whole hours a week needs: a normal day, or one hour more than the earliest and the latest thing, so there is room to move them. */
export function hoursShown(slots: Pick<Place, 'from' | 'to'>[]): { first: number; last: number } {
  return {
    first: Math.max(0, Math.min(7, ...slots.map((slot) => Math.floor(slot.from / 60) - 1))),
    last: Math.min(24, Math.max(22, ...slots.map((slot) => Math.ceil(slot.to / 60) + 1))),
  }
}
