import type { CSSProperties } from 'react'
import type { Repository } from '../../data/Repository'
import type { AnnualGoal } from '../../domain/annualGoal'
import type { IsoDate } from '../../domain/dates'
import type { Proof } from '../../domain/milestone'
import { Icon } from '../Icon'
import { RoutineArt } from '../routines/RoutineArt'
import { BoardImage, nameOf } from './Images'
import { headlineOf } from './standing'

export const SHAPES = { board: 'Board', bingo: 'Bingo' } as const
export type Shape = keyof typeof SHAPES

/** How many columns each tile takes, so that every row is full: rows of three with one wide tile that changes place, on a computer of four columns. */
export function spansOf(count: number): number[] {
  const rows = [[2, 1, 1], [1, 1, 2], [1, 2, 1]]
  const left = count % 3
  return Array.from({ length: count }, (_, i) => (i >= count - left ? 4 / left : rows[Math.floor(i / 3) % 3]![i % 3]!))
}

type Props = { goals: AnnualGoal[]; shape: Shape; proof: Proof; today: IsoDate; repository: Repository; onOpen: (goal: AnnualGoal) => void }

/** The goals of a year at a glance. The same tiles in two shapes: a page of a magazine, or a bingo card. */
export function GoalBoard({ goals, shape, proof, today, repository, onOpen }: Props) {
  const spans = spansOf(goals.length)
  return (
    <ol className={`goal-board ${shape}`}>
      {goals.map((goal, i) => {
        const { text, isWaiting } = headlineOf(goal, proof, today)
        const [image] = goal.images
        const isWide = i === 0 && goals.length % 2 === 1 // on a phone, an odd one out leads
        return (
          <li key={goal.id} aria-label={goal.title} className={`${goal.achievedOn ? 'is-achieved' : ''}${isWide ? ' leads' : ''}`} style={{ '--span': spans[i] } as CSSProperties}>
            <button className="goal-tile" onClick={() => onOpen(goal)}>
              <span className="tile-picture">
                {image ? <BoardImage repository={repository} image={image} name={nameOf(image, 0, goal)} isFilling /> : <RoutineArt title={goal.title} category={goal.category} />}
                {goal.achievedOn && <span className="stamp"><Icon name="check" /></span>}
              </span>
              <span className="tile-name">{goal.title}</span>
              <span className={isWaiting ? 'tile-line waiting' : 'tile-line'}>{text}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
