import { isSuggested, type Activity } from './activity'
import type { CourseDate } from './course'
import { weekOf, type IsoDate, type IsoTime } from './dates'
import { checkOf, isStillAll, type DayCheck, type MainMeal } from './dayCheck'
import { toTime } from './days'
import type { Deadline } from './deadline'
import type { FoodEntry, PlannedMeal } from './food/meals'
import type { Transaction } from './money'
import type { ReadingDate } from './readingPlan'
import type { Due } from './scheduled'
import { minuteOf } from './timeline'
import type { Level } from './water'

/** The parts of the list, in the order in which they matter. */
export const GROUPS = {
  money: 'Money to confirm', day: 'Planned for the day', food: 'Food and spending', dates: 'Dates and reminders', week: 'Any day this week',
} as const
export type Group = keyof typeof GROUPS

/**
 * What one line is about, and where it is written down. Every line is read from the record it belongs to, and that record alone says whether it is settled:
 *  - due: a real transaction points at that due date, or you moved it or skipped it.
 *  - activity: you said how it went.
 *  - meal: something was logged as eaten in it, or you said that you did not eat it. A planned meal proves nothing.
 *  - spending: you looked at the day, and no expense of it was written or changed after that. An expense does not say that it was all of them, and none does not say that there were none.
 *  - water: what you wrote down on Home reached the target of the day. Nobody ticks it.
 *  - deadline, course: you said it in the goal. A day that passes says nothing.
 *  - book: it is an estimate, so it never asks for anything. It only takes you to the book.
 */
export type About =
  | { kind: 'due'; due: Due }
  | { kind: 'paid'; transaction: Transaction }
  | { kind: 'activity'; activity: Activity }
  | { kind: 'meal'; slot: MainMeal; planned: PlannedMeal[]; eaten: FoodEntry[]; check: DayCheck | null }
  /** `check` without being settled = something changed after you looked. */
  | { kind: 'spending'; expenses: Transaction[]; check: DayCheck | null }
  | { kind: 'water'; level: Level }
  | { kind: 'deadline'; deadline: Deadline }
  | { kind: 'course'; course: CourseDate }
  | { kind: 'book'; reading: ReadingDate }
export type Item = About & {
  id: string
  group: Group
  isSettled: boolean
  /** Its hour has not come yet today, or it is still going on, so there is nothing to say about it. */
  isLater: boolean
  /** It is there if you want it, and nothing counts it as missing. */
  isOptional: boolean
  /** When it is, or from when it can be said. */
  at: IsoTime | null
}

/** From when it makes sense to ask on the day itself. A day that is over asks for everything. */
const ASK_FROM: Record<MainMeal | 'spending', IsoTime | null> = { breakfast: null, lunch: '12:00', dinner: '19:00', spending: '18:00' }
const MEALS = ['breakfast', 'lunch', 'dinner'] as const satisfies readonly MainMeal[]

export type Sources = {
  day: IsoDate
  today: IsoDate
  now: IsoTime
  activities: Activity[]
  tasks: Activity[]
  dues: Due[]
  /** Every transaction that confirms something scheduled. */
  paid: Transaction[]
  transactions: Transaction[]
  plannedMeals: PlannedMeal[]
  foodLog: FoodEntry[]
  checks: DayCheck[]
  /** null = you did not follow it yet on that day. */
  water: Level | null
  deadlines: Deadline[]
  courses: CourseDate[]
  readings: ReadingDate[]
}

