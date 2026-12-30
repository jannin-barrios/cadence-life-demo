import { useSyncExternalStore, type ReactNode } from 'react'
import type { Repository } from '../data/Repository'
import type { IsoDate } from '../domain/dates'
import { DesktopHome } from './DesktopHome'
import './home.css'
import { PhoneHome } from './PhoneHome'

export type HomeProps = {
  repository: Repository
  top: ReactNode
  today: IsoDate
  onOpenDay: (day: IsoDate) => void
  onOpen: (screen: 'Calendar' | 'Money' | 'Food' | 'Routines' | 'Goals') => void
  onOpenGoal: (goalId: string) => void
  onOpenBook: (bookId: string) => void
}

// The same width at which styles.css shows the side bar.
const wide = window.matchMedia('(min-width: 900px)')
const watchWidth = (onChange: () => void) => {
  wide.addEventListener('change', onChange)
  return () => wide.removeEventListener('change', onChange)
}

/** A phone is for doing and recording. A computer is for planning and seeing how things go. Both use the same data and cards. */
export function HomeView(props: HomeProps) {
  const isWide = useSyncExternalStore(watchWidth, () => wide.matches)
  return isWide ? <DesktopHome {...props} /> : <PhoneHome {...props} />
}
