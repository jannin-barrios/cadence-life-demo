import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Repository } from '../data/Repository'
import type { IsoDate } from '../domain/dates'
import { CalendarSwitch, type CalendarShown } from './CalendarSwitch'
import { CalendarView } from './CalendarView'
import { DataView } from './DataView'
import { DayView } from './DayView'
import { FoodView } from './food/FoodView'
import { GoalsView } from './goals/GoalsView'
import { HomeView } from './HomeView'
import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'
import { MoneyView } from './MoneyView'
import { MoreView } from './MoreView'
import { MovementView } from './movement/MovementView'
import { ReadingView } from './reading/ReadingView'
import { RoutinesView } from './routines/RoutinesView'
import { UsualWeekDialog } from './UsualWeekDialog'
import { useMilestones } from './useMilestones'
import { UndoNote } from './undo'
import { useToday } from './useToday'

/** The bar at the bottom of a phone. */
const TABS = ['Home', 'Calendar', 'Money', 'Food', 'More'] as const
/** Screens that open from More. A computer has room to show them beside the tabs. */
const INSIDE_MORE = ['Routines', 'Movement', 'Reading', 'Goals', 'Data'] as const
export type View = (typeof TABS)[number] | (typeof INSIDE_MORE)[number] | 'Day'

const ABOUT = {
  Routines: 'What repeats, and how much each week',
  Movement: 'What to do in each workout, and your running plan',
  Reading: 'Your books, and when each one may end',
  Goals: 'What you want from the year',
  Data: 'Export and restore your information',
}
const iconOf = (view: View) => (view === 'Reading' ? 'learning' : view.toLowerCase()) as IconName
const isInsideMore = (view: View) => (INSIDE_MORE as readonly View[]).includes(view)

type Props = {
  repository: Repository
  /** A small label beside the logo. The demo says there that its data is invented. */
  notice?: ReactNode
  /** The first screen. */
  start?: View
  /** Resetting, and what else is about this visit. It lives in More. */
  account: ReactNode
}

/** Chooses the screen. It knows nothing about where the data is kept. */
export function App({ repository: stored, notice, start = 'Home', account }: Props) {
  const today = useToday()
  const { repository, reached, clear } = useMilestones(stored)
  const [view, setView] = useState<View>(start)
  const [dayOpenedFrom, setDayOpenedFrom] = useState<View>('Home')
  /** Where the last screen was, so the new one can come from the side you tapped. */
  const [previousTab, setPreviousTab] = useState(0)
  const [day, setDay] = useState(today)
  const [calendar, setCalendar] = useState<'Week' | 'Month'>('Week')

  const [editsWeek, setEditsWeek] = useState(false)

  // At midnight, follow the new day, unless you were looking at another one.
  const previousToday = useRef(today)
  useEffect(() => {
    setDay((shown) => (shown === previousToday.current ? today : shown))
    previousToday.current = today
  }, [today])

  useEffect(() => {
    window.scrollTo(0, 0) // a new screen starts at its top
  }, [view])

  const parent: View | null = isInsideMore(view) ? 'More' : view === 'Day' ? dayOpenedFrom : null
  const tab = TABS.indexOf((parent ?? view) as (typeof TABS)[number])
  const direction = tab === previousTab ? (parent ? 'forward' : 'back') : tab > previousTab ? 'forward' : 'back'

  const [opened, setOpened] = useState<string | null>(null) // the goal or the book that another screen pointed at
  function open(next: View, id: string | null = null) {
    setOpened(id)
    setPreviousTab(tab)
    setView(next)
  }

  function openDay(date: IsoDate) {
    setDay(date)
    setDayOpenedFrom(view)
    open('Day')
  }

  function showInCalendar(next: CalendarShown) {
    if (next === 'Day') return view === 'Day' ? undefined : openDay(day)
    setCalendar(next)
    if (view !== 'Calendar') open('Calendar')
  }
  const switcher = <CalendarSwitch shown={view === 'Day' ? 'Day' : calendar} onShow={showInCalendar} />

  const link = (name: View, className?: string) => (
    <button key={name} className={className} aria-current={name === view || (view === 'Day' && name === parent) ? 'page' : undefined} onClick={() => open(name)}>
      <Icon name={iconOf(name)} />
      <span>{name}</span>
    </button>
  )

  const top = (
    <>
      <div className="banner">
        <Logo />
        {notice}
        {parent && <button className={isInsideMore(view) ? 'light back-to back-to-more' : 'light back-to'} onClick={() => open(parent)}><Icon name="back" />{parent}</button>}
      </div>
      <nav aria-label="Screens" className={isInsideMore(view) ? 'views inside-more' : 'views'} style={{ '--from': previousTab, '--at': tab } as CSSProperties}>
        {TABS.slice(0, -1).map((name) => link(name))}
        {INSIDE_MORE.map((name) => link(name, 'only-computer'))}
        {link('More')}
      </nav>
    </>
  )

  return (
    <div data-enter={direction}>
      {screen()}
      <div aria-live="polite">
        {reached.length > 0 && (
          <p className="saved-note milestone-note">
            <span>{reached.length === 1 ? `Milestone reached: ${reached[0]!.title}` : `${reached.length} milestones reached`}</span>
            {view !== 'Goals' && <button onClick={() => { open('Goals', reached[0]!.goalId); clear() }}>See it</button>}
            <button aria-label="Close this message" onClick={clear}><Icon name="close" /></button>
          </p>
        )}
      </div>
      <UndoNote />
      {editsWeek && <UsualWeekDialog {...{ repository, today }} onClose={() => setEditsWeek(false)} change={async (action) => { await action(); return null }} />}
    </div>
  )

  function screen() {
    switch (view) {
      case 'Home':
        return <HomeView {...{ repository, top, today }} onOpenDay={openDay} onOpen={(next) => open(next)} onOpenGoal={(id) => open('Goals', id)} onOpenBook={(id) => open('Reading', id)} />
      case 'Day':
        return <DayView {...{ repository, top, switcher, today, day }} onSelectDay={setDay} onOpenGoal={(id) => open('Goals', id)} onOpenBook={(id) => open('Reading', id)} />
      case 'Calendar':
        return (
          <CalendarView
            {...{ repository, top, switcher, today, day }}
            shown={calendar}
            onSelectDay={setDay}
            onOpenDay={openDay}
            onOpenGoal={(id) => open('Goals', id)}
            onOpenBook={(id) => open('Reading', id)}
          />
        )
      case 'Money':
        return <MoneyView {...{ repository, top, today }} />
      case 'Food':
        return <FoodView {...{ repository, top, today }} />
      case 'More':
        return (
          <MoreView
            top={top}
            items={[
              ...INSIDE_MORE.map((name) => ({ name, icon: iconOf(name), about: ABOUT[name], onOpen: () => open(name) })),
              { name: 'Your usual week', icon: 'calendar', about: 'Days of work, school and vacation, and their hours', onOpen: () => setEditsWeek(true) },
            ]}
            account={account}
          />
        )
      case 'Routines':
        return <RoutinesView {...{ repository, top, today }} />
      case 'Movement':
        return <MovementView {...{ repository, top, today }} />
      case 'Reading':
        return <ReadingView {...{ repository, top, today }} opened={opened} />
      case 'Goals':
        return <GoalsView {...{ repository, top, today }} opened={opened} />
      case 'Data':
        return <DataView {...{ repository, top, today }} />
    }
  }
}