/** Everything that a day still asks you to confirm, and what is already settled. It is worked out each time and stored nowhere. A day that has not come asks for nothing. */
export function checklistOf({ day, today, now, activities, tasks, dues, paid, transactions, plannedMeals, foodLog, checks, water, deadlines, courses, readings }: Sources): Item[] {
  if (day > today) return []
  const isToday = day === today
  const waits = (at: IsoTime | null) => isToday && at !== null && at > now
  const endOf = ({ plannedStart: start, plannedMinutes }: Activity) => (start === null ? null : toTime(Math.min(minuteOf(start) + (plannedMinutes ?? 0), 24 * 60 - 1)))
  const item = (about: About, id: string, group: Group, isSettled: boolean, more: Partial<Pick<Item, 'isOptional' | 'at'>> = {}, from = more.at ?? null): Item => {
    const at = more.at ?? null
    return { ...about, id, group, isSettled, isOptional: more.isOptional ?? false, at, isLater: !isSettled && waits(from) }
  }

  // What is late waits in today until you settle it. Another day shows only what was due on it.
  const toConfirm = dues.filter((due) => (isToday ? due.date <= today : due.date === day))
  const confirmed = paid.filter((t) => t.date === day || t.scheduledFor === day)

  // A class gives a school day its hours and asks for nothing. A suggested time is still a question of its own. A moved activity is on its new day.
  const ofDay = activities.filter((a) => a.plannedDate === day && a.status !== 'rescheduled' && a.commitment !== 'class' && !isSuggested(a))
  const week = weekOf(day)
  // Once a week, wherever you look from. The others are of a week that is over.
  const ofWeek = isToday ? tasks.filter((a) => week.includes(a.plannedDate) && a.status !== 'rescheduled' && !ofDay.some((other) => other.id === a.id)) : []

  const entries = foodLog.filter((e) => e.date === day)
  const expenses = transactions.filter((t) => t.kind === 'expense' && t.date === day)
  const reviewed = checkOf(checks, day, 'spending')

  const items = [
    ...toConfirm.map((due) => item({ kind: 'due', due }, `due ${due.payment.id} ${due.forDate ?? due.date}`, 'money', false)),
    ...confirmed.map((transaction) => item({ kind: 'paid', transaction }, `paid ${transaction.id}`, 'money', true)),
    ...ofDay.map((activity) => {
      const isReminder = activity.plannedStart === null && activity.plannedMinutes === null
      return item({ kind: 'activity', activity }, activity.id, isReminder ? 'dates' : 'day', activity.status !== 'open', { at: activity.plannedStart, isOptional: activity.optional }, endOf(activity))
    }),
    ...MEALS.map((slot) => {
      const eaten = entries.filter((e) => e.slot === slot)
      const planned = plannedMeals.filter((m) => m.date === day && m.slot === slot && !foodLog.some((e) => e.mealId === m.id))
      const check = checkOf(checks, day, slot)
      return item({ kind: 'meal', slot, planned, eaten, check }, `${day} ${slot}`, 'food', eaten.length > 0 || check !== null, { at: ASK_FROM[slot] })
    }),
    // A day that is over and did not reach it is left in peace.
    ...(water ? [item({ kind: 'water', level: water }, `${day} water`, 'food', water.isReached, { isOptional: !isToday })] : []),
    item({ kind: 'spending', expenses, check: reviewed }, `${day} spending`, 'food', reviewed !== null && isStillAll(reviewed, expenses), { at: ASK_FROM.spending }),
    ...deadlines.filter((d) => d.date === day || (d.state === 'reached' && d.milestone.doneOn === day))
      .map((deadline) => item({ kind: 'deadline', deadline }, deadline.milestone.id, 'dates', deadline.state === 'reached' || deadline.state === 'notDone')),
    ...courses.filter((c) => c.kind === 'finish' && c.date === day).map((course) => item({ kind: 'course', course }, course.id, 'dates', course.state === 'reached')),
    ...readings.filter((r) => r.date === day).map((reading) => item({ kind: 'book', reading }, reading.id, 'dates', reading.isReached, { isOptional: true })),
    ...ofWeek.map((activity) => item({ kind: 'activity', activity }, activity.id, 'week', activity.status !== 'open', { isOptional: activity.optional })),
  ]
  const order = Object.keys(GROUPS)
  // Meals and spending keep the order of the day, which is the one they are written in.
  return items.map((it, i) => ({ it, i })).sort((a, b) =>
    order.indexOf(a.it.group) - order.indexOf(b.it.group) || Number(a.it.isOptional) - Number(b.it.isOptional) ||
    (a.it.group === 'day' ? (a.it.at ?? '').localeCompare(b.it.at ?? '') : 0) || a.i - b.i).map(({ it }) => it)
}

/** What asks for an answer now. What has its hour later, what is optional and what any day of the week can do are said apart. */
export const isPending = (it: Item) => !it.isSettled && !it.isLater && !it.isOptional && it.group !== 'week'
export const isForLater = (it: Item) => !it.isSettled && it.isLater
export const isOpenNow = (it: Item) => !it.isSettled && !it.isLater
/** What the day left without an answer, however late it is. */
export const leftOver = (items: Item[]) => items.filter((it) => !it.isSettled && !it.isOptional).length

/** Earlier days whose spending you had reviewed, and that changed after it. The latest comes first. */
export const reopenedDays = (checks: DayCheck[], transactions: Transaction[], before: IsoDate): IsoDate[] =>
  checks.filter((c) => c.what === 'spending' && c.date < before && !isStillAll(c, transactions.filter((t) => t.kind === 'expense' && t.date === c.date))).map((c) => c.date).sort().reverse()
