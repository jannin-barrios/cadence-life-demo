import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Changes, Repository } from '../../data/Repository'
import { addDays, formatDate, formatMinutes, weekOf, type IsoDate } from '../../domain/dates'
import { chancesOn, homeMinutesOn, LANGUAGES, placeText, readBetween, shareOf, speedIn, suggestNext, type Book, type Language } from '../../domain/reading'
import { toTime } from '../../domain/days'
import { Icon } from '../Icon'
import { Problem } from '../Problem'
import { BookCover } from './BookCover'
import { ReadingDialogs, Stars, type ReadingRequest } from './ReadingDialogs'
import './reading.css'
import { useReading, type Shelf } from './useReading'
import { dayOf, whenDone, whenPlanned } from './words'

/** Your shelves: what you read now, what comes next, what you finished, and when each one may end. `opened` = the book that the calendar pointed at. */
export function ReadingView({ repository, top, today, opened }: { repository: Repository; top: ReactNode; today: IsoDate; opened: string | null }) {
  const [request, setRequest] = useState<ReadingRequest | null>(null)
  const { data: shelf, error, reload, change } = useReading(repository, today)
  const save = (changes: Changes) => change(() => repository.save(changes))
  const books = shelf?.reading.books ?? []
  const shown = useRef<string | null>(null)
  useEffect(() => {
    if (shelf === null || opened === null || shown.current === opened) return
    shown.current = opened // once, so closing it leaves it closed
    setRequest({ kind: 'book', id: opened })
  }, [opened, shelf])
  const on = (status: Book['status']) => books.filter((b) => b.status === status).sort((a, b) => a.position - b.position)
  const finished = on('finished').sort((a, b) => (b.finishedOn ?? '').localeCompare(a.finishedOn ?? ''))
  const [open, next, paused, left] = [on('reading'), on('want'), on('paused'), on('dnf')]
  const show = (book: Book) => setRequest({ kind: 'book', id: book.id })
  const idea = shelf && suggestNext(shelf.reading)

  return (
    <div className="app reading-screen">
      <header>
        {top}
        <div className="heading"><h1>Reading</h1><p className="date">Your books, and when each one may end</p></div>
      </header>
      <main>
        <Problem message={error} onReload={() => void reload()} />
        {shelf === null && !error && <p className="hint loading">Loading your books…</p>}
        {shelf && books.length === 0 && <div className="panel empty"><Icon name="learning" /><h2>Your shelf is empty</h2><p>Add the book you are reading, or one that you want to read. Log what you read, and Cadence works out when you may finish.</p></div>}
        {shelf && books.length > 0 && (
          <>
            <section>
              <h2>Currently reading</h2>
              {open.length === 0 && <div className="panel empty"><p>No open book. Choose one from Up next and start it.</p></div>}
              <ul className="open-books">
                {open.map((book) => <OpenBook key={book.id} {...{ book, shelf, repository, today }} onOpen={() => show(book)} onLog={() => setRequest({ kind: 'log', id: book.id })} />)}
              </ul>
            </section>
            <div className="reading-halves">
              <div>
                {next.length > 0 && (
                  <section>
                    <h2>Up next<small>{next.length}</small></h2>
                    {idea && <p className="idea">A good next one: <button className="link" onClick={() => show(idea.book)}>{idea.book.title}</button>, because {idea.reasons.join(' and ')}.</p>}
                    <Books {...{ repository }} books={next} onOpen={show} about={(b) => LANGUAGES[b.language]} />
                  </section>
                )}
                {paused.length > 0 && <section><h2>Paused</h2><Books {...{ repository }} books={paused} onOpen={show} about={(b) => placeText(b, shelf.reading.sessions)} /></section>}
                {finished.length > 0 && <section><h2>Completed<small>{finished.length}</small></h2><Books {...{ repository }} books={finished} onOpen={show} about={(b) => (b.finishedOn ? formatDate(b.finishedOn, { month: 'short', year: 'numeric' }) : 'No date')} hasStars /></section>}
                {left.length > 0 && <section><h2>Did not finish</h2><Books {...{ repository }} books={left} onOpen={show} about={(b) => placeText(b, shelf.reading.sessions)} hasStars /></section>}
              </div>
              <div>
                <Today {...{ shelf, today }} onSettings={() => setRequest({ kind: 'settings' })} />
                <Forecasts {...{ shelf, today }} books={[...open, ...next]} onOpen={show} onSettings={() => setRequest({ kind: 'settings' })} />
                <ThisWeek {...{ shelf, today }} />
              </div>
            </div>
          </>
        )}
      </main>
      <button className="primary quick-add" onClick={() => setRequest({ kind: 'new' })}>Add book</button>
      {request && shelf && <ReadingDialogs {...{ request, shelf, repository, today, save }} onOpen={setRequest} onClose={() => setRequest((now) => (now === request ? null : now))} />}
    </div>
  )
}

function OpenBook({ book, shelf: { reading, forecast, estimates }, repository, today, onOpen, onLog }: { book: Book; shelf: Shelf; repository: Repository; today: IsoDate; onOpen: () => void; onLog: () => void }) {
  const share = shareOf(book, reading.sessions)
  const [f, estimate] = [forecast.get(book.id), estimates.get(book.id)]
  return (
    <li className="panel open-book" aria-label={book.title}>
      <button className="cover-button" onClick={onOpen} aria-label={`Open ${book.title}`}><BookCover {...{ book, repository }} /></button>
      <div>
        <h3>{book.title}</h3>
        <p className="hint">{[book.author, LANGUAGES[book.language]].filter(Boolean).join(', ')}</p>
        {share !== null && <span className="read-line" aria-hidden="true"><i style={{ width: `${share * 100}%` }} /></span>}
        <p className="bookmark">{placeText(book, reading.sessions)}</p>
        {f && <p className="hint">{whenDone(book, f, today, estimate?.by === 'records')}</p>}
        {estimate && <p className="hint">{whenPlanned(estimate, share !== null && share >= 0.5, today)}</p>}
        <button className="small log-reading" onClick={onLog}>Log reading</button>
      </div>
    </li>
  )
}

