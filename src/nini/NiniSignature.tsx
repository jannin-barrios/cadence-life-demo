import { useEffect, useState } from 'react'
import './nini-signature.css'

const NINI = 'https://nini-digital-studio.netlify.app/'
/** Once for each time the page is opened, however often the first screen comes back. */
let hasOpened = false

type Props = {
  /** The ground it sits on. */
  tone?: 'light' | 'dark'
  /** Writes itself, larger, when the page opens, and then takes its place. For the first screen only. */
  opening?: boolean
}

/**
 * "made by nini.", the creator's credit of Nini Digital Studio. This folder is all it needs, so another project can copy it.
 * The wordmark is the official one, drawn from Plus Jakarta Sans 800: its shape, colours and proportions never change.
 */
export function NiniSignature({ tone = 'light', opening = false }: Props) {
  const [opens] = useState(() => opening && !hasOpened)
  useEffect(() => { if (opening) hasOpened = true }, [opening])
  return (
    <a className={opens ? 'nini-signature is-opening' : 'nini-signature'} data-tone={tone} href={NINI} target="_blank" rel="noopener noreferrer" lang="en" aria-label="made by nini, Nini Digital Studio (opens in a new tab)">
      <span className="nini-signature__words">made by</span>
      <svg className="nini-signature__logo" viewBox="0 0 1742 745" aria-hidden="true" focusable="false">
        {/* The letters rise from behind this edge; the dot is free to bounce. */}
        <svg>{LETTERS.map((d) => <path key={d} className="nini-signature__letter" d={d} />)}</svg>
        <path className="nini-signature__dot" d="M1592 745V595H1742V745Z" />
      </svg>
      {/* Drawn, not typed: phones can turn the ↗ character into an emoji. */}
      <svg className="nini-signature__arrow" viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M1.5 8.5 8.25 1.75M2.75 1.75h5.5v5.5" /></svg>
    </a>
  )
}

const LETTERS = [
  'M0 745V199H140V265Q159 230 194 210Q236 187 293 187Q355 187 401.5 213T474 285.5T500 394V745H350V426Q350 394 337.5 371T302.5 335T250 322Q221 322 198 335T162.5 371T150 426V745Z',
  'M549 745V199H699V745ZM549 150V0H699V150Z',
  'M759 745V199H899V265Q918 230 953 210Q995 187 1052 187Q1114 187 1160.5 213T1233 285.5T1259 394V745H1109V426Q1109 394 1096.5 371T1061.5 335T1009 322Q980 322 957 335T921.5 371T909 426V745Z',
  'M1308 745V199H1458V745ZM1308 150V0H1458V150Z',
]
