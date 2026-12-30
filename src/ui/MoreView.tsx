import type { ReactNode } from 'react'
import { NiniSignature } from '../nini/NiniSignature'
import { Icon, type IconName } from './Icon'

type Item = { name: string; icon: IconName; about: string; onOpen: () => void }

/** Everything you need now and then, one tap away from the bar. */
export function MoreView({ top, items, account }: { top: ReactNode; items: Item[]; account: ReactNode }) {
  return (
    <div className="app">
      <header>
        {top}
        <div className="heading"><h1>More</h1></div>
      </header>
      <main>
        <ul className="panel menu">
          {items.map(({ name, icon, about, onOpen }) => (
            <li key={name}>
              <button onClick={onOpen}>
                <Icon name={icon} />
                <span><strong>{name}</strong><small>{about}</small></span>
                <Icon name="forward" />
              </button>
            </li>
          ))}
        </ul>
        <div className="account">{account}</div>
        <NiniSignature />
      </main>
    </div>
  )
}
