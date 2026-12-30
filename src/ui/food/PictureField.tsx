import { useState } from 'react'
import type { Repository } from '../../data/Repository'
import type { Photo } from '../../domain/food/food'
import { messageOf } from '../usePlan'
import { Cover } from './Cover'
import { DISH_NAMES, Drawing, nameOfDish, type Dish } from './drawings'
import { shrink } from './PhotoField'

/** What the recipe will show. A drawing of null follows the suggestion. */
export type Choice = { drawing: Dish | null; photoId: string | null; upload: Photo | null }

type Props = { repository: Repository; name: string; suggested: Dish; choice: Choice; onChange: (choice: Choice) => void }

/** The picture of a recipe: the drawing that Cadence suggests, another one, or your own image. */
export function PictureField({ repository, name, suggested, choice, onChange }: Props) {
  const [isChoosing, setChoosing] = useState(false)
  const [problem, setProblem] = useState('')
  const { drawing, photoId, upload } = choice
  const dish = drawing ?? suggested
  const hasImage = upload !== null || photoId !== null
  const about = upload ? 'Your image. It is stored without the place where it was taken.' : photoId ? 'Your image.'
    : drawing ? `Illustration you chose: ${nameOfDish(drawing).toLowerCase()}.` : dish === 'table' ? 'Write a name or ingredients, and an illustration that fits appears here.' : `Suggested illustration: ${nameOfDish(dish).toLowerCase()}. It follows the name and the ingredients.`
  return (
    <fieldset className="picture-field">
      <legend>Picture</legend>
      <div className="picture-now">
        {upload ? <img className="dish-cover" src={upload.data} alt="The image you chose" /> : <Cover repository={repository} picture={{ name, dish, photoId }} />}
        <div>
          <p className="hint" aria-live="polite">{about}</p>
          <button type="button" className="link" aria-expanded={isChoosing} onClick={() => setChoosing(!isChoosing)}>{isChoosing ? 'Hide illustrations' : 'Choose an illustration'}</button>
          {(hasImage || drawing !== null) && <button type="button" className="link" onClick={() => onChange({ drawing: null, photoId: null, upload: null })}>Use the suggestion</button>}
        </div>
      </div>
      {isChoosing && (
        <div className="picture-choices" role="group" aria-label="Illustrations">
          {DISH_NAMES.map((key) => (
            <button key={key} type="button" aria-label={nameOfDish(key)} aria-pressed={!hasImage && key === dish} onClick={() => { onChange({ drawing: key, photoId: null, upload: null }); setChoosing(false) }}>
              <Drawing name={name} dish={key} />
            </button>
          ))}
        </div>
      )}
      <label className="file">
        {hasImage ? 'Use another image' : 'Or your own photo or image'}
        <input type="file" accept="image/*" onChange={async (event) => {
          const file = event.target.files?.[0]
          setProblem('')
          if (file) await shrink(file).then((data) => onChange({ drawing, photoId: null, upload: { id: crypto.randomUUID(), data, origin: 'upload' } }), (cause) => setProblem(messageOf(cause)))
        }} />
      </label>
      {problem && <p role="alert" className="hint">{problem}</p>}
    </fieldset>
  )
}
