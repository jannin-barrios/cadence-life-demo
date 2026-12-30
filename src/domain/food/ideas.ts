import { nameKey, type Aisle, type Food, type Recipe, type RecipeKind, type Role, type Slot, type Style, type Unit } from './food'

/**
 * Cadence's own recipes, written for this app. They are a starting point: once you accept one it is yours to change.
 * Calories and protein come from Ciqual, the food table of the French agency Anses (ciqual.anses.fr), read in December 2026.
 * The last number of each line is its code there. A food without a value has none here either.
 * The weight of a piece is for an average one, without skin or stone.
 */
type FoodLine = [name: string, unit: Unit, pieceGrams: number | null, aisle: Aisle, kcal: number | null, protein: number | null, ciqual: number | null]
const FOODS = {
  egg: ['Eggs', 'piece', 50, 'fridge', 140, 12.8, 22000],
  chicken: ['Chicken breast', 'g', null, 'meat and fish', 110, 23.4, 36017],
  chickenLeg: ['Chicken thigh, boneless', 'g', null, 'meat and fish', 114, 19.3, 36024],
  beef: ['Beef rump steak', 'g', null, 'meat and fish', 118, 23.5, 6206],
  stewBeef: ['Beef chuck', 'g', null, 'meat and fish', 201, 19, 6003],
  mince: ['Minced beef, 10% fat', 'g', null, 'meat and fish', 170, 20, 6252],
  salmon: ['Salmon', 'g', null, 'meat and fish', 193, 20.5, 26036],
  shrimp: ['Shrimps, peeled', 'g', null, 'meat and fish', 99, 19.7, 10021],
  cod: ['Cod', 'g', null, 'meat and fish', 77.4, 18.1, 26043],
  tofu: ['Tofu', 'g', null, 'fridge', 147, 13.4, 20904],
  milk: ['Milk', 'ml', null, 'fridge', 47.7, 3.48, 19041],
  butter: ['Butter', 'g', null, 'fridge', 753, 0.64, 16400],
  mozzarella: ['Mozzarella', 'g', null, 'fridge', 227, 16.5, 19590],
  feta: ['Feta', 'g', null, 'fridge', 284, 15.1, 12066],
  pecorino: ['Pecorino', 'g', null, 'fridge', 383, 25.5, 12122],
  hummus: ['Hummus', 'g', null, 'fridge', 258, 8.06, 25621],
  gnocchi: ['Potato gnocchi', 'g', null, 'fridge', 176, 4.66, 26264],
  chickpeas: ['Chickpeas, canned and drained', 'g', null, 'cupboard', 122, 6.74, 20532],
  beans: ['Red beans, canned and drained', 'g', null, 'cupboard', 108, 8.31, 20524],
  corn: ['Sweetcorn, canned and drained', 'g', null, 'cupboard', 105, 2.66, 20066],
  tomatoPulp: ['Chopped tomatoes, canned', 'g', null, 'cupboard', 22.6, 1.2, 20169],
  coconutMilk: ['Coconut milk', 'ml', null, 'cupboard', 199, 1.94, 18041],
  lentils: ['Lentils, dry', 'g', null, 'cupboard', 327, 25.1, 20359],
  rice: ['Rice', 'g', null, 'cupboard', 350, 7.02, 9100],
  pasta: ['Pasta', 'g', null, 'cupboard', 364, 12, 9810],
  noodles: ['Wheat noodles, dry', 'g', null, 'cupboard', 371, 11.9, 9863],
  quinoa: ['Quinoa', 'g', null, 'cupboard', 358, 13.2, 9340],
  oats: ['Oats', 'g', null, 'cupboard', 369, 10.6, 32140],
  cornFlour: ['Corn flour for arepas', 'g', null, 'cupboard', 362, 5.59, 9545],
  popcorn: ['Popcorn kernels', 'g', null, 'cupboard', null, null, null],
  oil: ['Olive oil', 'ml', null, 'cupboard', 899, 0.25, 17270],
  soy: ['Soy sauce', 'ml', null, 'cupboard', 39.9, 7.25, 11104],
  honey: ['Honey', 'g', null, 'cupboard', 331, 0.65, 31008],
  peanutButter: ['Peanut butter', 'g', null, 'cupboard', 643, 22.2, 15202],
  walnuts: ['Walnuts', 'g', null, 'cupboard', 709, 13.3, 15005],
  almonds: ['Almonds', 'g', null, 'cupboard', 631, 21.4, 15041],
  sesame: ['Sesame seeds', 'g', null, 'cupboard', 606, 17.7, 15010],
  chocolate: ['Dark chocolate, 70%', 'g', null, 'cupboard', 591, 10.4, 31074],
  bread: ['Wholemeal bread', 'g', null, 'bakery', 257, 7.3, 7111],
  baguette: ['Baguette', 'g', null, 'bakery', 287, 8.27, 7001],
  wheatTortilla: ['Wheat tortillas', 'piece', 62, 'bakery', 320, 8.01, 7815],
  cornTortilla: ['Corn tortillas', 'piece', 40, 'bakery', 316, 6.08, 7813],
  berries: ['Raspberries, frozen', 'g', null, 'frozen', 47.9, 1.19, 13015],
  peas: ['Peas, frozen', 'g', null, 'frozen', 77.9, 5.86, 20084],
  edamame: ['Edamame, frozen', 'g', null, 'frozen', null, null, null],
  greenBeans: ['Green beans', 'g', null, 'fruit and vegetables', 31.9, 1.83, 20061],
  avocado: ['Avocados', 'piece', 140, 'fruit and vegetables', 203, 1.56, 13004],
  tomato: ['Tomatoes', 'piece', 110, 'fruit and vegetables', 17.5, 0.5, 20276],
  cherryTomato: ['Cherry tomatoes', 'g', null, 'fruit and vegetables', 31.8, 1.31, 20172],
  onion: ['Onions', 'piece', 100, 'fruit and vegetables', 39, 1.1, 20034],
  garlic: ['Garlic cloves', 'piece', 4, 'fruit and vegetables', 109, 5.31, 11000],
  carrot: ['Carrots', 'piece', 80, 'fruit and vegetables', 30.2, 0.78, 20009],
  pepper: ['Red peppers', 'piece', 150, 'fruit and vegetables', 33.6, 1.06, 20087],
  courgette: ['Courgettes', 'piece', 200, 'fruit and vegetables', 16.7, 1.21, 20020],
  spinach: ['Spinach', 'g', null, 'fruit and vegetables', 33.3, 2.68, 20059],
  broccoli: ['Broccoli', 'g', null, 'fruit and vegetables', 31.9, 2.9, 20057],
  cucumber: ['Cucumber', 'g', null, 'fruit and vegetables', 16.8, 0.65, 20019],
  lettuce: ['Lettuce', 'g', null, 'fruit and vegetables', 14.7, 1.35, 20031],
  cabbage: ['White cabbage', 'g', null, 'fruit and vegetables', 35.2, 1.38, 20116],
  potato: ['Potatoes', 'g', null, 'fruit and vegetables', 76.4, 1.94, 4023],
  sweetPotato: ['Sweet potatoes', 'g', null, 'fruit and vegetables', 81.2, 1.57, 4101],
  lemon: ['Lemons', 'piece', 30, 'fruit and vegetables', 28.6, 0.35, 2007],
  lime: ['Limes', 'piece', 25, 'fruit and vegetables', 9.87, 0.42, 2030],
  banana: ['Bananas', 'piece', 110, 'fruit and vegetables', 87.6, 1.06, 13005],
  apple: ['Apples', 'piece', 150, 'fruit and vegetables', 54, 0.25, 13039],
  orange: ['Oranges', 'piece', 140, 'fruit and vegetables', 42, 0.75, 13034],
  strawberry: ['Strawberries', 'g', null, 'fruit and vegetables', 35.1, 0.63, 13014],
  mango: ['Mango', 'g', null, 'fruit and vegetables', 71.1, 0.63, 13025],
} satisfies Record<string, FoodLine>
type FoodKey = keyof typeof FOODS

