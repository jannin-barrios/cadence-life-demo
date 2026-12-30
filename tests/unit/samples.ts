import type { RoutineInput } from '../../src/domain/routine'

/** A routine with nothing special, for the tests to change. */
export const routineInput: RoutineInput = {
  title: 'Easy run', category: 'movement', note: '', weekdays: [2], everyWeeks: 1, everyDays: null, monthWeek: null, start: '07:00', latest: null, minutes: 30,
  startsOn: '2027-01-01', endsOn: null, modes: ['work', 'school'], annualGoalIds: [], goalId: null, priority: 'normal', remindMinutes: null, placeId: null, tracking: 'run', variants: {}, commitment: 'flexible',
}
