/**
 * Which saved state of a record this is, as `id@revision`. Storage writes it when it reads the record, and refuses to save over a newer state.
 * It names its record, so a copy with another id counts as new. It is never part of a backup.
 */
export type Stamped = { stamp?: string }

export const stampFor = (key: string, revision: string | number) => `${key}@${revision}`
/** The revision that was read, or null for a record that was never saved. */
export const revisionOf = (key: string, { stamp }: Stamped): string | null => (stamp?.startsWith(`${key}@`) ? stamp.slice(key.length + 1) : null)

/**
 * Whether one record was saved after another. Storage counts its changes with one counter for everything, so this is certain, also between devices.
 * A record without a number is on its way to storage: it has just been written.
 */
export function savedAfter(one: Stamped & { id: string }, other: Stamped & { id: string }): boolean {
  const [a, b] = [one, other].map((record) => { const revision = revisionOf(record.id, record); return revision === null ? Infinity : Number(revision) })
  return a! > b!
}

/** The same content, whatever its stamp and the order of its fields. */
export const isSame = (a: unknown, b: unknown) => plain(a) === plain(b)
const plain = (value: unknown) => JSON.stringify(value, (key, v: unknown) =>
  key === 'stamp' ? undefined : typeof v === 'object' && v !== null && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v)