/**
 * How a shop usually sells each one: the amount in one, and what you call it. No name means loose, by 100 g or one by one.
 * These are common sizes in French supermarkets, written from experience and not read from any shop. What you really buy replaces them.
 */
const PACKS: Record<FoodKey, [amount: number, name: string]> = {
  egg: [6, 'box'], chicken: [300, 'pack'], chickenLeg: [500, 'pack'], beef: [280, 'pack'], stewBeef: [600, 'pack'], mince: [350, 'pack'], salmon: [250, 'pack'], shrimp:
  [200, 'pack'], cod: [250, 'pack'], tofu: [200, 'block'], milk: [1000, 'bottle'], butter: [250, 'block'], mozzarella: [125, 'ball'], feta: [200, 'block'], pecorino: [150,
  'wedge'], hummus: [175, 'tub'], gnocchi: [500, 'pack'], chickpeas: [265, 'can'], beans: [250, 'can'], corn: [285, 'can'], tomatoPulp: [400, 'can'], coconutMilk: [400,
  'can'], lentils: [500, 'bag'], rice: [1000, 'bag'], pasta: [500, 'pack'], noodles: [250, 'pack'], quinoa: [500, 'bag'], oats: [500, 'pack'], cornFlour: [1000, 'bag'],
  popcorn: [500, 'bag'], oil: [750, 'bottle'], soy: [150, 'bottle'], honey: [500, 'jar'], peanutButter: [350, 'jar'], walnuts: [150, 'bag'], almonds: [150, 'bag'], sesame:
  [100, 'bag'], chocolate: [100, 'bar'], bread: [500, 'loaf'], baguette: [250, 'baguette'], wheatTortilla: [6, 'pack'], cornTortilla: [10, 'pack'], berries: [450, 'bag'],
  peas: [450, 'bag'], edamame: [400, 'bag'], greenBeans: [100, ''], avocado: [1, ''], tomato: [1, ''], cherryTomato: [250, 'punnet'], onion: [1, ''], garlic: [10, 'head'],
  carrot: [1, ''], pepper: [1, ''], courgette: [1, ''], spinach: [200, 'bag'], broccoli: [400, 'head'], cucumber: [350, 'cucumber'], lettuce: [300, 'head'], cabbage: [900,
  'cabbage'], potato: [100, ''], sweetPotato: [100, ''], lemon: [1, ''], lime: [1, ''], banana: [1, ''], apple: [1, ''], orange: [1, ''], strawberry: [250, 'punnet'],
  mango: [300, 'mango'],
}
export function usualPack(ideaKey: string | null | undefined): Pick<Food, 'pack' | 'packName'> {
  const found = ideaKey && ideaKey in PACKS ? PACKS[ideaKey as FoodKey] : undefined
  return { pack: found?.[0] ?? null, packName: found?.[1] ?? '' }
}

