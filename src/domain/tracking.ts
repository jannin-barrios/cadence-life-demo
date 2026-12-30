/** What is worth writing down after each kind of activity, besides how long it took. Everything is optional. */
export const LOG_FIELDS = {
  distance: { label: 'Distance, km', kind: 'number', max: 500, step: 0.01 },
  effort: { label: 'How hard it felt, 1 to 10', kind: 'number', max: 10, step: 1 },
  mainDistance: { label: 'Main part, km', kind: 'number', max: 500, step: 0.01 },
  mainMinutes: { label: 'Main part, minutes', kind: 'number', max: 1440, step: 0.5 },
  race: { label: 'Official time', kind: 'number', max: 172800, step: 1 }, // seconds
  pain: { label: 'Pain or discomfort', kind: 'choice', options: { none: 'None', mild: 'A little', strong: 'It made me change or stop' } },
  painNote: { label: 'Where, and what it felt like', kind: 'text' },
  intervals: { label: 'Running and walking, as you did it', kind: 'text' },
  litres: { label: 'Water, litres', kind: 'number', max: 20, step: 0.1 },
  topic: { label: 'Topic', kind: 'text' },
  evidence: { label: 'What shows that you learned it', kind: 'text' },
  technique: { label: 'Technique you practised', kind: 'text' },
  project: { label: 'Project', kind: 'text' },
  result: { label: 'What you finished', kind: 'text' },
  note: { label: 'Notes', kind: 'text' },
} as const
export type LogField = keyof typeof LOG_FIELDS
export type NumberField = 'distance' | 'effort' | 'litres' | 'mainDistance' | 'mainMinutes' | 'race'
export type Pain = keyof typeof LOG_FIELDS.pain.options

/** The facts of one session. A field that is missing was not written down: it is never zero and never guessed. */
export type ActivityLog = { [Field in LogField]?: Field extends NumberField ? number : Field extends 'pain' ? Pain : string }

export const TRACKING = {
  simple: { name: 'Only time and notes', fields: ['note'] },
  run: { name: 'Run, swim or ski: distance and effort', fields: ['distance', 'effort', 'note'] },
  study: { name: 'Study: topic', fields: ['topic', 'note'] },
  course: { name: 'Course: topic and what you learned', fields: ['topic', 'evidence', 'note'] },
  class: { name: 'Class or training: technique', fields: ['technique', 'effort', 'note'] },
  work: { name: 'Work: project and result', fields: ['project', 'result', 'note'] },
  water: { name: 'Water: litres', fields: ['litres', 'note'] },
} as const satisfies Record<string, { name: string; fields: LogField[] }>
export type Tracking = keyof typeof TRACKING
/** After a session of exercise it is also worth saying how it felt, because the next one depends on it. */
export const RUN_FIELDS: readonly LogField[] = ['distance', 'effort', 'mainDistance', 'mainMinutes', 'intervals', 'pain', 'painNote', 'note']
export const CIRCUIT_FIELDS: readonly LogField[] = ['effort', 'pain', 'painNote', 'note']
export const LESSON_FIELDS: readonly LogField[] = ['technique', 'effort', 'pain', 'painNote', 'note']

export const LONGEST_TEXT = 1000

export function cleanLog(log: ActivityLog): ActivityLog {
  const clean: Record<string, string | number> = {}
  for (const [name, value] of Object.entries(log)) {
    const field = LOG_FIELDS[name as LogField]
    if (field === undefined || value === undefined) continue
    if (field.kind === 'number') {
      if (typeof value !== 'number' || !(value > 0) || value > field.max) throw new Error(`${field.label}: write a number above 0, up to ${field.max}.`)
      if (name === 'effort' && !Number.isInteger(value)) throw new Error('How hard it felt goes from 1 to 10.')
      clean[name] = value
    } else if (field.kind === 'choice') {
      if (!Object.hasOwn(field.options, value)) throw new Error(`${field.label}: choose one of the answers.`)
      clean[name] = value
    } else {
      const text = String(value).trim()
      if (text.length > LONGEST_TEXT) throw new Error(`${field.label}: that is too long.`)
      if (text !== '') clean[name] = text
    }
  }
  return clean
}

/** "5.2 km, effort 6 of 10, Subjunctive" */
export function describeLog(log: ActivityLog): string {
  return [
    log.distance !== undefined && `${log.distance} km`, log.effort !== undefined && `effort ${log.effort} of 10`, log.litres !== undefined && `${log.litres} l`,
    log.pain === 'none' ? 'no pain' : log.pain === 'mild' ? 'some discomfort' : log.pain === 'strong' && 'pain', log.painNote, log.intervals,
    log.topic, log.technique, log.project, log.result, log.evidence, log.note,
  ].filter(Boolean).join(', ')
}
