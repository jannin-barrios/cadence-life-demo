import { useState } from 'react'
import type { Repository } from '../data/Repository'
import { App, type View } from '../ui/App'
import { Dialog } from '../ui/Dialog'
import { Welcome } from './Welcome'
import './demo.css'

type Props = {
  repository: Repository
  /** False = this browser blocks storage, so everything is forgotten when the page closes. */
  isKept: boolean
  /** Whether this visitor already chose to explore. */
  isInside: boolean
  onEnter: () => void
  onLeave: () => void
  onReset: () => void
}

/** The public demo: a short introduction, and then the real application with invented data. */
export function Demo({ repository, isKept, isInside, onEnter, onLeave, onReset }: Props) {
  const [screen, setScreen] = useState<View | null>(isInside ? 'Home' : null) // null = the introduction
  const [asks, setAsks] = useState(false)
  const where = isKept ? 'Your changes stay in this browser for a week. Nobody else sees them.' : 'Your changes are forgotten when you close this page.'
  if (screen === null) return <Welcome where={where} onExplore={(first) => { onEnter(); scrollTo(0, 0); setScreen(first) }} />

  const introduce = () => { onLeave(); setAsks(false); scrollTo(0, 0); setScreen(null) }
  return (
    <>
      <App
        repository={repository}
        start={screen}
        notice={<button className="demo-mark" aria-haspopup="dialog" onClick={() => setAsks(true)}>Demo mode</button>}
        account={
          <>
            <p className="hint">Everything here is fictional. {where}</p>
            <div className="row">
              <button onClick={() => setAsks(true)}>Reset demo</button>
              <button className="light" onClick={introduce}>Introduction</button>
            </div>
          </>
        }
      />
      {asks && (
        <Dialog title="Demo mode" submitLabel="Reset demo" busyLabel="Starting again…" onClose={() => setAsks(false)} onSubmit={async () => { onReset(); return 'stay' }}>
          <p>The person, their plans, their money and their books are all invented. Change whatever you like. {where}</p>
          <p className="hint">Reset demo brings the first example back and forgets what you changed.</p>
          <button type="button" className="link" onClick={introduce}>Back to the introduction</button>
        </Dialog>
      )}
    </>
  )
}
