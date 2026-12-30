import { expect, it } from 'vitest'
import { ideaRecipes } from '../../src/domain/food/ideas'
import { dishOf, pictureOfMeal, suggestDish } from '../../src/ui/food/drawings'

it('has a drawing of the real dish for every idea', () => {
  expect(ideaRecipes([], [], []).recipes.filter((r) => dishOf(r.name) === 'table').map((r) => r.name)).toEqual([])
})
it('looks at the kind of dish before its ingredients', () => {
  const dishes = { 'Chicken, avocado and lime wrap': 'wrap', 'Raspberry and peanut smoothie': 'smoothie', 'Cacio e pepe with garlic spinach': 'spaghetti', 'Garlic shrimp tacos with cabbage': 'tacos', 'Tomato, lentil and coconut soup': 'soup', 'Arepas with shredded chicken and avocado': 'arepas' }
  for (const [name, dish] of Object.entries(dishes)) expect(dishOf(name)).toBe(dish)
})
it('shows an empty plate when the name says nothing about the food', () => {
  expect(dishOf('Dinner with friends')).toBe('table')
})
it('uses the ingredients when the name does not say what it looks like, and then the part it plays', () => {
  const suggest = (name: string, ingredients: string[], role: 'sauce' | null = null) => suggestDish({ name, role }, ingredients)
  expect(suggest('Tuesday dinner', ['Rice', 'Salmon fillet'])).toBe('salmon')
  expect(suggest('Lentil soup', ['Salmon fillet'])).toBe('soup')
  expect(suggest('Tuesday dinner', ['Aubergine'])).toBe('table') // not an egg
  expect(suggest('The green one', [], 'sauce')).toBe('sauce')
})
it('shows the same picture in the plan as in the recipe', () => {
  const recipe = { ...ideaRecipes([], [], []).recipes[0]!, drawing: 'curry', photoId: 'photo' }
  expect(pictureOfMeal(recipe.name, [recipe], new Map())).toEqual({ name: recipe.name, dish: 'curry', photoId: 'photo' })
  expect(pictureOfMeal('Soup of the house', [undefined], new Map())).toMatchObject({ dish: 'soup', photoId: null })
})