function Books({ books, repository, about, hasStars = false, onOpen }: { books: Book[]; repository: Repository; about: (book: Book) => string; hasStars?: boolean; onOpen: (book: Book) => void }) {
  return (
    <ul className="book-shelf">
      {books.map((book) => (
        <li key={book.id}><button onClick={() => onOpen(book)}>
          <BookCover {...{ book, repository }} />
          <strong>{book.title}</strong>
          <span className="hint">{about(book)}</span>
          {hasStars && book.rating !== null && <Stars of={book.rating} />}
        </button></li>
      ))}
    </ul>
  )
}

/** The journeys of today. It only says where the time is: nothing is planned in it. */
function Today({ shelf: { reading, days, activities }, today, onSettings }: { shelf: Shelf; today: IsoDate; onSettings: () => void }) {
  const chances = chancesOn(today, days, activities.filter((a) => a.plannedDate === today), reading.settings)
  const useful = chances.filter((c) => c.minutes > 0)
  const home = homeMinutesOn(today, reading.settings)
  const total = useful.reduce((n, c) => n + c.minutes, home)
  return (
    <section className="reading-today">
      <h2>Time to read today<button className="link" onClick={onSettings}>Change</button></h2>
      <div className="panel reading-time">
        <p className="figure">{total > 0 ? formatMinutes(total) : 'None planned'}</p>
        {(useful.length > 0 || home > 0) && (
          <ul>
            {useful.map((c) => <li key={c.from}><span>{toTime(c.from)}</span>{c.title}<strong>{c.minutes} min</strong></li>)}
            {home > 0 && <li><span>Any time</span>At home<strong>{home} min</strong></li>}
          </ul>
        )}
        {chances.some((c) => c.undecided) && <p className="hint">You have not said yet how much of some journeys you can read.</p>}
        {total === 0 && !chances.some((c) => c.undecided) && <p className="hint">No journeys with reading time today. Reading anyway always counts.</p>}
      </div>
    </section>
  )
}

function Forecasts({ shelf: { reading, forecast, habit, estimates }, today, books, onOpen, onSettings }: { shelf: Shelf; today: IsoDate; books: Book[]; onOpen: (book: Book) => void; onSettings: () => void }) {
  if (books.length === 0) return null
  const spoken = (Object.keys(LANGUAGES) as Language[]).flatMap((language) => { const speed = speedIn(language, reading); return speed ? [{ language, speed }] : [] })
  return (
    <section>
      <h2>Reading plan</h2>
      <div className="panel">
        <ol className="forecasts">
          {books.map((b) => {
            const f = forecast.get(b.id)!
            const estimate = estimates.get(b.id)
            const isPast = (shareOf(b, reading.sessions) ?? 0) >= 0.5
            return (
              <li key={b.id}><button onClick={() => onOpen(b)}>
                <span>{b.title}{estimate?.half && !isPast && <small>Halfway {dayOf(estimate.half, today)}</small>}</span>
                <strong>{estimate ? dayOf(estimate.finish, today) : f.finishOn ? dayOf(f.finishOn, today) : f.missing === 'time' ? 'Later' : 'No day yet'}</strong>
              </button></li>
            )
          })}
        </ol>
        <p className="hint">{habit === null
          ? 'These are first estimates. Once you read an open book on three days, over a week or more, it follows your own pace.'
          : habit === 1 ? 'It follows your last four weeks: you used all the reading time you had. If you read more than that, add the time.'
          : `It follows your last four weeks: you read ${Math.round(habit * 100)}% of the time you had for it.`} No day here is a deadline.</p>
        {spoken.length > 0 && <dl className="reading-speeds">{spoken.map(({ language, speed }) => <div key={language}><dt>{LANGUAGES[language]}</dt><dd>{Math.round(speed.perHour)} pages an hour<small>{speed.by === 'you' ? 'set by you' : `from ${speed.sessions} ${speed.sessions === 1 ? 'session' : 'sessions'}`}</small></dd></div>)}</dl>}
        <button className="link" onClick={onSettings}>Correct speed and time</button>
      </div>
    </section>
  )
}

/** A look back at the week, in facts. */
function ThisWeek({ shelf: { reading }, today }: { shelf: Shelf; today: IsoDate }) {
  const monday = weekOf(today)[0]!
  const [now, last] = [readBetween(reading, monday, today), readBetween(reading, addDays(monday, -7), addDays(monday, -1))]
  const year = readBetween(reading, `${today.slice(0, 4)}-01-01`, today)
  return (
    <section>
      <h2>This week</h2>
      <div className="panel">
        <dl className="week-facts">
          <div><dt>Days</dt><dd>{now.days}</dd></div>
          <div><dt>Time</dt><dd>{formatMinutes(now.minutes)}</dd></div>
          <div><dt>Pages</dt><dd>{now.pages}</dd></div>
        </dl>
        {(now.untimed > 0 || now.unknownPages > 0) && <p className="hint">{[now.untimed > 0 && `${now.untimed} not timed`, now.unknownPages > 0 && `${now.unknownPages} without pages`].filter(Boolean).join(', ')}.</p>}
        <p className="hint">Last week: {last.sessions === 0 ? 'nothing logged' : `${formatMinutes(last.minutes)} on ${last.days} ${last.days === 1 ? 'day' : 'days'}`}. Finished this year: {year.finished.length}.</p>
      </div>
    </section>
  )
}
