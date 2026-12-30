import type { Repository } from '../../data/Repository'
import type { Book } from '../../domain/reading'
import { usePhoto } from '../food/useFood'

const LOOKS = 4
/** Your own image, or a plain cover with its title. Cadence never takes a cover from somewhere else. */
export function BookCover({ book, repository }: { book: Pick<Book, 'id' | 'title' | 'author' | 'photoId'>; repository: Repository }) {
  const photo = usePhoto(repository, book.photoId)
  if (photo) return <span className="book-cover"><img src={photo.data} alt="" /></span>
  const look = [...book.title].reduce((n, letter) => n + letter.codePointAt(0)!, 0) % LOOKS
  return <span className={`book-cover plain look-${look}`} aria-hidden="true"><b>{book.title}</b><small>{book.author}</small></span>
}
