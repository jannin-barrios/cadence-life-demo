import { useState } from 'react'
import { MAX_PHOTO, type Photo } from '../../domain/food/food'
import { messageOf } from '../usePlan'

type Picture = { data: string; ratio: number } // ratio = width divided by height

/** Makes a picture small before it is stored. Drawing it again also removes the place where it was taken. */
export async function readPicture(file: File, longestSide: number, longestData = MAX_PHOTO): Promise<Picture> {
  const picture = await createImageBitmap(file).catch(() => { throw new Error('This picture could not be read. Try a JPEG or PNG.') })
  const scale = Math.min(1, longestSide / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height)
  for (const quality of [0.82, 0.7, 0.55, 0.4]) {
    const data = canvas.toDataURL('image/jpeg', quality)
    if (data.length <= longestData) return { data, ratio: picture.width / picture.height }
  }
  throw new Error('This picture is too detailed to store. Try another one.')
}
export const shrink = (file: File) => readPicture(file, 900).then(({ data }) => data)

type Props = {
  label?: string
  hasPhoto: boolean
  /** A new photo, null to remove the current one, or undefined when nothing changed. */
  photo: Photo | null | undefined
  onChange: (photo: Photo | null | undefined) => void
}

export function PhotoField({ label = 'Photo', hasPhoto, photo, onChange }: Props) {
  const [problem, setProblem] = useState('')
  const isShown = photo ? true : hasPhoto && photo === undefined
  return (
    <div className="photo-field">
      {photo && <img src={photo.data} alt="The photo you chose" />}
      <label className="file">
        {isShown ? `Change the ${label.toLowerCase()}` : `${label} (optional)`}
        <input type="file" accept="image/*" onChange={async (event) => {
          const file = event.target.files?.[0]
          setProblem('')
          if (file) await shrink(file).then((data) => onChange({ id: crypto.randomUUID(), data, origin: 'upload' }), (cause) => setProblem(messageOf(cause)))
        }} />
      </label>
      {isShown && <button type="button" className="link" onClick={() => onChange(hasPhoto ? null : undefined)}>Remove the {label.toLowerCase()}</button>}
      {problem && <p role="alert" className="hint">{problem}</p>}
    </div>
  )
}
