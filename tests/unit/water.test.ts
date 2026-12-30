import { describe, expect, it } from 'vitest'
import { createLocalRepository } from '../../src/data/localRepository'
import { correctWater, drink } from '../../src/data/water'
import { demoData } from '../../src/demo/seed'
import { checklistOf, isPending, leftOver, type Sources } from '../../src/domain/checklist'
import { dateInParis } from '../../src/domain/dates'
import { addWater, daysReached, FIRST_TARGET, isFollowed, levelOn, litres, setWater, targetOn, type WaterDay } from '../../src/domain/water'

const TODAY = '2027-01-27' // a Wednesday
const day = (date: string, ml: number, targetMl = 2000): WaterDay => ({ id: crypto.randomUUID(), date, ml, targetMl })

describe('a day of water', () => {
  it('adds to the day, takes back a slip, and never goes below nothing', () => {
    const first = addWater([], TODAY, 250, TODAY)
    expect(first).toMatchObject({ date: TODAY, ml: 250, targetMl: FIRST_TARGET })
    const second = addWater([first], TODAY, 500, TODAY)
    expect(second).toMatchObject({ id: first.id, ml: 750 }) // still one record for the day
    expect(addWater([second], TODAY, -500, TODAY).ml).toBe(250)
    expect(addWater([first], TODAY, -500, TODAY).ml).toBe(0)
  })
  it('keeps the last target for the next days, and leaves earlier days with theirs', () => {
    const days = [day('2027-01-20', 1900, 1800), setWater([], '2027-01-25', 0, 2500, TODAY)]
    expect(targetOn(days, TODAY)).toBe(2500)
    expect(targetOn(days, '2027-01-22')).toBe(1800)
    expect(levelOn(days, '2027-01-20').isReached).toBe(true)
    expect(targetOn(days, '2027-01-01')).toBe(FIRST_TARGET)
    expect([isFollowed(days, '2027-01-19'), isFollowed(days, '2027-01-21')]).toEqual([false, true])
  })
  it('refuses what cannot be, and a day that has not come', () => {
    for (const [ml, target] of [[-1, 2000], [0.5, 2000], [20_000, 2000], [100, 0], [100, 50_000]] as const) expect(() => setWater([], TODAY, ml, target, TODAY)).toThrow('Write')
    expect(() => addWater([], '2027-01-28', 250, TODAY)).toThrow('not come')
  })
  it('belongs to the day in Paris, whatever the device says', () => {
    expect(dateInParis('2027-01-27T22:59:00Z')).toBe('2027-01-27')
    expect(dateInParis('2027-01-27T23:01:00Z')).toBe('2027-01-28')
    expect(dateInParis('2027-07-01T22:01:00Z')).toBe('2027-07-02')
  })
  it('counts the days that reached their own target, in the year of the goal', () => {
    const days = [day('2026-12-31', 3000), day('2027-01-20', 2000), day('2027-01-25', 1999), day('2027-01-26', 1500, 1500), day(TODAY, 2100)]
    expect(daysReached(days, 2027, TODAY)).toEqual({ year: 3, week: 2 })
  })
  it('is read in litres', () => expect([0, 250, 1000, 1250, 2333].map(litres)).toEqual(['0 L', '0.25 L', '1 L', '1.25 L', '2.33 L']))
})

describe('in the Daily Checklist', () => {
  const nothing: Sources = { day: TODAY, today: TODAY, now: '09:00', activities: [], tasks: [], dues: [], paid: [], transactions: [], plannedMeals: [], foodLog: [], checks: [], water: null, deadlines: [], courses: [], readings: [] }
  const water = (more: Partial<Sources>) => checklistOf({ ...nothing, ...more }).find((it) => it.kind === 'water')
  it('is open until the target, and settles by itself', () => {
    expect(isPending(water({ water: levelOn([day(TODAY, 1999)], TODAY) })!)).toBe(true)
    expect(water({ water: levelOn([day(TODAY, 2000)], TODAY) })).toMatchObject({ isSettled: true, group: 'food' })
    expect(water({ water: levelOn([day(TODAY, 2000, 2500)], TODAY) })!.isSettled).toBe(false) // a higher target opens it again
  })
  it('does not count a day that is over as something you left', () => {
    const items = (level: Sources['water']) => leftOver(checklistOf({ ...nothing, day: '2027-01-26', water: level }))
    expect(items(levelOn([day('2027-01-26', 500)], '2027-01-26'))).toBe(items(null))
    expect(water({})).toBeUndefined()
  })
})

describe('storage of the demo', () => {
  const open = () => {
    const values = new Map<string, string>()
    return createLocalRepository({ getItem: (k) => values.get(k) ?? null, setItem: (k, v) => void values.set(k, v) }, 'test', () => demoData(TODAY, `${TODAY}T10:00:00Z`))
  }
  it('writes only water: no activity, routine, milestone or goal changes', async () => {
    const repository = open()
    const { waterDays: _, ...before } = await repository.readAll()
    await drink(repository, TODAY, 500, TODAY)
    const { waterDays, ...after } = await repository.readAll()
    expect(waterDays.find((d) => d.date === TODAY)!.ml).toBe(1250)
    expect(after).toEqual(before)
  })
  it('adds two glasses that are saved one after the other, and refuses to correct what has changed', async () => {
    const repository = open()
    await drink(repository, TODAY, 250, TODAY)
    await drink(repository, TODAY, 250, TODAY)
    expect(levelOn(await repository.listWater(), TODAY).ml).toBe(1250)
    await expect(correctWater(repository, TODAY, { ml: 0, targetMl: 2000 }, 750, TODAY)).rejects.toThrow('somewhere else')
    await correctWater(repository, TODAY, { ml: 300, targetMl: 1800 }, 1250, TODAY)
    expect(levelOn(await repository.listWater(), TODAY)).toMatchObject({ ml: 300, targetMl: 1800 })
  })
  it('has no routine for water in the demo, so nothing of it can reach the calendar', () => {
    const { routines, activities, waterDays } = demoData(TODAY, `${TODAY}T10:00:00Z`)
    expect([...routines, ...activities].filter((r) => r.tracking === 'water')).toEqual([])
    expect(waterDays.every((d) => d.date <= TODAY)).toBe(true)
  })
})
