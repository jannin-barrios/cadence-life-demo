import type { ReactNode } from 'react'
import type { Category } from '../domain/activity'
import { Icon } from './Icon'

/** The name of an area of life, with its icon. The palette is small on purpose, so the icon tells areas apart as well. */
export function AreaTag({ area, children = area }: { area: Category; children?: ReactNode }) {
  return <span className={`tag ${area}`}><Icon name={area} />{children}</span>
}
