export const CALENDAR_VIEWS = ['Day', 'Week', 'Month'] as const
export type CalendarShown = (typeof CALENDAR_VIEWS)[number]

/** Day, week and month are three ways to look at the same activities. */
export function CalendarSwitch({ shown, onShow }: { shown: CalendarShown; onShow: (next: CalendarShown) => void }) {
  return (
    <div className="switch" role="group" aria-label="Calendar view">
      {CALENDAR_VIEWS.map((view) => <button key={view} aria-pressed={view === shown} onClick={() => onShow(view)}>{view}</button>)}
    </div>
  )
}
