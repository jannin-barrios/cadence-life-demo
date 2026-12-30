import { useCallback } from 'react'
import type { Repository } from '../../data/Repository'
import type { Activity } from '../../domain/activity'
import { formatMinutes, type IsoDate } from '../../domain/dates'
import type { Days } from '../../domain/days'
import { chancesOn } from '../../domain/reading'
import { Icon } from '../Icon'
import { useStored } from '../usePlan'
import './reading.css'

/** One line in a day with journeys: how long you could read, and which book. It is never an activity. */
export function ReadingHint({ repository, day, days, activities }: { repository: Repository; day: IsoDate; days: Days; activities: Activity[] }) {
  const { data } = useStored(useCallback(() => repository.reading(), [repository]))
  const book = data?.books.filter((b) => b.status === 'reading').sort((a, b) => a.position - b.position)[0]
  const minutes = data && book ? chancesOn(day, days, activities, data.settings).reduce((n, c) => n + c.minutes, 0) : 0
  return minutes > 0 ? <p className="reading-hint"><Icon name="learning" />{formatMinutes(minutes)} on your way for {book!.title}</p> : null
}
