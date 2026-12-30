import type { Repository } from '../../data/Repository'
import { Drawing, type Picture } from './drawings'
import { usePhoto } from './useFood'

/** The picture of a dish: your own image if it has one, otherwise its drawing. It is the same everywhere. `labelled` says which of the two it is. */
export function Cover({ repository, picture, labelled = false }: { repository: Repository; picture: Picture; labelled?: boolean }) {
  const photo = usePhoto(repository, picture.photoId)
  const image = photo ? <img className="dish-cover" src={photo.data} alt="" /> : <Drawing name={picture.name} dish={picture.dish} />
  if (!labelled) return image
  return (
    <figure className="dish-figure">
      {image}
      <figcaption>{photo === null ? 'Illustration, not a photo of this dish' : photo.origin === 'generated' ? 'Image made with AI, not a photo of this dish' : 'Your image'}</figcaption>
    </figure>
  )
}
