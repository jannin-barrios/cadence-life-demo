/** The width of a full row, as a multiple of its height. The rows take turns, so the board has a rhythm and not a grid. */
const RHYTHM = [1.7, 2.7, 2.1]

/**
 * Splits shapes, in their order, into rows where every image is shown whole. Returns the places in the list, row by row.
 * It looks at every way to split them and keeps the one closest to the rhythm.
 */
export function rowsOf(shapes: number[]): number[][] {
  const best: { cost: number; rows: number[][] }[][] = [RHYTHM.map(() => ({ cost: 0, rows: [] }))]
  for (let end = 1; end <= shapes.length; end++) {
    best[end] = RHYTHM.map((_, turn) => {
      // `turn` is the turn of the row that comes next, so this last row has the one before it.
      const before = (turn + RHYTHM.length - 1) % RHYTHM.length
      let found = { cost: Infinity, rows: [] as number[][] }
      let width = 0
      for (let start = end - 1; start >= 0; start--) {
        width += shapes[start]!
        const last = best[start]![before]!
        if (last.cost === Infinity || (start === 0) !== (before === 0 && last.rows.length === 0)) continue
        const cost = last.cost + Math.log(width / RHYTHM[before]!) ** 2
        if (cost < found.cost) found = { cost, rows: [...last.rows, Array.from({ length: end - start }, (_, i) => start + i)] }
      }
      return found
    })
  }
  return best[shapes.length]!.reduce((a, b) => (b.cost < a.cost ? b : a)).rows
}
