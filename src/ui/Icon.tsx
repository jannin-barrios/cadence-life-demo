/** One set of line icons, drawn here so the app loads nothing from outside. They take the text colour. */
const PATHS = {
  home: <><rect x="4" y="4" width="7" height="9" rx="2.2" /><rect x="14" y="4" width="6" height="5" rx="2" /><rect x="4" y="16" width="7" height="4" rx="1.8" /><rect x="14" y="12" width="6" height="8" rx="2.2" /></>,
  calendar: <><rect x="4" y="5.5" width="16" height="14.5" rx="3" /><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4" /></>,
  money: <><rect x="3.5" y="6" width="17" height="13" rx="3" /><path d="M3.5 10h17M15.5 14.8h1.5" /></>,
  food: <><path d="M4 12h16a8 8 0 0 1-5 7.4V20H9v-.6A8 8 0 0 1 4 12Z" /><path d="M9.5 8.5c-1-1.3 1-2.2 0-3.7M14 8.5c-1-1.3 1-2.2 0-3.7" /></>,
  more: <path d="M4.5 8h15M4.5 16h9" />,
  routines: <><path d="M5 11a7 7 0 0 1 12.2-3.5L19 9.5M19 13a7 7 0 0 1-12.2 3.5L5 14.5" /><path d="M19 5v4.5h-4.5M5 19v-4.5h4.5" /></>,
  goals: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.5" /></>,
  alert: <><path d="M12 4.500 20.500 19h-17Z" /><path d="M12 10v4M12 16.500v.1" /></>,
  data: <path d="M12 4v10.5M8 10.5l4 4 4-4M5 19.5h14" />,
  movement: <path d="M3.5 12h4l2.5-6.5 4 13L16.5 12h4" />,
  learning: <path d="M12 7c-1.8-1.4-4.3-2-7.5-2v12.5c3.2 0 5.7.6 7.5 2 1.8-1.4 4.3-2 7.5-2V5c-3.2 0-5.7.6-7.5 2Zm0 0v12.5" />,
  work: <><rect x="3.5" y="7.5" width="17" height="12" rx="2.8" /><path d="M9 7.500V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5M3.5 12.500h17" /></>,
  personal: <><circle cx="12" cy="8.5" r="3.7" /><path d="M5 19.500c.8-3.5 3.5-5.3 7-5.300s6.2 1.8 7 5.3" /></>,
  spark: <path d="M12 4v16M4 12h16M6.8 6.8l10.4 10.4M17.2 6.8 6.8 17.2" />,
  flag: <path d="M6 21V4.5M6 5c4-2.200 7.500 2 12.500 0v8.500c-5 2-8.500-2.200-12.500 0" />,
  water: <path d="M12 3.8c3.5 4.100 5.700 7 5.700 9.900a5.700 5.700 0 0 1-11.400 0c0-2.900 2.200-5.800 5.700-9.900Z" />,
  add: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5.5 12.5 4.3 4.3 8.7-9.3" />,
  moved: <path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5" />,
  dash: <path d="M6.5 12h11" />,
  close: <path d="M6.5 6.5l11 11M17.5 6.500l-11 11" />,
  forward: <path d="m9.5 6 6 6-6 6" />,
  back: <path d="m14.5 6-6 6 6 6" />,
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </svg>
  )
}
