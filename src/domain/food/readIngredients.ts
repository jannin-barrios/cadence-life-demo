import { nameKey, type Food, type Ingredient, type Unit } from './food'

/** What people write, and how Cadence counts it. */
const MEASURES: Record<string, [unit: Unit, times: number]> = {
  g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], cl: ['ml', 10], dl: ['ml', 100], l: ['ml', 1000], tbsp: ['ml', 15], tsp: ['ml', 5],
}
const LINE = /^(\d+(?:[.,]\d+)?|\d+\/\d+|½|¼|¾)\s*(?:(kg|g|ml|cl|dl|l|tbsp|tsp)\b\.?\s*)?(?:of\s+)?(.+)$/i
const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75 }

/** One line of the text: an ingredient you have, a new one, or something that could not be read. */
export type ReadLine = { text: string } & ({ food: Food; quantity: number; isNew: boolean } | { problem: string })

/**
 * Reads ingredients the way you would write or paste them, one on each line: "200 g rice", "2 eggs", "1 tbsp olive oil".
 * A name you already have is used as it is. A new one starts without calories or price, because nobody has looked them up.
 */
export function readIngredients(text: string, foods: Food[]): ReadLine[] {
  const known = new Map(foods.map((food) => [singular(food.name), food]))
  return text.split('\n').map((line) => line.replace(/^[\s•*-]+/, '').trim()).filter(Boolean).map((line): ReadLine => {
    const match = LINE.exec(line)
    if (!match) return { text: line, problem: 'Start with an amount, such as 200 g or 2.' }
    const [, amount, measure, rest] = match as unknown as [string, string, string | undefined, string]
    const [unit, times] = measure ? MEASURES[measure.toLowerCase()]! : (['piece', 1] as const)
    const quantity = toNumber(amount) * times
    if (!(quantity > 0)) return { text: line, problem: 'The amount is zero.' }
    const name = rest.trim()
    const food = known.get(singular(name))
    if (!food) {
      const added: Food = {
        id: crypto.randomUUID(), name: name[0]!.toUpperCase() + name.slice(1), unit, pieceGrams: null, aisle: 'other', kcal: null, protein: null, source: '',
        pack: null, packName: '', price: null, priceFor: null, priceAt: null, stock: 0, stockAt: null, ideaKey: null,
      }
      known.set(singular(name), added)
      return { text: line, food: added, quantity, isNew: true }
    }
    if (food.unit === unit) return { text: line, food, quantity, isNew: false }
    // "100 g onions", when onions are counted by the piece, and the other way round.
    if (food.unit === 'piece' && unit === 'g' && food.pieceGrams !== null) return { text: line, food, quantity: quantity / food.pieceGrams, isNew: false }
    return { text: line, problem: `You count ${food.name.toLowerCase()} in ${food.unit === 'piece' ? 'pieces' : food.unit}.` }
  })
}

const toNumber = (text: string) => {
  if (FRACTIONS[text]) return FRACTIONS[text]
  const [top, bottom] = text.split('/')
  return bottom ? Number(top) / Number(bottom) : Number(text.replace(',', '.'))
}
const singular = (name: string) => nameKey(name).split(' ').map((word) => word.replace(/(?<=.{3})(?:(?<=o)es|s)$/, '')).join(' ')

/** The same ingredient on two lines becomes one. */
export function toIngredients(lines: ReadLine[]): Ingredient[] {
  const total = new Map<string, number>()
  for (const line of lines) if ('food' in line) total.set(line.food.id, (total.get(line.food.id) ?? 0) + line.quantity)
  return [...total].map(([foodId, quantity]) => ({ foodId, quantity }))
}

/** The text to edit an existing recipe with. */
export function writeIngredients(ingredients: Ingredient[], foods: ReadonlyMap<string, Food>): string {
  return ingredients.flatMap(({ foodId, quantity }) => {
    const food = foods.get(foodId)
    return food ? [`${Math.round(quantity * 100) / 100} ${food.unit === 'piece' ? '' : `${food.unit} `}${food.name}`] : []
  }).join('\n')
}