type Idea = {
  name: string
  kind?: RecipeKind // a meal unless it says otherwise
  role?: Role
  slots?: Slot[]
  styles: Style[]
  serves: number
  time: [prep: number, cook: number]
  needs: Partial<Record<FoodKey, number>>
  steps: string[]
  also?: string // spices and so on, too small to count
  fridge?: number
  freezer?: number
  office?: true
  ahead?: true // good to cook in advance
}

const IDEAS: Record<string, Idea> = {
  // Breakfast
  'arepa-cheese-egg': {
    name: 'Cheese arepas with egg and tomato', slots: ['breakfast'], styles: ['colombian'], serves: 2, time: [10, 15],
    needs: { cornFlour: 150, mozzarella: 60, egg: 2, tomato: 1, butter: 10 }, also: 'Salt',
    steps: ['Mix the corn flour with a pinch of salt and about 190 ml of warm water. Rest it for 5 minutes.', 'Work in the grated mozzarella and shape 2 flat rounds.', 'Cook them in the butter over medium heat, about 6 minutes on each side.', 'Fry the eggs, and serve them on the arepas with sliced tomato.'],
  },
  'tomato-toast': {
    name: 'Tomato toast with a soft egg', slots: ['breakfast'], styles: ['mediterranean', 'everyday'], serves: 2, time: [5, 7],
    needs: { bread: 140, tomato: 2, garlic: 1, oil: 15, egg: 2 }, also: 'Salt, oregano',
    steps: ['Boil the eggs for 7 minutes and cool them under the tap.', 'Toast the bread and rub it with the cut garlic.', 'Grate the tomatoes over it, then add the oil and salt.', 'Serve with the eggs, halved.'],
  },
  'avocado-lime-toast': {
    name: 'Avocado and lime toast with egg', slots: ['breakfast'], styles: ['everyday', 'mexican'], serves: 2, time: [5, 7],
    needs: { bread: 140, avocado: 1, lime: 1, egg: 2 }, also: 'Salt, chilli flakes',
    steps: ['Boil the eggs for 7 minutes and cool them under the tap.', 'Crush the avocado with the lime juice and salt.', 'Toast the bread, spread the avocado and add the eggs.'],
  },
  'berry-oat-smoothie': {
    name: 'Raspberry and peanut smoothie', slots: ['breakfast', 'snack'], styles: ['everyday'], serves: 2, time: [5, 0],
    needs: { milk: 500, berries: 200, banana: 1, oats: 40, peanutButter: 30 },
    steps: ['Blend the oats with the milk for 30 seconds.', 'Add the raspberries, banana and peanut butter, and blend until smooth.'],
  },
  'apple-oats': {
    name: 'Warm oats with apple and walnuts', slots: ['breakfast'], styles: ['everyday'], serves: 2, time: [5, 8],
    needs: { oats: 100, milk: 400, apple: 1, walnuts: 20, honey: 15 }, also: 'Cinnamon',
    steps: ['Simmer the oats in the milk with the cinnamon for 5 minutes, stirring.', 'Dice the apple and stir in half of it.', 'Top with the rest of the apple, the walnuts and the honey.'],
  },
  'banana-pancakes': {
    name: 'Banana and oat pancakes', slots: ['breakfast'], styles: ['everyday'], serves: 2, time: [5, 12],
    needs: { banana: 2, egg: 3, oats: 60, butter: 10, berries: 100 },
    steps: ['Blend the bananas, eggs and oats, and leave the batter for 5 minutes.', 'Cook small pancakes in the butter, about 2 minutes on each side.', 'Warm the raspberries and spoon them on top.'],
  },
  calentado: {
    name: 'Calentado with beans, rice and egg', slots: ['breakfast', 'dinner'], styles: ['colombian'], serves: 2, time: [10, 15],
    needs: { beans: 240, rice: 100, egg: 2, onion: 1, tomato: 1, oil: 15 }, also: 'Cumin, salt', fridge: 1,
    steps: ['Cook the rice, or use rice cooked the day before.', 'Soften the chopped onion and tomato in the oil with cumin.', 'Add the beans and the rice, and fry until steaming hot.', 'Serve with a fried egg each.'],
  },

  // Lunch: most of these travel well
  'chicken-avocado-wrap': {
    name: 'Chicken, avocado and lime wrap', slots: ['lunch', 'dinner'], styles: ['mexican', 'everyday'], serves: 2, time: [10, 10],
    needs: { wheatTortilla: 2, chicken: 200, avocado: 1, tomato: 1, lettuce: 40, lime: 1, oil: 10 }, also: 'Paprika, salt', office: true, fridge: 1,
    steps: ['Slice the chicken, season with paprika and salt, and cook it in the oil until no pink is left.', 'Crush the avocado with the lime.', 'Fill the tortillas with avocado, lettuce, tomato and chicken, and roll them tight.', 'For work, let the chicken cool first and keep the wrap cold.'],
  },
  'mexican-chicken-bowl': {
    name: 'Mexican bowl with chicken, beans and corn', slots: ['lunch', 'dinner'], styles: ['mexican'], serves: 4, time: [15, 20],
    needs: { rice: 280, chicken: 480, beans: 240, corn: 140, pepper: 2, tomato: 2, lime: 2, oil: 20 }, also: 'Cumin, paprika, salt', office: true, ahead: true, fridge: 1, freezer: 3,
    steps: ['Cook the rice.', 'Season the diced chicken with cumin and paprika, and cook it in the oil until no pink is left.', 'Add the sliced peppers for 5 minutes, then the beans and corn until hot.', 'Serve over the rice with chopped tomato and lime. Keep the tomato apart if you cook ahead.'],
  },
  'coconut-chickpeas': {
    name: 'Coconut chickpeas with spinach and rice', slots: ['lunch', 'dinner'], styles: ['indian'], serves: 4, time: [10, 25],
    needs: { chickpeas: 480, coconutMilk: 300, tomatoPulp: 400, spinach: 200, onion: 1, garlic: 2, rice: 240, oil: 15 }, also: 'Turmeric, cumin, ginger, salt', office: true, ahead: true, fridge: 1, freezer: 3,
    steps: ['Cook the rice.', 'Soften the onion and garlic in the oil, then add the spices for 1 minute.', 'Add the tomatoes, coconut milk and chickpeas, and simmer for 15 minutes.', 'Stir in the spinach until it wilts.'],
  },
  'lentil-stew': {
    name: 'Lentil stew with potato and carrot', slots: ['lunch', 'dinner'], styles: ['colombian', 'everyday'], serves: 4, time: [15, 40],
    needs: { lentils: 280, potato: 400, carrot: 2, onion: 1, garlic: 2, tomatoPulp: 200, oil: 20 }, also: 'Cumin, bay leaf, salt', office: true, ahead: true, fridge: 2, freezer: 3,
    steps: ['Soften the onion, garlic and carrots in the oil with the cumin.', 'Add the lentils, tomatoes, bay leaf and 1.2 litres of water. Simmer for 20 minutes.', 'Add the potatoes in small dice and cook for 20 minutes more.', 'Salt at the end.'],
  },
  'chickpea-feta-salad': {
    name: 'Chickpea, cucumber and feta salad', slots: ['lunch'], styles: ['mediterranean'], serves: 2, time: [15, 0],
    needs: { chickpeas: 300, cucumber: 200, cherryTomato: 200, feta: 100, lemon: 1, oil: 20, bread: 80 }, also: 'Oregano, pepper', office: true, ahead: true, fridge: 2, freezer: 0,
    steps: ['Rinse the chickpeas and drain them well.', 'Dice the cucumber and halve the tomatoes.', 'Mix with the lemon, oil and oregano, and crumble the feta on top.', 'Serve with the bread.'],
  },
  'tomato-mozzarella-pasta': {
    name: 'Pasta salad with tomato and mozzarella', slots: ['lunch'], styles: ['italian'], serves: 2, time: [10, 12],
    needs: { pasta: 160, cherryTomato: 250, mozzarella: 125, spinach: 60, oil: 20 }, also: 'Basil, vinegar, salt', office: true, ahead: true, fridge: 2, freezer: 0,
    steps: ['Cook the pasta and cool it quickly under cold water.', 'Halve the tomatoes and tear the mozzarella.', 'Mix everything with the oil, a little vinegar and salt.'],
  },
  'lemon-chicken-quinoa': {
    name: 'Lemon chicken with quinoa and courgette', slots: ['lunch', 'dinner'], styles: ['mediterranean'], serves: 2, time: [10, 20],
    needs: { quinoa: 140, chicken: 260, courgette: 1, lemon: 1, feta: 50, oil: 20 }, also: 'Oregano, salt', office: true, ahead: true, fridge: 2, freezer: 2,
    steps: ['Rinse the quinoa and simmer it for 12 to 15 minutes.', 'Cook the diced chicken in half the oil until no pink is left. Take it out.', 'Fry the courgette in the rest of the oil for 6 minutes.', 'Mix with the lemon and oregano, and add the feta when you serve.'],
  },
  'egg-potato-sandwich': {
    name: 'Egg and potato sandwich', slots: ['lunch'], styles: ['mediterranean', 'everyday'], serves: 2, time: [10, 20],
    needs: { baguette: 220, egg: 4, potato: 250, onion: 1, tomato: 1, oil: 20 }, also: 'Salt', office: true, fridge: 1,
    steps: ['Slice the potatoes and onion thinly, and cook them in the oil over low heat for 15 minutes.', 'Beat the eggs with salt, pour them over and cook until fully set on both sides.', 'Cool, and serve in the bread with sliced tomato.'],
  },
  'sesame-noodles': {
    name: 'Peanut noodles with tofu and crisp vegetables', slots: ['lunch', 'dinner'], styles: ['asian'], serves: 2, time: [15, 10],
    needs: { noodles: 150, tofu: 200, carrot: 1, cucumber: 100, pepper: 1, peanutButter: 40, soy: 30, lime: 1, oil: 10 }, also: 'Chilli', office: true, ahead: true, fridge: 2, freezer: 0,
    steps: ['Cook the noodles and rinse them in cold water.', 'Brown the diced tofu in the oil.', 'Stir the peanut butter, soy sauce and lime with 3 spoons of hot water.', 'Cut the vegetables into thin sticks and toss everything together.'],
  },
  'sweet-potato-burrito': {
    name: 'Sweet potato and bean burritos', slots: ['lunch', 'dinner'], styles: ['mexican'], serves: 4, time: [15, 25],
    needs: { wheatTortilla: 4, sweetPotato: 500, beans: 300, mozzarella: 100, pepper: 1, oil: 15 }, also: 'Cumin, paprika, salt', office: true, ahead: true, fridge: 2, freezer: 3,
    steps: ['Roast the diced sweet potato and pepper with the oil and spices at 200 °C for 25 minutes.', 'Crush the beans roughly with a fork.', 'Fill the tortillas with beans, vegetables and cheese, and roll them.', 'Toast them in a dry pan before eating.'],
  },
  'tomato-lentil-soup': {
    name: 'Tomato, lentil and coconut soup', slots: ['lunch', 'dinner'], styles: ['indian', 'everyday'], serves: 4, time: [10, 35],
    needs: { lentils: 200, tomatoPulp: 400, carrot: 2, onion: 1, garlic: 2, coconutMilk: 200, oil: 15, bread: 200 }, also: 'Cumin, turmeric, salt', office: true, ahead: true, fridge: 2, freezer: 3,
    steps: ['Soften the onion, garlic and carrots in the oil with the spices.', 'Add the lentils, tomatoes and 900 ml of water. Simmer for 30 minutes.', 'Add the coconut milk and blend as much as you like.', 'Serve with the bread.'],
  },

  // Dinner
  'cacio-e-pepe': {
    name: 'Cacio e pepe with garlic spinach', slots: ['dinner'], styles: ['italian'], serves: 2, time: [5, 15],
    needs: { pasta: 180, pecorino: 80, spinach: 200, garlic: 1, oil: 10 }, also: 'Black pepper',
    steps: ['Toast plenty of ground pepper in a dry pan, then add a ladle of pasta water.', 'Mix the grated pecorino with 3 spoons of warm water into a paste.', 'Move the pasta to the pan 1 minute early. Off the heat, stir in the cheese until creamy.', 'Wilt the spinach with the garlic and oil, and serve it beside the pasta.'],
  },
  'chicken-wok': {
    name: 'Chicken wok with broccoli and rice', slots: ['dinner', 'lunch'], styles: ['asian'], serves: 2, time: [10, 15],
    needs: { chicken: 260, broccoli: 250, pepper: 1, carrot: 1, garlic: 2, soy: 35, honey: 10, rice: 140, oil: 15 }, also: 'Ginger', office: true, ahead: true, fridge: 1, freezer: 2,
    steps: ['Cook the rice.', 'Stir-fry the sliced chicken in the oil over high heat until no pink is left. Take it out.', 'Stir-fry the vegetables for 5 minutes with the garlic and ginger.', 'Return the chicken, add the soy sauce and honey, and cook for 1 minute.'],
  },
  'beef-potato-stew': {
    name: 'Slow beef with potatoes', slots: ['lunch', 'dinner'], styles: ['colombian'], serves: 4, time: [20, 100],
    needs: { stewBeef: 600, potato: 800, tomatoPulp: 300, onion: 2, garlic: 3, carrot: 2, oil: 20 }, also: 'Cumin, bay leaf, salt', office: true, ahead: true, fridge: 2, freezer: 3,
    steps: ['Brown the beef in large dice in the oil, in two batches.', 'Soften the onion and garlic in the same pot with the cumin, then add the tomatoes.', 'Return the beef, cover with water and simmer for 1 hour.', 'Add the potatoes and carrots, and cook for 30 minutes more.'],
  },
  'beef-hogao': {
    name: 'Beef strips with hogao and potatoes', slots: ['dinner'], styles: ['colombian'], serves: 2, time: [10, 20],
    needs: { beef: 280, potato: 500, tomato: 3, onion: 1, garlic: 1, oil: 20 }, also: 'Cumin, salt',
    steps: ['Boil the potatoes in chunks for 15 minutes.', 'Cook the chopped tomatoes, onion and garlic in half the oil for 10 minutes, until thick.', 'Sear the beef in strips over high heat in the rest of the oil.', 'Spoon the sauce over the beef and potatoes.'],
  },
  'shrimp-tacos': {
    name: 'Garlic shrimp tacos with cabbage', slots: ['dinner'], styles: ['mexican'], serves: 2, time: [15, 5],
    needs: { cornTortilla: 6, shrimp: 300, cabbage: 150, avocado: 1, lime: 2, garlic: 2, oil: 15 }, also: 'Paprika, salt',
    steps: ['Slice the cabbage very thinly and dress it with one lime and salt.', 'Cook the shrimps in the oil with the garlic and paprika, about 2 minutes on each side.', 'Warm the tortillas and fill them with cabbage, shrimps and avocado.'],
  },
  'honey-salmon-rice': {
    name: 'Honey salmon with green beans and rice', slots: ['dinner'], styles: ['asian'], serves: 2, time: [5, 20],
    needs: { salmon: 260, honey: 15, soy: 20, greenBeans: 300, rice: 140, sesame: 10 },
    steps: ['Cook the rice.', 'Bake the salmon with the honey and soy sauce at 200 °C for 12 to 14 minutes.', 'Steam the beans for 8 minutes.', 'Finish with the sesame.'],
  },
  'gnocchi-tomato': {
    name: 'Gnocchi with tomato, spinach and mozzarella', slots: ['dinner'], styles: ['italian'], serves: 2, time: [5, 12],
    needs: { gnocchi: 400, tomatoPulp: 300, spinach: 150, mozzarella: 100, garlic: 1, oil: 10 }, also: 'Basil, salt',
    steps: ['Warm the garlic in the oil, add the tomatoes and simmer for 8 minutes.', 'Boil the gnocchi until they float.', 'Stir the spinach and gnocchi into the sauce, and melt the mozzarella on top.'],
  },
  chili: {
    name: 'Beef and bean chilli with rice', slots: ['lunch', 'dinner'], styles: ['mexican'], serves: 4, time: [15, 40],
    needs: { mince: 400, beans: 480, tomatoPulp: 600, onion: 1, pepper: 2, garlic: 2, rice: 240, oil: 10 }, also: 'Cumin, paprika, cocoa, salt', office: true, ahead: true, fridge: 1, freezer: 3,
    steps: ['Brown the mince in the oil.', 'Add the onion, peppers, garlic and spices for 5 minutes.', 'Add the tomatoes and beans, and simmer for 30 minutes.', 'Cook the rice and serve together.'],
  },
  'egg-fried-rice': {
    name: 'Egg fried rice with peas', slots: ['dinner'], styles: ['asian'], serves: 2, time: [10, 20],
    needs: { rice: 150, egg: 4, peas: 200, carrot: 1, garlic: 1, soy: 25, sesame: 10, oil: 15 }, also: 'Ginger', fridge: 1,
    steps: ['Cook the rice and spread it out to cool for a few minutes.', 'Scramble the eggs in a little oil and take them out.', 'Fry the diced carrot, garlic and peas, then the rice over high heat.', 'Return the eggs with the soy sauce and sesame.'],
  },
  'cod-potatoes': {
    name: 'Baked cod with potatoes and cherry tomatoes', slots: ['dinner'], styles: ['mediterranean'], serves: 2, time: [10, 35],
    needs: { cod: 320, potato: 500, cherryTomato: 250, lemon: 1, garlic: 2, oil: 25 }, also: 'Oregano, salt',
    steps: ['Roast the sliced potatoes with most of the oil at 200 °C for 20 minutes.', 'Add the tomatoes, garlic and cod with the lemon and oregano.', 'Bake for 12 to 15 minutes, until the fish flakes.'],
  },
  'lemon-chicken-tray': {
    name: 'Lemon chicken with roasted carrots and potatoes', slots: ['dinner', 'lunch'], styles: ['everyday', 'mediterranean'], serves: 4, time: [15, 45],
    needs: { chickenLeg: 600, potato: 900, carrot: 5, lemon: 2, garlic: 4, oil: 35 }, also: 'Thyme, salt', office: true, ahead: true, fridge: 2, freezer: 2,
    steps: ['Heat the oven to 200 °C.', 'Toss the potatoes and carrots in chunks with the oil, garlic, lemon and thyme.', 'Lay the chicken on top and roast for 45 minutes, until its juices run clear.'],
  },
  'chicken-arepas': {
    name: 'Arepas with shredded chicken and avocado', slots: ['dinner'], styles: ['colombian'], serves: 2, time: [15, 20],
    needs: { cornFlour: 200, chicken: 240, avocado: 1, lime: 1, tomato: 1, oil: 10 }, also: 'Salt, coriander',
    steps: ['Poach the chicken for 15 minutes, check that no pink is left, and shred it.', 'Mix the corn flour with salt and about 250 ml of warm water. Shape 4 arepas and cook them in the oil, 6 minutes on each side.', 'Mix the chicken with the crushed avocado, lime and tomato, and fill the arepas.'],
  },

  // Snacks
  'plain-popcorn': { name: 'Popcorn', kind: 'snack', styles: ['everyday'], serves: 2, time: [1, 5], needs: { popcorn: 60, oil: 15 }, also: 'Salt', office: true, steps: ['Heat the oil with 3 kernels. When they pop, add the rest and cover.', 'Shake until the popping slows down, then salt.'] },
  'boiled-eggs': { name: 'Boiled eggs with sesame salt', kind: 'snack', styles: ['everyday'], serves: 1, time: [1, 9], needs: { egg: 2, sesame: 5 }, also: 'Salt', ahead: true, fridge: 2, freezer: 0, steps: ['Boil the eggs for 9 minutes and cool them in cold water.', 'Dip them in sesame and salt.'] },
  'chocolate-orange': { name: 'Dark chocolate and an orange', kind: 'snack', styles: ['everyday'], serves: 1, time: [1, 0], needs: { chocolate: 20, orange: 1 }, office: true, steps: ['Peel the orange and enjoy it with the chocolate.'] },
  'apple-peanut': { name: 'Apple with peanut butter', kind: 'snack', styles: ['everyday'], serves: 1, time: [2, 0], needs: { apple: 1, peanutButter: 20 }, office: true, steps: ['Slice the apple and spread it with the peanut butter.'] },
  'carrot-hummus': { name: 'Carrot sticks with hummus', kind: 'snack', styles: ['mediterranean'], serves: 1, time: [5, 0], needs: { carrot: 1, hummus: 60 }, office: true, steps: ['Cut the carrot into sticks and dip them.'] },
  'strawberry-almond': { name: 'Strawberries and almonds', kind: 'snack', styles: ['everyday'], serves: 1, time: [2, 0], needs: { strawberry: 200, almonds: 20 }, office: true, steps: ['Wash the strawberries and serve them with the almonds.'] },
  'mango-lime': { name: 'Mango with lime and salt', kind: 'snack', styles: ['colombian', 'mexican'], serves: 1, time: [5, 0], needs: { mango: 200, lime: 1 }, also: 'Salt', office: true, steps: ['Cut the mango into strips and dress it with lime and a little salt.'] },
  'edamame-snack': { name: 'Edamame with sea salt', kind: 'snack', styles: ['asian'], serves: 1, time: [1, 5], needs: { edamame: 120 }, also: 'Salt', office: true, steps: ['Boil the edamame for 4 to 5 minutes, drain and salt.'] },

  // Parts of a plate
  'part-honey-salmon': { name: 'Honey salmon', kind: 'component', role: 'protein', styles: ['asian', 'everyday'], serves: 2, time: [5, 14], needs: { salmon: 260, honey: 15, soy: 20, garlic: 1 }, steps: ['Brush the salmon with the honey, soy sauce and garlic.', 'Bake at 200 °C for 12 to 14 minutes.'] },
  'part-garlic-shrimp': { name: 'Garlic shrimps', kind: 'component', role: 'protein', styles: ['mediterranean', 'everyday'], serves: 2, time: [5, 5], needs: { shrimp: 300, garlic: 3, oil: 15, lemon: 1 }, also: 'Salt, parsley', steps: ['Cook the shrimps in the oil with the garlic, about 2 minutes on each side.', 'Finish with the lemon.'] },
  'part-lime-chicken': { name: 'Lime chicken', kind: 'component', role: 'protein', styles: ['mexican', 'colombian'], serves: 2, time: [5, 12], needs: { chicken: 260, lime: 1, oil: 10 }, also: 'Cumin, salt', office: true, ahead: true, fridge: 2, freezer: 2, steps: ['Season the chicken with the lime, cumin and salt.', 'Cook it in the oil until no pink is left, and slice it.'] },
  'part-spiced-chickpeas': { name: 'Crisp spiced chickpeas', kind: 'component', role: 'protein', styles: ['mediterranean', 'indian'], serves: 2, time: [5, 25], needs: { chickpeas: 300, oil: 15 }, also: 'Paprika, cumin, salt', office: true, ahead: true, fridge: 2, freezer: 0, steps: ['Dry the chickpeas well and toss them with the oil and spices.', 'Roast at 200 °C for 25 minutes.'] },
  'part-roast-potatoes': { name: 'Roasted potatoes', kind: 'component', role: 'carbs', styles: ['everyday', 'mediterranean', 'colombian'], serves: 2, time: [5, 35], needs: { potato: 500, oil: 20 }, also: 'Salt, rosemary', office: true, ahead: true, fridge: 2, freezer: 2, steps: ['Cut the potatoes into chunks and toss them with the oil and salt.', 'Roast at 200 °C for 35 minutes.'] },
  'part-rice': { name: 'Rice', kind: 'component', role: 'carbs', styles: ['asian', 'mexican', 'colombian', 'indian'], serves: 2, time: [2, 15], needs: { rice: 140 }, also: 'Salt', office: true, ahead: true, fridge: 1, freezer: 1, steps: ['Rinse the rice and cook it.', 'If it is for later, spread it out to cool and chill it within an hour.'] },
  'part-arepas': { name: 'Corn arepas', kind: 'component', role: 'carbs', styles: ['colombian'], serves: 2, time: [10, 12], needs: { cornFlour: 150, oil: 10 }, also: 'Salt', steps: ['Mix the corn flour with salt and about 190 ml of warm water.', 'Shape 4 thin rounds and cook them in the oil, 6 minutes on each side.'] },
  'part-edamame': { name: 'Edamame', kind: 'component', role: 'vegetable', styles: ['asian', 'everyday'], serves: 2, time: [1, 5], needs: { edamame: 200 }, also: 'Salt', office: true, steps: ['Boil for 4 to 5 minutes, drain and salt.'] },
  'part-broccoli': { name: 'Garlic broccoli', kind: 'component', role: 'vegetable', styles: ['asian', 'everyday', 'italian'], serves: 2, time: [5, 8], needs: { broccoli: 350, garlic: 2, oil: 10 }, also: 'Salt', steps: ['Steam the broccoli for 5 minutes.', 'Toss it in the oil with the garlic for 2 minutes.'] },
  'part-peppers': { name: 'Roasted peppers and courgette', kind: 'component', role: 'vegetable', styles: ['mediterranean', 'mexican', 'everyday'], serves: 2, time: [5, 25], needs: { pepper: 2, courgette: 1, oil: 15 }, also: 'Salt', office: true, ahead: true, fridge: 2, freezer: 0, steps: ['Cut the vegetables into strips and toss them with the oil.', 'Roast at 200 °C for 25 minutes.'] },
  'part-cucumber': { name: 'Cucumber and lime salad', kind: 'component', role: 'vegetable', styles: ['asian', 'mexican', 'colombian', 'indian'], serves: 2, time: [5, 0], needs: { cucumber: 300, lime: 1, sesame: 5 }, also: 'Salt', office: true, steps: ['Slice the cucumber and dress it with the lime, sesame and salt.'] },
  'part-guacamole': { name: 'Guacamole', kind: 'component', role: 'sauce', styles: ['mexican', 'colombian'], serves: 2, time: [5, 0], needs: { avocado: 1, lime: 1, tomato: 1 }, also: 'Salt, coriander', steps: ['Crush the avocado with the lime and salt.', 'Stir in the chopped tomato.'] },
  'part-hogao': { name: 'Hogao', kind: 'component', role: 'sauce', styles: ['colombian'], serves: 2, time: [5, 12], needs: { tomato: 3, onion: 1, oil: 15 }, also: 'Cumin, salt', office: true, ahead: true, fridge: 2, freezer: 2, steps: ['Cook the chopped onion and tomatoes in the oil with the cumin for 12 minutes, until thick.'] },
}

