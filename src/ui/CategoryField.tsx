import { useState } from 'react'
import { CATEGORIES, type Category } from '../domain/activity'
import { EXERCISES, NOT_TRAINING, type Movement } from '../domain/exercise'

/** The area of life. With `exercise`, movement also asks which kind it is, because a weekly goal can count some kinds and not others. */
export function CategoryField({ initial = 'personal', exercise, onChange }: { initial?: Category; exercise?: { initial: Movement | null; onChange?: (kind: Movement | null) => void }; onChange?: (category: Category) => void }) {
  const [chosen, setChosen] = useState<Category>(initial)
  return (
    <>
      <fieldset className="chips">
        <legend>Area</legend>
        {CATEGORIES.map((category) => (
          <label key={category}>
            <input type="radio" name="category" value={category} checked={category === chosen} onChange={() => { setChosen(category); onChange?.(category) }} />
            {category}
          </label>
        ))}
      </fieldset>
      {exercise && chosen === 'movement' && (
        <label>
          Kind of exercise
          <select name="exercise" defaultValue={exercise.initial ?? ''} onChange={(e) => exercise.onChange?.((e.target.value || null) as Movement | null)}>
            <option value="">Not said</option>
            {Object.entries(EXERCISES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            <optgroup label="Not a training session">{Object.entries(NOT_TRAINING).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</optgroup>
          </select>
        </label>
      )}
    </>
  )
}
