import { createRoot } from 'react-dom/client'
import { createLocalRepository } from '../data/localRepository'
import { Demo } from './Demo'
import { demoData } from './seed'

// The prefix keeps the project's first name, so data people already saved still loads.
const STORAGE_PREFIX = 'life-os-demo'
const saved = browserStorage()
const repository = createLocalRepository(saved ?? temporaryStorage(), STORAGE_PREFIX, () => demoData())

/** Some browsers block storage, for example in strict privacy modes. */
function browserStorage(): Storage | null {
  try {
    localStorage.setItem('life-os-demo:check', '1')
    localStorage.removeItem('life-os-demo:check')
    return localStorage
  } catch {
    return null
  }
}

function temporaryStorage() {
  const values = new Map<string, string>()
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) }
}

/** Outside the prefix, so a reset does not show the welcome again. */
const INSIDE = 'cadence-demo:inside'
const SINCE = `${STORAGE_PREFIX}:since`
const DAYS_KEPT = 7

function forget() {
  for (const key of Object.keys(saved ?? {})) if (key.startsWith(STORAGE_PREFIX)) saved?.removeItem(key)
}

// The example is built around the day of the first visit. After a week its "today" would be empty, so it starts again.
const since = saved?.getItem(SINCE)
if (since && Math.abs(Date.now() - Number(since)) > DAYS_KEPT * 86_400_000) forget()
if (!saved?.getItem(SINCE)) saved?.setItem(SINCE, String(Date.now()))

createRoot(document.getElementById('root')!).render(
  <Demo
    repository={repository}
    isKept={saved !== null}
    isInside={saved?.getItem(INSIDE) === 'yes'}
    onEnter={() => saved?.setItem(INSIDE, 'yes')}
    onLeave={() => saved?.removeItem(INSIDE)}
    onReset={() => { forget(); location.reload() }}
  />,
)
