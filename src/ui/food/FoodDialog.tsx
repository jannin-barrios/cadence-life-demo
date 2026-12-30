import { useState } from 'react'
import type { Changes } from '../../data/Repository'
import { AISLES, createFood, editFood, UNITS, type Aisle, type Food, type FoodInput, type Unit } from '../../domain/food/food'
import { unitPrice } from '../../domain/food/shopping'
import { amountToText, parseAmount } from '../../domain/money'
import { Dialog, readForm } from '../Dialog'
import { now, type Kitchen } from './useFood'

const SOLD = { pack: 'Whole or in a pack', loose: 'Loose', unknown: 'I do not know' } as const
type Sold = keyof typeof SOLD
const LOOSE_STEP = 100 // by weight you can take about as much as you need

type Props = {
  kitchen: Kitchen
  food: Food | null // null adds a new one
  onClose: () => void
  onSave: (changes: Changes) => Promise<string | null>
  onDelete: (food: Food) => Promise<string | null>
}
const tidy = (value: number | null) => (value === null ? '' : String(Math.round(value * 100) / 100))

/** An ingredient: how much is at home, what it costs and what it contains. */
export function FoodDialog({ kitchen, food, onClose, onSave, onDelete }: Props) {
  const firstSold: Sold = !food || (food.pack === null && food.priceFor === null) ? 'unknown' : food.pack !== null && food.packName === '' ? 'loose' : 'pack'
  const [sold, setSold] = useState(firstSold)
  const [unit, setUnit] = useState<Unit>(food?.unit ?? 'g')
  const usedIn = food ? kitchen.recipes.filter((r) => r.ingredients.some((i) => i.foodId === food.id)) : []
  const atHome = food ? kitchen.stock.get(food.id) ?? 0 : 0
  const paid = food ? unitPrice(food, kitchen.shoppingItems) : null // also the last price you really paid
  const per = unit === 'piece' ? 'pieces' : unit

  const amountPriced = sold === 'pack' ? food?.pack ?? food?.priceFor ?? 1 : unit === 'piece' ? 1 : 1000
  const shownPrice = paid === null ? '' : amountToText(Math.round(paid * amountPriced), 'EUR')

  return (
    <Dialog
      title={food?.name ?? 'New ingredient'}
      onClose={onClose}
      danger={food && usedIn.length === 0 ? { label: 'Delete', confirm: 'Delete for good?', run: () => onDelete(food) } : undefined}
      onSubmit={async (form) => {
        const { text } = readForm(form)
        const number = (name: string) => (text(name).trim() === '' ? null : Number(text(name).replace(',', '.')))
        const stock = number('stock') ?? 0
        const price = sold === 'unknown' || text('price').trim() === '' ? null : parseAmount(text('price'), 'EUR')
        const pack = sold === 'unknown' ? null : sold === 'pack' ? number('pack') : unit === 'piece' ? 1 : LOOSE_STEP
        if (sold === 'pack' && !(pack! > 0)) throw new Error('Write how much there is in one.')
        const input: FoodInput = {
          name: text('name'), unit, pieceGrams: number('pieceGrams'), aisle: text('aisle') as Aisle, kcal: number('kcal'), protein: number('protein'), source: text('source'),
          pack, packName: sold === 'pack' ? text('packName').trim() || 'pack' : '', price, priceFor: price === null ? null : sold === 'pack' ? pack : unit === 'piece' ? 1 : 1000, stock,
        }
        if (Object.values(input).some((value) => typeof value === 'number' && Number.isNaN(value))) throw new Error('Write amounts as numbers, such as 250 or 1.5.')
        if (!food) return onSave({ foods: [createFood(input, now())] })
        const edited = editFood(food, input, now())
        // The price is for one pack, so a new size makes it a new price.
        const samePrice = text('price') === shownPrice && sold === firstSold && (sold !== 'pack' || text('pack') === tidy(food.pack))
        const priced = samePrice ? { ...edited, price: food.price, priceFor: food.priceFor, priceAt: food.priceAt } : edited
        // The field shows what is left. If you did not change it, your last count still stands.
        return onSave({ foods: [text('stock') === tidy(atHome) ? { ...priced, stock: food.stock, stockAt: food.stockAt } : { ...priced, stockAt: now() }] })
      }}
    >
      <label>Name<input name="name" defaultValue={food?.name} required maxLength={200} autoComplete="off" /></label>
      <div className="row">
        <label>At home now, {per}<input name="stock" inputMode="decimal" defaultValue={tidy(atHome)} autoComplete="off" /></label>
        <label>Counted in<select value={unit} disabled={usedIn.length > 0} onChange={(e) => setUnit(e.target.value as Unit)}>{UNITS.map((u) => <option key={u} value={u}>{u === 'piece' ? 'pieces' : u}</option>)}</select></label>
      </div>
      <label>Where in the shop<select name="aisle" defaultValue={food?.aisle ?? 'other'}>{AISLES.map((a) => <option key={a} value={a}>{a[0]!.toUpperCase() + a.slice(1)}</option>)}</select></label>
      <fieldset className="chips">
        <legend>How a shop sells it</legend>
        {(Object.keys(SOLD) as Sold[]).map((key) => <label key={key}><input type="radio" name="sold" checked={key === sold} onChange={() => setSold(key)} />{SOLD[key]}</label>)}
      </fieldset>
      {sold === 'pack' && (
        <div className="row">
          <label>You buy a<input name="packName" defaultValue={food?.packName} maxLength={50} autoComplete="off" placeholder="cucumber, can, bag" /></label>
          <label>It has, {per}<input name="pack" inputMode="decimal" defaultValue={tidy(food?.pack ?? food?.priceFor ?? null)} autoComplete="off" /></label>
        </div>
      )}
      {sold !== 'unknown' && <label>{sold === 'pack' || unit === 'piece' ? 'Price of one, EUR' : `Price of a ${unit === 'g' ? 'kilo' : 'litre'}, EUR`}<input key={sold} name="price" inputMode="decimal" defaultValue={shownPrice} autoComplete="off" /></label>}
      <p className="hint">{sold === 'unknown' ? 'Its cost stays out of the estimates until you say how it is sold.' : food?.ideaKey ? 'The size is a common one, not read from your shop. Correct it if yours is different. What you pay when you shop replaces the price.' : 'What you pay when you shop replaces the price.'}</p>
      <fieldset>
        <legend>In 100 {unit === 'ml' ? 'ml' : 'g'}</legend>
        <div className="row">
          <label>Calories<input name="kcal" inputMode="decimal" defaultValue={tidy(food?.kcal ?? null)} autoComplete="off" /></label>
          <label>Protein, g<input name="protein" inputMode="decimal" defaultValue={tidy(food?.protein ?? null)} autoComplete="off" /></label>
          {unit === 'piece' && <label>One piece, g<input name="pieceGrams" inputMode="decimal" defaultValue={tidy(food?.pieceGrams ?? null)} autoComplete="off" /></label>}
        </div>
        <label>Where these numbers come from<input name="source" defaultValue={food?.source} autoComplete="off" placeholder="The label" /></label>
      </fieldset>
      {usedIn.length > 0 && <p className="hint">Used in {usedIn.map((r) => r.name).join(', ')}.</p>}
    </Dialog>
  )
}
