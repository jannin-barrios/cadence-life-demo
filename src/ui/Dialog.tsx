import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { messageOf } from './usePlan'
import { useSheet } from './useSheet'

type Props = {
  title: string
  submitLabel?: string
  onClose: () => void
  busyLabel?: string
  /** Saves the form. Returning a problem, or throwing, keeps the dialog open and shows it. 'stay' goes on to a next step. */
  onSubmit: (form: FormData) => Promise<string | null | 'stay'>
  /** In a second step, this goes back to the first one. */
  onBack?: () => void
  children: ReactNode
  /** An extra action on the left, such as deleting. */
  danger?: { label: string; confirm: string; isGood?: boolean; run: () => Promise<string | null> }
}

/** A bottom sheet on a phone, a centred window on a computer. Every form in the app uses it. */
export function Dialog({ title, submitLabel = 'Save', busyLabel = 'Saving…', onClose, onSubmit, onBack, children, danger }: Props) {
  const { sheet, leave } = useSheet(onClose)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const isRunning = useRef(false) // known at once: the button is only disabled after the next drawing
  const fields = useRef<HTMLDivElement>(null)
  useEffect(() => { if (fields.current) fields.current.scrollTop = 0 }, [title]) // a next step starts at its top

  /** Closes only after the change is stored, so a failed save never loses what you typed. */
  async function run(action: () => Promise<string | null>) {
    if (isRunning.current) return
    isRunning.current = true
    setBusy(true)
    setProblem('')
    try {
      const problem = await action()
      if (problem === null) return await leave()
      if (problem !== 'stay') setProblem(problem)
    } catch (cause) {
      setProblem(messageOf(cause))
    }
    isRunning.current = false
    setBusy(false)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void run(() => onSubmit(form))
  }

  return (
    <dialog {...sheet}>
      <form onSubmit={submit} className="sheet">
        <h2 id="dialog-title">{title}</h2>
        <div className="stack sheet-fields" ref={fields}>
          {children}
        </div>
        {problem && <p role="alert" className="error">{problem}</p>}
        <div className="row end sheet-actions">
          {danger && <ConfirmButton {...danger} disabled={busy} onConfirm={() => void run(danger.run)} />}
          <button type="button" className="light" onClick={() => (onBack ? onBack() : void leave())}>{onBack ? 'Back' : 'Cancel'}</button>
          <button className="primary" disabled={busy}>{busy ? busyLabel : submitLabel}</button>
        </div>
      </form>
    </dialog>
  )
}

/** For actions that cannot be undone: it takes a second tap. */
export function ConfirmButton({ label, confirm, isGood = false, disabled, onConfirm }: { label: string; confirm: string; /** Good news, such as something you reached. */ isGood?: boolean; disabled: boolean; onConfirm: () => void }) {
  const [asked, setAsked] = useState(false)
  return (
    <button type="button" className={isGood ? 'danger good' : 'danger'} disabled={disabled} onClick={() => (asked ? onConfirm() : setAsked(true))}>
      {asked ? confirm : label}
    </button>
  )
}

/** Reads form fields. An empty field means "not set", never zero. */
export const readForm = (form: FormData) => ({
  text: (name: string) => String(form.get(name) ?? ''),
  textOrNull: (name: string) => String(form.get(name) ?? '') || null,
  numberOrNull: (name: string) => (form.get(name) ? Number(form.get(name)) : null),
  all: (name: string) => form.getAll(name).map(String),
})
