import { describe, expect, it } from 'vitest'
import { ideaRecipes } from '../../src/domain/food/ideas'
import { readIngredients, toIngredients, writeIngredients } from '../../src/domain/food/readIngredients'

const { foods } = ideaRecipes([], [], [])
const read = (text: string) => readIngredients(text, foods).map((line) => ('food' in line ? [line.food.name, Math.round(line.quantity * 100) / 100, line.isNew] : line.problem))

describe('reading ingredients', () => {
  it('reads what people write, and recognises what is already known', () => {
    expect(read('200 g rice\n- 2 eggs\n1 tbsp olive oil\n½ avocado\n0,2 kg potatoes')).toEqual([
      ['Rice', 200, false], ['Eggs', 2, false], ['Olive oil', 15, false], ['Avocados', 0.5, false], ['Potatoes', 200, false],
    ])
  })
  it('adds a new one once, without inventing its calories', () => {
    const lines = readIngredients('10 g saffron\n5 g Saffron', foods)
    expect(toIngredients(lines)).toHaveLength(1)
    expect(toIngredients(lines)[0]!.quantity).toBe(15)
    expect('food' in lines[0]! && lines[0].food).toMatchObject({ name: 'Saffron', kcal: null, protein: null, price: null })
  })
  it('asks for an amount instead of guessing it', () => {
    expect(read('salt\n0 g rice')).toEqual(['Start with an amount, such as 200 g or 2.', 'The amount is zero.'])
  })
  it('weighs what is counted by the piece, and refuses what it cannot convert', () => {
    expect(read('100 g onions')[0]).toEqual(['Onions', expect.any(Number), false])
    expect(read('2 rice')).toEqual(['You count rice in g.'])
  })
  it('writes a recipe back as the same ingredients', () => {
    const lines = readIngredients('200 g rice\n2 eggs', foods)
    const byId = new Map(foods.map((f) => [f.id, f]))
    expect(toIngredients(readIngredients(writeIngredients(toIngredients(lines), byId), foods))).toEqual(toIngredients(lines))
  })
})