const NOTHING_YET = { price: null, priceFor: null, priceAt: null, stock: 0, stockAt: null } as const

/**
 * The ideas you do not have yet, written as recipes, plus the ingredients they need that are new to you.
 * An ingredient you already have is used as it is, with your price and what is left of it.
 */
export function ideaRecipes(foods: Food[], recipes: Recipe[], hidden: string[]): { recipes: Recipe[]; foods: Food[] } {
  const known = new Map(foods.filter((f) => f.ideaKey !== null).map((f) => [f.ideaKey!, f]))
  const added: Food[] = []
  const foodFor = (key: FoodKey): Food => {
    const existing = known.get(key)
    if (existing) return existing
    const [name, unit, pieceGrams, aisle, kcal, protein, ciqual]: FoodLine = FOODS[key]
    const sameName = foods.find((f) => f.unit === unit && nameKey(f.name) === nameKey(name)) // one that you wrote yourself
    if (sameName) return sameName
    const food: Food = { id: crypto.randomUUID(), name, unit, pieceGrams, aisle, kcal, protein, source: ciqual === null ? '' : `Ciqual ${ciqual}`, ...NOTHING_YET, ...usualPack(key), ideaKey: key }
    known.set(key, food)
    added.push(food)
    return food
  }
  const have = new Set([...recipes.map((r) => r.ideaKey), ...hidden])
  return {
    recipes: Object.entries(IDEAS).filter(([key]) => !have.has(key)).map(([key, idea]) => ({
      id: crypto.randomUUID(), name: idea.name,
      kind: idea.kind ?? 'meal', role: idea.role ?? null, slots: idea.slots ?? (idea.kind === 'snack' ? ['snack'] : idea.kind === 'component' ? ['lunch', 'dinner'] : []),
      styles: idea.styles, servings: idea.serves, prepMinutes: idea.time[0], cookMinutes: idea.time[1],
      ingredients: (Object.keys(idea.needs) as FoodKey[]).map((food) => ({ foodId: foodFor(food).id, quantity: idea.needs[food]! })),
      steps: idea.steps, kcal: null, protein: null, fridgeDays: idea.fridge ?? null, freezerMonths: idea.freezer ?? null,
      office: idea.office ?? false, mealPrep: idea.ahead ?? false, favourite: false,
      note: idea.also ? `Also: ${idea.also.toLowerCase()}.` : '', source: 'Cadence', photoId: null, drawing: null, ideaKey: key,
    })),
    foods: added,
  }
}
