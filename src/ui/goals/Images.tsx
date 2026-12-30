import { useEffect, useRef, useState } from 'react'
import type { Repository } from '../../data/Repository'
import { MOST_IMAGES, moved, RATIOS, setImages, type AnnualGoal, type GoalImage } from '../../domain/annualGoal'
import type { Photo } from '../../domain/food/food'
import { rowsOf } from './collage'
import { Dialog } from '../Dialog'
import { readPicture } from '../food/PhotoField'
import { photoOf, usePhoto } from '../food/useFood'
import { messageOf } from '../usePlan'
import './goals.css'

/** What an image is called when you did not describe it. */
export const nameOf = (image: GoalImage, place: number, goal: AnnualGoal) => image.alt || `Image ${place + 1} for ${goal.title}`

/** Images shown whole, in rows that fill the width. */
export function Collage({ goal, images, repository }: { goal: AnnualGoal; images: GoalImage[]; repository: Repository }) {
  return (
    <div className="collage">
      {rowsOf(images.map((i) => i.ratio)).map((row) => (
        <div className="collage-row" key={row[0]}>{row.map((i) => <BoardImage key={images[i]!.photoId} repository={repository} image={images[i]!} name={nameOf(images[i]!, i, goal)} />)}</div>
      ))}
    </div>
  )
}

/** One image. It is asked for only when it is about to be seen. `isFilling` = it fills the tile it is in, instead of keeping its own shape. */
export function BoardImage({ repository, image, name, isFilling = false }: { repository: Repository; image: GoalImage; name: string; isFilling?: boolean }) {
  const place = useRef<HTMLSpanElement>(null)
  const [isNear, setIsNear] = useState(false)
  const photo = usePhoto(repository, isNear ? image.photoId : null)
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => { if (entry!.isIntersecting) setIsNear(true) }, { rootMargin: '400px' })
    watch.observe(place.current!)
    return () => watch.disconnect()
  }, [])
  return <span ref={place} className="tile-image" style={isFilling ? undefined : { flexGrow: image.ratio, aspectRatio: image.ratio }}>{photo && <img src={photo.data} alt={name} />}</span>
}

type Draft = GoalImage & { added: Photo | null }
type DialogProps = { goal: AnnualGoal; repository: Repository; onClose: () => void; onSave: (goal: AnnualGoal, added: Photo[], removed: Photo[]) => Promise<string | null> }

/** Adds, orders, replaces, describes and removes. Nothing leaves this device until you save. */
export function ImagesDialog({ goal, repository, onClose, onSave }: DialogProps) {
  const [images, setDraft] = useState<Draft[]>(() => goal.images.map((image) => ({ ...image, added: null })))
  const [problem, setProblem] = useState('')
  const [isReading, setIsReading] = useState(false)
  const change = (place: number, more: Partial<Draft>) => setDraft((list) => list.map((image, i) => (i === place ? { ...image, ...more } : image)))
  const read = async (file: File): Promise<Pick<Draft, 'photoId' | 'ratio' | 'added'>> => {
    const { data, ratio } = await readPicture(file, 1200, 280_000) // sharp on a Mac, and light enough for a page full of them
    if (ratio < RATIOS[0] || ratio > RATIOS[1]) throw new Error('This image is too long or too narrow. Crop it first.')
    const added: Photo = { id: crypto.randomUUID(), data, origin: 'upload' }
    return { photoId: added.id, ratio: Math.round(ratio * 1000) / 1000, added }
  }
  async function reading(action: () => Promise<void>) {
    setProblem('')
    setIsReading(true)
    await action().catch((cause) => setProblem(messageOf(cause)))
    setIsReading(false)
  }
  const add = (files: File[]) => reading(async () => {
    const free = MOST_IMAGES - images.length
    const problems = files.length > free ? [`A goal can have up to ${MOST_IMAGES} images, so only the first ${free} were added.`] : []
    for (const file of files.slice(0, free)) {
      await read(file).then((image) => setDraft((list) => [...list, { ...image, alt: '' }]), (cause) => problems.push(`${file.name}: ${messageOf(cause)}`))
    }
    setProblem(problems.join(' '))
  })
  /** Reads the files and forgets them, so the same one can be chosen again. */
  const chosen = (input: HTMLInputElement) => { const files = [...input.files ?? []]; input.value = ''; return files }

  return (
    <Dialog
      title={`Images for ${goal.title}`}
      onClose={onClose}
      onSubmit={async () => {
        if (isReading) return 'One moment: an image is still being read.'
        const kept = new Set(images.map((i) => i.photoId))
        return onSave(setImages(goal, images.map(({ added: _, ...image }) => image)), images.flatMap((i) => i.added ?? []), goal.images.filter((i) => !kept.has(i.photoId)).flatMap((i) => photoOf(i.photoId)))
      }}
    >
      {images.length < MOST_IMAGES && (
        <label className="file">
          Add images
          <input type="file" accept="image/*" multiple disabled={isReading} onChange={(e) => void add(chosen(e.currentTarget))} />
        </label>
      )}
      <p className="hint">From Pinterest, save the image to your photos first and then add it here: Cadence does not take images from other websites. Each one is stored privately, smaller, and without the place where it was taken.</p>
      {problem && <p role="alert" className="error">{problem}</p>}
      {isReading && <p className="hint" role="status">Reading…</p>}
      <ol className="arrange">
        {images.map((image, i) => (
          <li key={image.photoId} aria-label={`Image ${i + 1}`}>
            <Thumbnail repository={repository} image={image} />
            <div>
              <label>What it shows (optional)<input value={image.alt} maxLength={200} autoComplete="off" onChange={(e) => change(i, { alt: e.target.value })} /></label>
              <div className="actions">
                <button type="button" className="light" disabled={i === 0} onClick={() => setDraft(moved(images, i, i - 1))}>Earlier</button>
                <button type="button" className="light" disabled={i === images.length - 1} onClick={() => setDraft(moved(images, i, i + 1))}>Later</button>
                <label className="replace">Replace<input type="file" accept="image/*" className="visually-hidden" disabled={isReading} onChange={(e) => { const [file] = chosen(e.currentTarget); if (file) void reading(async () => change(i, await read(file))) }} /></label>
                <button type="button" className="light" onClick={() => setDraft(images.filter((_, at) => at !== i))}>Remove</button>
              </div>
            </div>
          </li>
        ))}
      </ol>
      {images.length > 1 && <p className="hint">The first image is the one on the board.</p>}
    </Dialog>
  )
}

function Thumbnail({ repository, image }: { repository: Repository; image: Draft }) {
  const stored = usePhoto(repository, image.added ? null : image.photoId)
  const data = (image.added ?? stored)?.data
  return data ? <img src={data} alt={image.alt} /> : <span className="arrange-empty" />
}
