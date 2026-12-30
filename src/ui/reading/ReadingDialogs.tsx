import { useRef, useState } from 'react'
import type { Changes, Repository } from '../../data/Repository'
import { uncountReading } from '../../data/uncountReading'
import { formatDate, formatMinutes, nowInstant, type IsoDate } from '../../domain/dates'
import type { Photo } from '../../domain/food/food'
import {
  afterCorrection, BOOK_STATUSES, cleanReadingSettings, countForRoutine, createBook, editBook, editReading, endOf, LANGUAGES, LEVELS, logReading, moveInQueue, placeIn, placeText, routesOf, sessionsOf, shareOf, speedIn, twinOf, USUAL_GENRES,
  type Book, type Language, type Level, type ReadingSession, type Status, type Window,
} from '../../domain/reading'
import { halfReachedOn, middleTo, planOf, readingDates, replan } from '../../domain/readingPlan'
import { ConfirmButton, Dialog, readForm } from '../Dialog'
import { PhotoField } from '../food/PhotoField'
import { photoOf } from '../food/useFood'
import { useSheet } from '../useSheet'
import { BookCover } from './BookCover'
import type { Shelf } from './useReading'
import { aboutTarget, dayOf, WEEKDAYS, whenDone, whenPlanned } from './words'

export type ReadingRequest = { kind: 'book' | 'edit' | 'log' | 'session' | 'review'; id: string } | { kind: 'new' } | { kind: 'settings' }
type Props = { request: ReadingRequest; shelf: Shelf; repository: Repository; today: IsoDate; save: (changes: Changes) => Promise<string | null>; onOpen: (request: ReadingRequest) => void; onClose: () => void }

export function ReadingDialogs(props: Props) {
  const { request, shelf: { reading } } = props
  if (request.kind === 'settings') return <SettingsDialog {...props} />
  if (request.kind === 'new') return <BookDialog key="new" {...props} book={null} />
  const session = request.kind === 'session' ? reading.sessions.find((s) => s.id === request.id) ?? null : null
  const book = reading.books.find((b) => b.id === (session?.bookId ?? request.id))
  if (!book) return null
  if (request.kind === 'book') return <BookSheet key={`book ${book.id}`} {...props} book={book} />
  if (request.kind === 'edit') return <BookDialog key={`edit ${book.id}`} {...props} book={book} />
  if (request.kind === 'review') return <ReviewDialog key={`review ${book.id}`} {...props} book={book} />
  return <SessionDialog key={`log ${request.id}`} {...props} book={book} session={session} />
}

