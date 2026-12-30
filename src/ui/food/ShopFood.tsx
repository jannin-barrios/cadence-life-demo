import { useCallback, useState } from 'react'
import type { Repository } from '../../data/Repository'
import { addDays, dateInParis, formatDate, weekdayOf, weekOf, type IsoDate } from '../../domain/dates'
import { AISLES, formatPurchase, formatQuantity, isDraft, plural, spoils, type Food } from '../../domain/food/food'
import { usedAt } from '../../domain/food/meals'
import { addExtra, cardOn, cardPaidOn, pantryOf, shoppingList, takeFood, tripSummary, type ShoppingItem, type InPantry, type ShoppingTrip, type ToBuy } from '../../domain/food/shopping'
import { amountToText, formatMoney, parseAmount } from '../../domain/money'
import { Dialog, readForm } from '../Dialog'
import { useTaps } from '../useOnce'
import { useStored } from '../usePlan'
import { FoodDialog } from './FoodDialog'
import { TripDialog } from './TripDialog'
import { now, useCard, type FoodStoreView, type Kitchen } from './useFood'

const SATURDAY = 6
const TRIPS_FROM = -60 // days
type Props = { repository: Repository; food: FoodStoreView; kitchen: Kitchen; today: IsoDate; onPlan: () => void }

