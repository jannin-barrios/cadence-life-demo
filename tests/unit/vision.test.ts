import { describe, expect, it } from 'vitest'
import { createAnnualGoal, editAnnualGoal, moved, nextPosition, setImages, type GoalImage } from '../../src/domain/annualGoal'
import { createMilestone } from '../../src/domain/milestone'
import { rowsOf } from '../../src/ui/goals/collage'

const image = (n: number, ratio = 1.5): GoalImage => ({ photoId: `00000000-0000-4000-8000-00000000000${n}`, alt: '', ratio })
const milestones = [{ ...createMilestone({ title: 'Swim 1 km' }), doneOn: '2027-03-01' }, createMilestone({ title: 'Cross the lake' })]
const goal = createAnnualGoal({ title: 'Swim', category: 'movement', note: 'For the lake.', year: 2027, measure: 'milestones', target: null, milestones, achievedOn: null }, 3)

describe('the images of a goal', () => {
  it('change without touching its milestones, its words or its place', () => {
    const { images, ...rest } = setImages(goal, [image(1), image(2)])
    const { images: _, ...before } = goal
    expect(images.map((i) => i.photoId)).toEqual([image(1).photoId, image(2).photoId])
    expect(rest).toEqual(before)
  })
  it('stay when the goal is edited', () => {
    const edited = editAnnualGoal(setImages(goal, [image(1)]), { ...goal, title: 'Swim far' })
    expect(edited).toMatchObject({ title: 'Swim far', images: [image(1)], position: 3, milestones })
  })
  it('refuse too many, the same one twice, and a shape that cannot be shown', () => {
    expect(() => setImages(goal, Array.from({ length: 13 }, (_, i) => ({ ...image(1), photoId: String(i) })))).toThrow('up to 12')
    expect(() => setImages(goal, [image(1), image(1)])).toThrow('twice')
    for (const ratio of [0, 9, NaN]) expect(() => setImages(goal, [image(1, ratio)])).toThrow('too long')
  })
  it('move to any place', () => {
    expect([moved(['a', 'b', 'c'], 2, 0), moved(['a', 'b', 'c'], 0, 1), moved(['a'], 0, 0)]).toEqual([['c', 'a', 'b'], ['b', 'a', 'c'], ['a']])
  })
})
it('puts a new goal after the others, and first when there is none', () => {
  expect([nextPosition([]), nextPosition([goal, { ...goal, position: 0 }])]).toEqual([0, 4])
})

describe('the collage', () => {
  it('shows every image once, in your order, whatever their shapes', () => {
    let seed = 7
    for (let n = 1; n <= 13; n++) {
      const shapes = Array.from({ length: n }, () => { seed = (seed * 16807) % 2147483647; return 0.5 + (seed % 150) / 100 })
      expect(rowsOf(shapes).flat()).toEqual(shapes.map((_, i) => i))
    }
    expect(rowsOf([])).toEqual([])
  })
  it('never leaves a narrow image alone in a row when it can have company', () => {
    for (const row of rowsOf([0.6, 0.6, 0.7, 0.6, 0.65, 0.6])) expect(row.length).toBeGreaterThan(1)
  })
})
