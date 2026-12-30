import type { IsoDate } from '../domain/dates'
import { addWater, setWater, waterOn, type WaterDay } from '../domain/water'
import { ConflictError, type Repository } from './Repository'

/** Reads the day again just before it writes, so a glass is added to what is really there. If another device wrote in between, once more. */
async function write(repository: Repository, make: (days: WaterDay[]) => WaterDay): Promise<void> {
  const once = async () => repository.save({ waterDays: [make(await repository.listWater())] })
  try {
    await once()
  } catch (cause) {
    if (!(cause instanceof ConflictError)) throw cause
    await once()
  }
}
export const drink = (repository: Repository, date: IsoDate, ml: number, today: IsoDate) => write(repository, (days) => addWater(days, date, ml, today))

/** What you typed is the whole amount of the day. `seen` = what you were correcting: if it changed since, nothing is replaced. */
export async function correctWater(repository: Repository, date: IsoDate, to: Pick<WaterDay, 'ml' | 'targetMl'>, seen: number, today: IsoDate): Promise<void> {
  const days = await repository.listWater()
  if ((waterOn(days, date)?.ml ?? 0) !== seen) throw new ConflictError()
  await repository.save({ waterDays: [setWater(days, date, to.ml, to.targetMl, today)] })
}
