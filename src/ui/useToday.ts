import { useEffect, useState } from 'react'
import { dateInParis, timeInParis } from '../domain/dates'

/** Today's date in Paris. Moves on by itself at midnight and when you return to the app. */
export const useToday = () => useClock(dateInParis)

/** The time in Paris, to the minute. */
export const useNow = () => useClock(timeInParis)

function useClock(read: () => string) {
  const [value, setValue] = useState(() => read())
  useEffect(() => {
    const check = () => setValue(read())
    const timer = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [read])
  return value
}