/** One book: where you are, when it may end, everything you logged, and what you can do with it. */
function BookSheet({ book, shelf: { reading, forecast, estimates }, repository, today, save, onOpen, onClose }: Props & { book: Book }) {
  const { sheet, leave } = useSheet(onClose)
  const [problem, setProblem] = useState('')
  const sessions = sessionsOf(book, reading.sessions).reverse()
  const [f, estimate] = [forecast.get(book.id), estimates.get(book.id)]
  const run = async (changes: Changes) => setProblem((await save(changes)) ?? '')
  const set = (more: Partial<Book>) => run({ books: replan(reading, [{ ...book, ...more }], today) })
  const turn = (by: 1 | -1) => run({ books: replan(reading, moveInQueue(reading.books, book.id, by), today) })
  const remove = async () => {
    const failed = await save({ activities: await uncountReading(repository, reading.sessions, sessions), remove: { books: [book], photos: photoOf(book.photoId) } })
    if (failed) setProblem(failed)
    else await leave()
  }
  const half = halfReachedOn(book, reading.sessions)
  const isStarted = book.status !== 'want'
  const queue = reading.books.filter((b) => b.status === 'want').sort((a, b) => a.position - b.position)
  const at = queue.findIndex((b) => b.id === book.id)
  const facts = [LANGUAGES[book.language], book.genre, book.level && LEVELS[book.level]].filter(Boolean).join(', ')
  return (
    <dialog {...sheet}>
      <div className="sheet">
        <h2 id="dialog-title">{book.title}</h2>
        <div className="sheet-fields stack">
          <div className="book-top">
            <BookCover {...{ book, repository }} />
            <div>
              {book.author && <p>{book.author}</p>}
              <p className="hint">{facts}</p>
              <p><strong>{book.status === 'finished' ? `Completed${book.finishedOn ? ` on ${dayOf(book.finishedOn, today)}` : ''}` : book.status === 'dnf' ? `Did not finish, ${placeText(book, reading.sessions).toLowerCase()}` : book.status === 'want' ? `Number ${at + 1} in your queue` : placeText(book, reading.sessions)}</strong></p>
              {book.startedOn && <p className="hint">Started on {dayOf(book.startedOn, today)}</p>}
              {half && <p className="hint">Halfway on {dayOf(half, today)}</p>}
            </div>
          </div>
          {estimate && <p><strong>{whenPlanned(estimate, (shareOf(book, reading.sessions) ?? 0) >= 0.5, today)}</strong></p>}
          {f && <p className={estimate ? 'hint' : undefined}>{whenDone(book, f, today, estimate?.by === 'records')}{estimate?.by === 'plan' && book.targetOn && ` ${aboutTarget(book, f, today)}`}</p>}
          {isStarted && (
            <section aria-label="What you thought of it">
              <StarField value={book.rating} onChange={(rating) => void run({ books: [{ ...book, rating }] })} />
              {book.review && <p className="book-note">{book.review}</p>}
              <button className="link" onClick={() => onOpen({ kind: 'review', id: book.id })}>{book.review ? 'Edit your review' : 'Write a review'}</button>
            </section>
          )}
          {book.note && <section><h3>Your notes</h3><p className="book-note">{book.note}</p></section>}
          <div className="actions">
            {book.status === 'want' && <button className="small" onClick={() => void set({ status: 'reading' })}>Start reading</button>}
            {(book.status === 'paused' || book.status === 'dnf' || book.status === 'finished') && <button className="small" onClick={() => void set({ status: 'reading', finishedOn: null })}>Go on reading</button>}
            {book.status === 'reading' && <button className="small" onClick={() => void set({ status: 'paused' })}>Pause</button>}
            {book.status === 'reading' && <ConfirmButton label="I finished it" confirm="Finished today?" isGood disabled={false} onConfirm={() => void set({ status: 'finished', finishedOn: today })} />}
            {(book.status === 'reading' || book.status === 'paused') && <button className="light" onClick={() => void set({ status: 'dnf' })}>I will not finish it</button>}
            {book.status === 'want' && at > 0 && <button className="light" onClick={() => void turn(-1)}>Earlier</button>}
            {book.status === 'want' && at < queue.length - 1 && <button className="light" onClick={() => void turn(1)}>Later</button>}
            <button className="light" onClick={() => onOpen({ kind: 'edit', id: book.id })}>Edit book</button>
          </div>
          {problem && <p role="alert" className="error">{problem}</p>}
          {sessions.length > 0 && (
            <section>
              <h3>What you read</h3>
              <ul className="reading-log">
                {sessions.map((s) => (
                  <li key={s.id}><button onClick={() => onOpen({ kind: 'session', id: s.id })}>
                    <span>{formatDate(s.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                    <strong>{book.unit === 'percent' ? `${s.fromAt}% to ${s.toAt}%` : `${s.fromAt} to ${s.toAt}`}</strong>
                    <span>{s.minutes === null ? 'Not timed' : formatMinutes(s.minutes)}</span>
                  </button></li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="row end sheet-actions">
          <ConfirmButton label="Delete" confirm={sessions.length > 0 ? 'Delete it and its sessions?' : 'Delete for good?'} disabled={false} onConfirm={() => void remove()} />
          <button className="light" onClick={() => void leave()}>Close</button>
          {book.status !== 'finished' && book.status !== 'dnf' && <button className="primary" onClick={() => onOpen({ kind: 'log', id: book.id })}>Log reading</button>}
        </div>
      </div>
    </dialog>
  )
}

export const Stars = ({ of }: { of: number }) => <span className="stars" role="img" aria-label={`${of} of 5 stars`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= of ? 'on' : undefined} />)}</span>

/** One to five stars. The one you already gave takes it away again. */
function StarField({ value, onChange }: { value: number | null; onChange: (rating: number | null) => void }) {
  return (
    <div className="star-field" role="group" aria-label="Your rating">
      {[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} aria-pressed={value === n} aria-label={`${n} of 5 stars`} className={value !== null && n <= value ? 'on' : undefined} onClick={() => onChange(value === n ? null : n)}><i /></button>)}
      <span className="hint">{value === null ? 'Not rated' : `${value} of 5`}</span>
    </div>
  )
}

/** What you thought of a book. Nobody else sees it. */
function ReviewDialog({ book, save, onClose }: Props & { book: Book }) {
  const [rating, setRating] = useState(book.rating)
  return (
    <Dialog title={book.title} submitLabel="Save review" onClose={onClose} onSubmit={async (form) => { const { text } = readForm(form); return save({ books: [{ ...book, rating, review: text('review').trim(), note: text('note').trim() }] }) }}>
      <StarField value={rating} onChange={setRating} />
      <label>Review (optional)<textarea name="review" rows={6} maxLength={4000} defaultValue={book.review} autoFocus /></label>
      <label>Notes (optional)<textarea name="note" rows={3} maxLength={2000} defaultValue={book.note} /></label>
      <p className="hint">Only you can read this.</p>
    </Dialog>
  )
}

function BookDialog({ book, shelf: { reading, estimates }, today, save, onClose }: Props & { book: Book | null }) {
  const [unit, setUnit] = useState<Book['unit']>(book?.unit ?? 'pages')
  const [status, setStatus] = useState<Status>(book?.status ?? 'want')
  const [photo, setPhoto] = useState<Photo | null | undefined>(undefined)
  const own = book ? readingDates(reading, planOf(reading, today)).filter((d) => d.book.id === book.id && !d.isReached) : []
  const [halfOn, setHalfOn] = useState(own.find((d) => d.kind === 'half')?.date ?? book?.halfOn ?? '')
  const [targetOn, setTargetOn] = useState(own.find((d) => d.kind === 'finish')?.date ?? book?.targetOn ?? '')
  const [moves, setMoves] = useState(true)
  const asked = useRef<string | null>(null) // the book that you were asked about. Saving again is the answer
  const hasSessions = book !== null && sessionsOf(book, reading.sessions).length > 0
  const [rating, setRating] = useState(book?.rating ?? null)
  const isOpen = status !== 'finished' && status !== 'dnf'
  const queue = planOf(reading, today)
  const later = book && queue.some((e) => e.book.id === book.id) ? queue.length - 1 - queue.findIndex((e) => e.book.id === book.id) : 0
  const genres = [...new Set([...reading.settings.genres, ...reading.books.map((b) => b.genre).filter(Boolean), ...USUAL_GENRES])]
  return (
    <Dialog
      title={book ? 'Edit book' : 'Add a book'}
      onClose={onClose}
      onSubmit={async (form) => {
        const { text, textOrNull, numberOrNull } = readForm(form)
        const input = {
          title: text('title'), author: text('author'), language: text('language') as Language, genre: text('genre'), unit, total: numberOrNull('total'), startAt: numberOrNull('startAt') ?? book?.startAt ?? 0, status,
          startedOn: textOrNull('startedOn'), halfOn: isOpen ? halfOn || null : book?.halfOn ?? null, targetOn: isOpen ? targetOn || null : book?.targetOn ?? null, finishedOn: textOrNull('finishedOn'), rating: status === 'want' ? book?.rating ?? null : rating, review: status === 'want' ? book?.review ?? '' : text('review'),
          level: textOrNull('level') as Level | null, note: text('note'), photoId: photo ? photo.id : photo === null ? null : book?.photoId ?? null,
        }
        const changed = book ? editBook(book, input, reading.sessions) : createBook(input, reading.books)
        const twin = book && book.title === changed.title && book.author === changed.author ? null : twinOf(changed, reading.books.filter((b) => b.id !== book?.id))
        if (twin && asked.current !== twin.id) {
          asked.current = twin.id
          return `You already have ${twin.title}, in ${BOOK_STATUSES[twin.status]}. If this is another one, or you are reading it again, save it again.`
        }
        return save({ ...(photo ? { photos: [photo] } : {}), books: replan(reading, [changed], today, !moves), ...(photo !== undefined && book?.photoId ? { remove: { photos: photoOf(book.photoId) } } : {}) })
      }}
    >
      <label>Title<input name="title" defaultValue={book?.title} maxLength={300} required autoFocus={!book} autoComplete="off" /></label>
      <label>Author (optional)<input name="author" defaultValue={book?.author} maxLength={200} autoComplete="off" /></label>
      <div className="row">
        <label>Language<select name="language" defaultValue={book?.language ?? reading.settings.languages[0] ?? 'es'}>{Object.entries(LANGUAGES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
        <label>Genre (optional)<input name="genre" defaultValue={book?.genre} maxLength={60} list="genres" autoComplete="off" /></label>
      </div>
      <datalist id="genres">{genres.map((g) => <option key={g} value={g} />)}</datalist>
      <fieldset className="chips plain">
        <legend>How you follow it</legend>
        <label><input type="radio" name="unit" checked={unit === 'pages'} disabled={hasSessions} onChange={() => setUnit('pages')} />Pages</label>
        <label><input type="radio" name="unit" checked={unit === 'percent'} disabled={hasSessions} onChange={() => setUnit('percent')} />Percent, for an ebook</label>
      </fieldset>
      <div className="row">
        <label>{unit === 'pages' ? 'Pages in your edition' : 'Its pages, if you know them'}<input name="total" type="number" inputMode="numeric" min={1} max={20000} defaultValue={book?.total ?? ''} /></label>
        {!hasSessions && <label>{unit === 'pages' ? 'Page you are on' : 'Percent you are at'}<input name="startAt" type="number" inputMode="numeric" min={0} max={unit === 'percent' ? 100 : 20000} defaultValue={book?.startAt || ''} placeholder="0" /></label>}
      </div>
      <p className="hint">Editions have different pages, so look at the last one of yours. Leave it empty if you do not know it.</p>
      <label>Shelf<select value={status} onChange={(e) => setStatus(e.target.value as Status)}>{Object.entries(BOOK_STATUSES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      <div className="row">
        <label>Started (optional)<input name="startedOn" type="date" defaultValue={book?.startedOn ?? ''} /></label>
        {status === 'finished' && <label>Finished (optional)<input name="finishedOn" type="date" max={today} defaultValue={book?.finishedOn ?? ''} /></label>}
      </div>
      {isOpen && (
        <fieldset className="plain stack">
          <legend>When you think you will be there</legend>
          <div className="row">
            <label>Halfway (optional)<input type="date" value={halfOn} max={targetOn || undefined} onChange={(e) => setHalfOn(e.target.value)} /></label>
            <label>Estimated finish (optional)<input type="date" value={targetOn} onChange={(e) => { setTargetOn(e.target.value); if (!halfOn && e.target.value) setHalfOn(middleTo(e.target.value, reading.books, book?.id ?? null, today)); if (!e.target.value) setHalfOn('') }} /></label>
          </div>
          <p className="hint">Both show in your calendar and take no time from it. They are estimates, so a day that passes just moves on.{estimates.get(book?.id ?? '')?.by === 'records' && ' Now your sessions say more than these days, so the calendar follows them.'}</p>
          {later > 0 && <label className="tick"><input type="checkbox" checked={moves} onChange={(e) => setMoves(e.target.checked)} />Move the {later === 1 ? 'book' : `${later} books`} after it by the same days</label>}
        </fieldset>
      )}
      {status !== 'want' && <><StarField value={rating} onChange={setRating} /><label>Review (optional)<textarea name="review" rows={3} maxLength={4000} defaultValue={book?.review} /></label></>}
      <label>How demanding it looks to you<select name="level" defaultValue={book?.level ?? ''}><option value="">Not decided</option>{Object.entries(LEVELS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      <PhotoField label="Cover" hasPhoto={Boolean(book?.photoId)} photo={photo} onChange={setPhoto} />
      <label>Notes (optional)<textarea name="note" rows={3} maxLength={2000} defaultValue={book?.note} /></label>
    </Dialog>
  )
}

/** Where you began is known, so the first thing to write is where you stopped. */
const startHere = (field: HTMLInputElement | null) => field?.setAttribute('autofocus', '')

/** Writes down what you read, or corrects it. The bookmark, your speed and every forecast follow from it. */
function SessionDialog({ book, session, shelf: { reading, activities, routines }, repository, today, save, onClose }: Props & { book: Book; session: ReadingSession | null }) {
  const [date, setDate] = useState(session?.date ?? today)
  const [to, setTo] = useState(session ? String(session.toAt) : '')
  const [isFinished, setFinished] = useState<boolean | null>(null) // null = by the last page
  const end = endOf(book)
  const reachesEnd = end !== null && Number(to) === end
  const planned = session === null ? activities.find((a) => a.routineId !== null && a.routineId === reading.settings.routineId && a.plannedDate === date && (a.status === 'open' || a.status === 'completed')) : undefined
  const routine = planned && routines.find((r) => r.id === planned.routineId)
  const linkedTo = (id: string) => reading.sessions.filter((s) => s.activityId === id)
  const unit = book.unit === 'percent' ? 'percent' : 'page'
  /** The book, if what ended it is not there any more. */
  const bookAfter = (sessions: ReadingSession[]): Changes => {
    const own = afterCorrection(book, reading.sessions, sessions)
    return own === book ? {} : { books: replan({ ...reading, sessions }, [own], today) }
  }
  const erase = async (gone: ReadingSession) => save({
    ...bookAfter(reading.sessions.filter((s) => s.id !== gone.id)), activities: await uncountReading(repository, reading.sessions, [gone]), remove: { readingSessions: [gone] },
  })
  return (
    <Dialog
      title={session ? 'Edit what you read' : book.title}
      submitLabel={session ? 'Save' : 'Log it'}
      onClose={onClose}
      danger={session ? { label: 'Delete', confirm: 'Delete for good?', run: () => erase(session) } : undefined}
      onSubmit={async (form) => {
        const { numberOrNull, text } = readForm(form)
        const input = { date, fromAt: numberOrNull('fromAt') ?? 0, toAt: Number(to), minutes: numberOrNull('minutes') }
        const now = nowInstant()
        if (session) {
          const changed = editReading(session, book, input, today)
          const activity = activities.find((a) => a.id === session.activityId)
          const before = activity ? linkedTo(activity.id) : []
          return save({ ...bookAfter(reading.sessions.map((s) => (s.id === session.id ? changed : s))), readingSessions: [changed], ...(activity ? { activities: [countForRoutine(activity, before.map((s) => (s.id === session.id ? changed : s)), before, now)] } : {}) })
        }
        const logged = logReading(book, input, isFinished ?? reachesEnd, now, today)
        const activity = planned && text('routine') ? planned : undefined
        const own = { ...logged.session, activityId: activity?.id ?? null }
        return save({ books: replan(reading, [logged.book], today), readingSessions: [own], ...(activity ? { activities: [countForRoutine(activity, [...linkedTo(activity.id), own], linkedTo(activity.id), now)] } : {}) })
      }}
    >
      <div className="row">
        <label>From {unit}<input name="fromAt" type="number" inputMode="numeric" min={0} max={end ?? 20000} defaultValue={session?.fromAt ?? placeIn(book, reading.sessions)} required /></label>
        <label>To {unit}<input type="number" inputMode="numeric" min={1} max={end ?? 20000} value={to} onChange={(e) => setTo(e.target.value)} required ref={startHere} /></label>
      </div>
      <label>Minutes (optional)<input name="minutes" type="number" inputMode="numeric" min={1} max={720} defaultValue={session?.minutes ?? ''} /></label>
      <p className="hint">Without a time the bookmark moves, and your speed stays as it is.</p>
      <label>Day<input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} required /></label>
      {!session && <label className="tick"><input type="checkbox" checked={isFinished ?? reachesEnd} onChange={(e) => setFinished(e.target.checked)} />I finished the book</label>}
      {routine && <label className="tick"><input type="checkbox" name="routine" value="yes" defaultChecked />Count it for “{routine.title}” that day</label>}
    </Dialog>
  )
}

/** What makes a forecast yours: the journeys you can read in, other time, your speed and what you like. */
function SettingsDialog({ shelf: { reading, days, routines }, save, onClose }: Props) {
  const { settings } = reading
  const [windows, setWindows] = useState(settings.windows)
  const routes = routesOf(days)
  const spoken = (Object.keys(LANGUAGES) as Language[]).filter((l) => reading.books.some((b) => b.language === l) || settings.languages.includes(l) || settings.speeds[l] !== undefined)
  return (
    <Dialog
      title="How you read"
      onClose={onClose}
      onSubmit={async (form) => {
        const { text, textOrNull, numberOrNull, all } = readForm(form)
        const known = new Set(routes.map((r) => r.id))
        const picked = all('languages') as Language[]
        return save({ readingSettings: cleanReadingSettings({
          ...settings,
          windows: Object.fromEntries(Object.entries(windows).filter(([id]) => known.has(id))),
          homeMinutes: WEEKDAYS.map((_, i) => numberOrNull(`home${i}`) ?? 0),
          speeds: Object.fromEntries(Object.entries({ ...settings.speeds, ...Object.fromEntries(spoken.map((l) => [l, numberOrNull(`speed ${l}`)])) }).filter(([, n]) => n !== null)),
          genres: text('genres').split(','),
          languages: [...settings.languages.filter((l) => picked.includes(l)), ...picked.filter((l) => !settings.languages.includes(l))],
          routineId: textOrNull('routine'),
        }) })
      }}
    >
      <fieldset className="plain stack">
        <legend>On the way</legend>
        {routes.length === 0 && <p className="hint">Your usual week has no journeys yet. Add them in More, Your usual week.</p>}
        {routes.map((r) => {
          const own = windows[r.id]
          const change = (more: Partial<Window>) => setWindows({ ...windows, [r.id]: { ...(own ?? { minutes: 0, isDriving: false }), ...more } })
          return (
            <div key={r.id} className="journey">
              <label>{r.name}: minutes you can read, of {r.minutes}<input type="number" inputMode="numeric" min={0} max={r.minutes} value={own?.isDriving ? 0 : own?.minutes ?? ''} disabled={own?.isDriving} placeholder="Not decided" onChange={(e) => (e.target.value === '' ? setWindows(Object.fromEntries(Object.entries(windows).filter(([id]) => id !== r.id))) : change({ minutes: Number(e.target.value) }))} /></label>
              <label className="tick"><input type="checkbox" checked={own?.isDriving ?? false} onChange={(e) => change({ isDriving: e.target.checked })} />I drive or ride, so I cannot read</label>
            </div>
          )
        })}
        {routes.length > 0 && <p className="hint">Each way. Changing trains or standing up takes time too, so it is rarely all of it. Nothing is added to your calendar.</p>}
      </fieldset>
      <fieldset className="plain home-time">
        <legend>Other time you want to read, in minutes</legend>
        {WEEKDAYS.map((name, i) => <label key={name}>{name.slice(0, 3)}<input name={`home${i}`} type="number" inputMode="numeric" min={0} max={600} defaultValue={settings.homeMinutes[i] || ''} placeholder="0" /></label>)}
      </fieldset>
      {spoken.length > 0 && (
        <fieldset className="plain stack">
          <legend>Pages in an hour</legend>
          <div className="speeds">{spoken.map((l) => {
            const measured = speedIn(l, { ...reading, settings: { ...settings, speeds: {} } })
            return <label key={l}>{LANGUAGES[l]}<input name={`speed ${l}`} type="number" inputMode="numeric" min={1} max={500} defaultValue={settings.speeds[l] ?? ''} placeholder={measured ? `${Math.round(measured.perHour)}, from your sessions` : 'Not known yet'} /></label>
          })}</div>
          <p className="hint">Leave it empty and it follows your own sessions. A number here wins over them.</p>
        </fieldset>
      )}
      <label>Genres you like, the first one most<input name="genres" defaultValue={settings.genres.join(', ')} maxLength={600} autoComplete="off" placeholder={USUAL_GENRES.slice(0, 3).join(', ')} /></label>
      <fieldset className="chips plain">
        <legend>Languages you want to read in</legend>
        {Object.entries(LANGUAGES).map(([key, name]) => <label key={key}><input type="checkbox" name="languages" value={key} defaultChecked={settings.languages.includes(key as Language)} />{name}</label>)}
      </fieldset>
      <label>Your reading routine<select name="routine" defaultValue={routines.some((r) => r.id === settings.routineId) ? settings.routineId! : ''}><option value="">None</option>{routines.filter((r) => r.category === 'learning' || r.category === 'personal').map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
      <p className="hint">When you log a book on its day, that session is marked as done, and never written twice.</p>
    </Dialog>
  )
}
