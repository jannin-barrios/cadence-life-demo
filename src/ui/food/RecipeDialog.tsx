import { useMemo, useState } from 'react'
import type { Repository } from '../../data/Repository'
import type { Changes } from '../../data/Repository'
import { createRecipe, editRecipe, formatQuantity, KINDS, ROLES, SLOTS, STYLES, type Recipe, type RecipeInput, type RecipeKind, type Role, type Slot, type Style } from '../../domain/food/food'
import { readIngredients, toIngredients, writeIngredients } from '../../domain/food/readIngredients'
import { Dialog, readForm } from '../Dialog'
import { dishOfRecipe, suggestDish } from './drawings'
import { PictureField, type Choice } from './PictureField'
import { photoOf, type Kitchen } from './useFood'

const KIND_NAMES: Record<RecipeKind, string> = { meal: 'Complete meal', component: 'Part of a plate', snack: 'Snack' }
const ROLE_NAMES: Record<Role, string> = { protein: 'Protein', carbs: 'Rice, potato, bread…', vegetable: 'Vegetable', sauce: 'Sauce' }

type Props = {
  repository: Repository
  kitchen: Kitchen
  recipe: Recipe | null // null adds a new one
  onClose: () => void
  onSave: (changes: Changes) => Promise<string | null>
  onDelete: (recipe: Recipe) => Promise<string | null>
}