/** One list for every approved meal, the basket, and what each visit to the shop really cost. */
export function ShopFood({ repository, food, kitchen, today, onPlan }: Props) {
  const [nextWeekToo, setNextWeekToo] = useState(weekdayOf(today) >= 4) // from Thursday the big shop is for the next week
  const [dialog, setDialog] = useState<{ food: Food } | { item: ShoppingItem } | { finish: ShoppingItem[]; trip?: ShoppingTrip } | null>(null)
  const [extra, setExtra] = useState('')
  const [extraId, setExtraId] = useState(() => crypto.randomUUID() as string)
  const tap = useTaps()
  const { data: transactions, reload: reloadMoney } = useStored(useCallback(() => repository.listTransactions(addDays(today, TRIPS_FROM), today), [repository, today]))
  const card = useCard(repository, kitchen.settings, today)

  const sunday = weekOf(today)[6]!
  const until = nextWeekToo ? addDays(sunday, 7) : sunday
  const list = shoppingList(kitchen.foods, kitchen.larder, today, until)
  const atHome = pantryOf(kitchen.foods, kitchen.larder, today)
  const toBuy = list.filter((line) => line.buy > 0)
  const basket = kitchen.shoppingItems.filter((item) => item.boughtAt !== null && item.tripId === null)
  const extras = kitchen.shoppingItems.filter((item) => item.boughtAt === null)
  const drafts = kitchen.plannedMeals.filter((meal) => meal.date >= today && meal.date <= until && usedAt(meal, kitchen.foodLog) === null
    && meal.parts.some((part) => { const recipe = kitchen.recipesById.get(part.recipeId); return recipe && isDraft(recipe) }))
  const estimate = (items: { estimate: number | null }[]) => items.reduce((sum, i) => sum + (i.estimate ?? 0), 0)
  const without = (items: { estimate: number | null }[]) => items.filter((i) => i.estimate === null).length
  const trips = kitchen.shoppingTrips.filter((trip) => trip.date >= addDays(today, TRIPS_FROM)).sort((a, b) => b.date.localeCompare(a.date))
  const close = () => { setDialog(null); void reloadMoney(); void card.reload() }

  return (
    <main className="wide food-shop">
      <div className="shop-list">
        <section aria-label="Shopping list">
          <h2>To buy{toBuy.length + extras.length > 0 && <small>{toBuy.length + extras.length} {toBuy.length + extras.length === 1 ? 'thing' : 'things'}</small>}</h2>
          <fieldset className="choice">
            <legend className="visually-hidden">Which meals</legend>
            <label><input type="radio" name="range" checked={!nextWeekToo} onChange={() => setNextWeekToo(false)} />Until Sunday</label>
            <label><input type="radio" name="range" checked={nextWeekToo} onChange={() => setNextWeekToo(true)} />Next week too</label>
          </fieldset>
          {toBuy.length > 0 && <p className="hint">{estimate(toBuy) > 0 ? `About ${formatMoney(estimate(toBuy), 'EUR')} for whole packs${without(toBuy) > 0 ? `, without ${without(toBuy)} that ${without(toBuy) === 1 ? 'has' : 'have'} no price yet` : ''}.` : 'No prices yet. They appear once you write what you pay.'}</p>}
          {drafts.length > 0 && <p className="hint">Not in this list, because the recipe has no ingredients: {drafts.map((meal) => meal.name).join(', ')}.</p>}
          {list.length + extras.length === 0 && (
            <div className="panel empty">
              <h2>Nothing to buy</h2>
              <p>The list fills itself with the ingredients of the meals you accept.</p>
              <button className="primary" onClick={onPlan}>Plan the week</button>
            </div>
          )}
          {AISLES.map((aisle) => {
            const lines = toBuy.filter((line) => line.food.aisle === aisle)
            return lines.length > 0 && (
              <div key={aisle} className="aisle">
                <h3 className="capital">{aisle}</h3>
                <ul className="panel rows">{lines.map((line) => <Line key={line.food.id} line={line} onTake={() => tap(line.food.id, () => food.save({ shoppingItems: [takeFood(line, now(), kitchen.shoppingItems)] }))} onOpen={() => setDialog({ food: line.food })} />)}</ul>
                {aisle === 'meat and fish' && <p className="hint">Follow the use-by date, and freeze what you will cook later in the week.</p>}
              </div>
            )
          })}
          {extras.length > 0 && (
            <div className="aisle">
              <h3>Also</h3>
              <ul className="panel rows">
                {extras.map((item) => (
                  <li key={item.id} className="open">
                    <button className="line-name" onClick={() => tap(item.id, () => food.save({ remove: { shoppingItems: [item] } }))} aria-label={`Remove ${item.name}`}><strong>{item.name}</strong><small>Tap to remove</small></button>
                    <button className="check" aria-label={`Take ${item.name}`} onClick={() => tap(item.id, () => food.save({ shoppingItems: [{ ...item, boughtAt: now() }] }))}><i /></button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <form className="row add-extra" onSubmit={(event) => {
            event.preventDefault()
            // The same id until it is saved, so trying again after a lost answer adds it once.
            if (extra.trim() !== '') tap('extra', async () => { if (await food.save({ shoppingItems: [{ ...addExtra(extra), id: extraId }] }) === null) { setExtra(''); setExtraId(crypto.randomUUID()) } })
          }}>
            <input aria-label="Something else to buy" value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={200} placeholder="Something else, such as soap" autoComplete="off" />
            <button>Add</button>
          </form>
        </section>
      </div>

      <div className="shop-side">
        <section aria-label="Basket">
          <h2>In the basket</h2>
          {basket.length === 0 && <p className="hint">Tick things as you take them.</p>}
          {basket.length > 0 && (
            <>
              <ul className="panel rows">
                {basket.map((item) => (
                  <li key={item.id} className="completed">
                    <button className="line-name" onClick={() => setDialog({ item })}><strong>{item.name}</strong><small>{describeItem(item, kitchen)}</small></button>
                    <span className="amount">{item.price === null ? 'Add price' : formatMoney(item.price, 'EUR')}</span>
                  </li>
                ))}
              </ul>
              <Totals items={basket} />
              <button className="primary" onClick={() => setDialog({ finish: basket })}>Finish shopping</button>
            </>
          )}
        </section>

        {atHome.length > 0 && <Pantry items={atHome} onOpen={(item) => setDialog({ food: item })} />}

        {kitchen.settings.cardLimit !== null && card.isLoaded && <CardToday settings={kitchen.settings} balance={card.balance} today={today} paidToday={cardPaidOn(today, card.transactions)} list={estimate(toBuy)} />}

        {trips.length > 0 && transactions && (
          <section aria-label="Past shopping">
            <h2>Past shopping</h2>
            <ul className="panel rows">
              {trips.map((trip) => {
                const { estimate: expected, withoutEstimate, actual } = tripSummary(trip, kitchen.shoppingItems, transactions)
                const difference = actual === null || expected === 0 || withoutEstimate > 0 ? null : actual - expected
                return (
                  <li key={trip.id}>
                    <span>
                      <strong>{trip.store || 'Groceries'}, {formatDate(trip.date, { weekday: 'short', day: 'numeric', month: 'short' })}</strong>
                      <small>{expected === 0 ? 'No estimate' : `Estimated ${formatMoney(expected, 'EUR')}${withoutEstimate > 0 ? `, ${withoutEstimate} without a price` : ''}`}{difference !== null && (difference === 0 ? ', exactly right' : `, ${formatMoney(Math.abs(difference), 'EUR')} ${difference > 0 ? 'more' : 'less'}`)}</small>
                      <button className="link" onClick={() => void food.save({ remove: { shoppingTrips: [trip] } })}>Open again</button>
                    </span>
                    {actual === null ? <button className="link" onClick={() => setDialog({ finish: kitchen.shoppingItems.filter((i) => i.tripId === trip.id), trip })}>Add the cost</button> : <strong className="amount">{formatMoney(actual, 'EUR')}</strong>}
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>

      {dialog && 'food' in dialog && <FoodDialog kitchen={kitchen} food={dialog.food} onClose={() => setDialog(null)} onSave={food.save} onDelete={(f) => food.save({ remove: { foods: [f] } })} />}
      {dialog && 'item' in dialog && <ItemDialog item={dialog.item} kitchen={kitchen} food={food} onClose={() => setDialog(null)} />}
      {dialog && 'finish' in dialog && <TripDialog {...{ repository, food, kitchen, today }} items={dialog.finish} trip={dialog.trip} onClose={close} />}
    </main>
  )
}

function Line({ line: { food, needed, buy, atHome, left, meals, estimate }, onTake, onOpen }: { line: ToBuy; onTake: () => void; onOpen: () => void }) {
  const facts = [
    `For ${meals.length} ${meals.length === 1 ? 'meal' : 'meals'}`, atHome > 0 && `${formatQuantity(atHome, food.unit)} at home`,
    left > 0.01 && `they use ${formatQuantity(needed, food.unit)}, ${formatQuantity(left, food.unit)} left over`,
  ].filter(Boolean).join(', ')
  return (
    <li className="open">
      <button className="line-name" onClick={onOpen}><strong>{food.name}</strong><small>{facts}</small>{food.pack === null && <small className="ask">Say how it is sold to know its cost</small>}</button>
      <span className="amount">{formatPurchase(buy, food)}{estimate !== null && <small>{formatMoney(estimate, 'EUR')}</small>}</span>
      <button className="check" aria-label={`Take ${food.name}`} onClick={onTake}><i /></button>
    </li>
  )
}

/** What is at home now. The rest of every pack lands here, and the suggestions use it first. */
function Pantry({ items, onOpen }: { items: InPantry[]; onOpen: (food: Food) => void }) {
  const fresh = items.filter(({ food }) => spoils(food))
  const lasting = items.filter(({ food }) => !spoils(food))
  const row = ({ food, atHome, free, boughtAt }: InPantry) => (
    <li key={food.id}>
      <button className="line-name" onClick={() => onOpen(food)}>
        <strong>{food.name}</strong>
        <small>{free <= 0.01 ? 'All of it has a meal' : free < atHome - 0.01 ? `${formatQuantity(free, food.unit)} without a meal yet` : 'No meal needs it yet'}{spoils(food) && boughtAt && `, bought ${formatDate(dateInParis(boughtAt), { weekday: 'short', day: 'numeric', month: 'short' })}`}</small>
      </button>
      <span className="amount">{formatQuantity(atHome, food.unit)}</span>
    </li>
  )
  return (
    <section aria-label="At home">
      <h2>At home</h2>
      {fresh.length > 0 && <ul className="panel rows">{fresh.map(row)}</ul>}
      {lasting.length > 0 && (
        <details className="fold">
          <summary>In the cupboard and the freezer<span className="count">{lasting.length}</span></summary>
          <ul className="panel rows">{lasting.map(row)}</ul>
        </details>
      )}
      <p className="hint">Next week's suggestions try to use this first. If an amount is wrong, open it and count again.</p>
    </section>
  )
}

const describeItem = (item: ShoppingItem, kitchen: Kitchen) => {
  const food = item.foodId ? kitchen.foodsById.get(item.foodId) : undefined
  return [item.quantity !== null && food && formatPurchase(item.quantity, food), item.estimate !== null && `estimated ${formatMoney(item.estimate, 'EUR')}`].filter(Boolean).join(', ') || 'In the basket'
}

function Totals({ items }: { items: ShoppingItem[] }) {
  const estimated = items.reduce((sum, i) => sum + (i.estimate ?? 0), 0)
  const paid = items.reduce((sum, i) => sum + (i.price ?? 0), 0)
  if (estimated + paid === 0) return null
  return (
    <dl className="totals">
      {estimated > 0 && <div><dt>Estimated</dt><dd>{formatMoney(estimated, 'EUR')}</dd></div>}
      {paid > 0 && <div><dt>With the prices you wrote</dt><dd>{formatMoney(paid, 'EUR')}</dd></div>}
    </dl>
  )
}

/** What you really took and what it cost. The price becomes the estimate for the next time. */
function ItemDialog({ item, kitchen, food, onClose }: { item: ShoppingItem; kitchen: Kitchen; food: FoodStoreView; onClose: () => void }) {
  const known = item.foodId ? kitchen.foodsById.get(item.foodId) : undefined
  const byPack = known !== undefined && known.pack !== null && known.packName !== ''
  const unit = known?.unit === 'piece' ? 'pieces' : known?.unit
  const round = (value: number) => Math.round(value * 100) / 100
  return (
    <Dialog
      title={item.name}
      onClose={onClose}
      danger={{ label: 'Put back', confirm: 'Take it out of the basket?', run: () => (item.foodId ? food.save({ remove: { shoppingItems: [item] } }) : food.save({ shoppingItems: [{ ...item, boughtAt: null, price: null }] })) }}
      onSubmit={async (form) => {
        const { text } = readForm(form)
        const number = (name: string) => Number(text(name).replace(',', '.'))
        const size = byPack ? number('size') : 1
        const quantity = known ? number('quantity') * size : item.quantity
        if (known && !(quantity! > 0)) throw new Error('Write how much you took.')
        // The size you really found is the one to plan with next time.
        const learned = !known ? null : byPack && size !== known.pack ? size : known.pack === null ? quantity : null
        return food.save({ ...(learned ? { foods: [{ ...known!, pack: learned, packName: known!.packName || 'pack', priceFor: known!.priceFor !== null && known!.priceFor === known!.pack ? learned : known!.priceFor }] } : {}), shoppingItems: [{ ...item, quantity, price: text('price').trim() === '' ? null : parseAmount(text('price'), 'EUR') }] })
      }}
    >
      <div className="row">
        {known && <label>{byPack ? `How many ${plural(known.packName)}` : `Amount, ${unit}`}<input name="quantity" inputMode="decimal" defaultValue={item.quantity === null ? '' : round(item.quantity / (byPack ? known.pack! : 1))} required autoComplete="off" /></label>}
        {byPack && <label>Each has, {unit}<input name="size" inputMode="decimal" defaultValue={round(known.pack!)} required autoComplete="off" /></label>}
      </div>
      <div className="row">
        <label>Price paid for all, EUR<input name="price" inputMode="decimal" defaultValue={item.price === null ? '' : amountToText(item.price, 'EUR')} autoFocus autoComplete="off" /></label>
      </div>
      <p className="hint">{known ? 'What the recipes do not use stays in At home. Next time, this price and size are the estimate.' : 'Only for this shopping.'}</p>
    </Dialog>
  )
}

function CardToday({ settings, balance, today, paidToday, list }: { settings: Kitchen['settings']; balance: number | null; today: IsoDate; paidToday: number; list: number }) {
  const { usable, reason } = cardOn(today, settings, paidToday, balance)
  const saturday = addDays(today, (SATURDAY - weekdayOf(today) + 7) % 7)
  return (
    <section aria-label="Meal card">
      <h2>Meal card</h2>
      <div className="panel card-today">
        {balance === null ? <p>You have not checked its balance yet. You can write it in Money.</p> : <p className="figure">{formatMoney(balance, 'EUR')}<span>balance</span></p>}
        <p>{reason ?? `It can pay ${formatMoney(usable, 'EUR')} today.`}</p>
        <p className="hint">
          {saturday === today ? 'Today is the main shopping day.' : `The main shopping day is ${formatDate(saturday, { weekday: 'long', day: 'numeric', month: 'long' })}, and the card works then.`}
          {list > settings.cardLimit! && ` The list is over ${formatMoney(settings.cardLimit!, 'EUR')}, so part of it comes from your main money, or from the card on another day.`}
        </p>
      </div>
    </section>
  )
}
