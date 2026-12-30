import { Icon } from './Icon'

type Props = { onPrevious: () => void; onNext: () => void; isFirst?: boolean; isLast?: boolean; onToday?: () => void; todayLabel?: string }

/** Moves month by month or week by week, beside the screen's title. */
export function MonthNav({ onPrevious, onNext, isFirst, isLast, onToday, todayLabel = 'This month' }: Props) {
  return (
    <div className="month-nav">
      {onToday && <button className="light" onClick={onToday}>{todayLabel}</button>}
      <button className="round" aria-label="Previous" disabled={isFirst} onClick={onPrevious}><Icon name="back" /></button>
      <button className="round" aria-label="Next" disabled={isLast} onClick={onNext}><Icon name="forward" /></button>
    </div>
  )
}