/** Writes a recipe. Only the name is needed: the rest can wait, and nothing is guessed meanwhile. */
export function RecipeDialog({ repository, kitchen, recipe, onClose, onSave, onDelete }: Props) {
  const [kind, setKind] = useState<RecipeKind>(recipe?.kind ?? 'meal')
  const [text, setText] = useState(recipe ? writeIngredients(recipe.ingredients, kitchen.foodsById) : '')
  const [name, setName] = useState(recipe?.name ?? '')
  const [role, setRole] = useState<Role>(recipe?.role ?? 'protein')
  const [picture, setPicture] = useState<Choice>(() => {
    // The suggestion is stored too. It counts as your own choice only when it is a different drawing.
    const chosen = recipe?.drawing ? dishOfRecipe(recipe, kitchen.foodsById) : null
    const followed = recipe && dishOfRecipe({ ...recipe, drawing: null }, kitchen.foodsById)
    return { drawing: chosen === followed ? null : chosen, photoId: recipe?.photoId ?? null, upload: null }
  })
  const everyFood = useMemo(() => [...kitchen.foodsById.values()], [kitchen])
  const lines = useMemo(() => readIngredients(text, everyFood), [text, everyFood])

  const suggested = suggestDish({ name, role: kind === 'component' ? role : null }, lines.flatMap((line) => ('food' in line ? [line.food.name] : [])))

  return (
    <Dialog
      title={recipe ? 'Edit recipe' : 'New recipe'}
      onClose={onClose}
      danger={recipe ? { label: 'Delete', confirm: 'Delete? Planned meals keep their ingredients.', run: () => onDelete(recipe) } : undefined}
      onSubmit={async (form) => {
        const { text: field, numberOrNull, all } = readForm(form)
        const unread = lines.find((line) => 'problem' in line)
        if (unread && 'problem' in unread) throw new Error(`"${unread.text}": ${unread.problem}`)
        const input: RecipeInput = {
          name: field('name'), kind, role: kind === 'component' ? (field('role') as Role) : null,
          slots: kind === 'snack' ? ['snack'] : (all('slots') as Slot[]), styles: all('styles') as Style[],
          servings: Number(field('servings')), prepMinutes: numberOrNull('prepMinutes'), cookMinutes: numberOrNull('cookMinutes'),
          ingredients: toIngredients(lines), steps: field('steps').split('\n'), kcal: numberOrNull('kcal'), protein: numberOrNull('protein'),
          fridgeDays: numberOrNull('fridgeDays'), freezerMonths: numberOrNull('freezerMonths'),
          office: all('traits').includes('office'), mealPrep: all('traits').includes('mealPrep'), favourite: all('traits').includes('favourite'),
          note: field('note'), source: field('source'), photoId: picture.upload?.id ?? picture.photoId, drawing: picture.drawing ?? (suggested === 'table' ? null : suggested),
        }
        const used = new Set(input.ingredients.map((i) => i.foodId))
        const owned = new Set(kitchen.foods.map((f) => f.id))
        const added = lines.flatMap((line) => ('food' in line && used.has(line.food.id) && !owned.has(line.food.id) ? [line.food] : []))
        // An image that nothing shows any more is not kept.
        const unused = recipe && recipe.photoId !== input.photoId ? recipe.photoId : null
        return onSave({ foods: [...new Set(added)], ...(picture.upload ? { photos: [picture.upload] } : {}), recipes: [recipe ? editRecipe(recipe, input) : createRecipe(input)], remove: { photos: photoOf(unused) } })
      }}
    >
      <label>Name<input name="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} autoComplete="off" /></label>
      <PictureField {...{ repository, name, suggested }} choice={picture} onChange={setPicture} />
      <fieldset className="chips">
        <legend>What it is</legend>
        {KINDS.map((k) => <label key={k}><input type="radio" name="kind" checked={k === kind} onChange={() => setKind(k)} />{KIND_NAMES[k]}</label>)}
      </fieldset>
      {kind === 'component' && <label>What it brings<select name="role" value={role} onChange={(e) => setRole(e.target.value as Role)}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_NAMES[r]}</option>)}</select></label>}
      {kind !== 'snack' && (
        <fieldset className="chips">
          <legend>When you eat it</legend>
          {SLOTS.map((slot) => <label key={slot}><input type="checkbox" name="slots" value={slot} defaultChecked={recipe ? recipe.slots.includes(slot) : slot === 'lunch' || slot === 'dinner'} />{slot}</label>)}
        </fieldset>
      )}
      <div className="row">
        <label>Servings<input name="servings" type="number" inputMode="numeric" min="1" max="50" defaultValue={recipe?.servings ?? 2} required /></label>
        <label>Prepare, min<input name="prepMinutes" type="number" inputMode="numeric" min="0" max="1440" defaultValue={recipe?.prepMinutes ?? ''} /></label>
        <label>Cook, min<input name="cookMinutes" type="number" inputMode="numeric" min="0" max="1440" defaultValue={recipe?.cookMinutes ?? ''} /></label>
      </div>
      <label>Ingredients for all the servings, one on each line<textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'200 g rice\n2 eggs\n1 tbsp olive oil'} /></label>
      {lines.length === 0 && <p className="hint">You can leave them for later. Without them it is a draft: it is never suggested, and it adds nothing to the shopping list.</p>}
      {lines.length > 0 && (
        <ul className="read-lines" aria-live="polite">
          {lines.map((line, i) => (
            <li key={i} className={'problem' in line ? 'unread' : undefined}>
              {'problem' in line ? `${line.text}: ${line.problem}` : `${line.food.name}, ${formatQuantity(line.quantity, line.food.unit)}${line.isNew ? '. New, so its calories are not known yet' : ''}`}
            </li>
          ))}
        </ul>
      )}
      <label>Steps, one on each line<textarea name="steps" rows={5} defaultValue={recipe?.steps.join('\n')} /></label>
      <fieldset className="chips">
        <legend>Also</legend>
        {([['favourite', 'Favourite'], ['mealPrep', 'Good to cook ahead'], ['office', 'Good for the office']] as const).map(([value, label]) => (
          <label key={value}><input type="checkbox" name="traits" value={value} defaultChecked={recipe?.[value] ?? false} />{label}</label>
        ))}
      </fieldset>
      <fieldset className="chips">
        <legend>Kind of cooking</legend>
        {STYLES.map((style) => <label key={style}><input type="checkbox" name="styles" value={style} defaultChecked={recipe?.styles.includes(style) ?? false} />{style}</label>)}
      </fieldset>
      <details className="fold">
        <summary>Storage, calories and source</summary>
        <div className="row">
          <label>Days in the fridge<input name="fridgeDays" type="number" inputMode="numeric" min="0" max="30" defaultValue={recipe?.fridgeDays ?? ''} /></label>
          <label>Months in the freezer<input name="freezerMonths" type="number" inputMode="numeric" min="0" max="24" defaultValue={recipe?.freezerMonths ?? ''} /></label>
        </div>
        <p className="hint">The plan never keeps cooked food in the fridge for more than 2 days, even if you write more. Write 0 months if it does not freeze well.</p>
        <div className="row">
          <label>Calories in a serving<input name="kcal" type="number" inputMode="numeric" min="0" max="20000" defaultValue={recipe?.kcal ?? ''} /></label>
          <label>Protein, g<input name="protein" type="number" inputMode="numeric" min="0" max="2000" defaultValue={recipe?.protein ?? ''} /></label>
        </div>
        <p className="hint">Leave them empty to add up the ingredients.</p>
        <label>Where it comes from<input name="source" defaultValue={recipe?.source} autoComplete="off" placeholder="A link, a book, your aunt" /></label>
        <label>Note<textarea name="note" rows={2} defaultValue={recipe?.note} /></label>
      </details>
    </Dialog>
  )
}
