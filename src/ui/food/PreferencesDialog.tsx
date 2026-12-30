import { useState } from 'react'
import type { Repository } from '../../data/Repository'
import type { IsoDate } from '../../domain/dates'
import type { FoodSettings } from '../../domain/food/food'
import { amountToText, parseAmount } from '../../domain/money'
import { Dialog, readForm } from '../Dialog'
import { now, useCard, type FoodStoreView } from './useFood'

const words = (text: string) => [...new Set(text.split(',').map((word) => word.trim()).filter(Boolean))]

type Props = { repository: Repository; food: FoodStoreView; settings: FoodSettings; today: IsoDate; onClose: () => void }

/** What the suggestions know about you. Everything is optional. */
export function PreferencesDialog({ repository, food, settings: current, today, onClose }: Props) {
  const [settings] = useState(current) // as they were when it opened, so a newer version is noticed and not replaced
  const [hasCard, setHasCard] = useState(settings.cardLimit !== null)
  const [bringBack, setBringBack] = useState(false)
  const card = useCard(repository, settings, today)
  if (!card.isLoaded && !card.error) return null // the balance is worked out from Money first
  const balance = card.balance === null ? '' : amountToText(card.balance, 'EUR') // empty = you never checked it

  return (
    <Dialog
      title="Food preferences"
      onClose={onClose}
      onSubmit={async (form) => {
        const { text } = readForm(form)
        const cents = (name: string) => (/^[0.,\s]*$/.test(text(name)) ? null : parseAmount(text(name), 'EUR'))
        const target = text('kcalTarget') === '' ? null : Number(text('kcalTarget'))
        const checked = hasCard && text('balance') !== balance
        return food.save({ foodSettings: {
          stamp: settings.stamp,
          kcalTarget: target, weeklyBudget: cents('weeklyBudget'), weekdayMinutes: Number(text('weekdayMinutes')),
          likes: words(text('likes')), dislikes: words(text('dislikes')), notAtWork: words(text('notAtWork')),
          hiddenIdeas: bringBack ? [] : settings.hiddenIdeas,
          cardLimit: hasCard ? cents('cardLimit') : null,
          ...(checked ? { cardBalance: cents('balance') ?? 0, cardBalanceAt: text('balance').trim() === '' ? null : now() } : { cardBalance: settings.cardBalance, cardBalanceAt: settings.cardBalanceAt }),
        } })
      }}
    >
      <label>You like<textarea name="likes" rows={2} defaultValue={settings.likes.join(', ')} placeholder="Mexican, salmon, potatoes" /></label>
      <p className="hint">Dishes, ingredients or kinds of cooking, separated by commas. They come up more often. Other meals are still suggested.</p>
      <label>Never suggest<textarea name="dislikes" rows={2} defaultValue={settings.dislikes.join(', ')} placeholder="Olives, blue cheese" /></label>
      <p className="hint">Name each ingredient: "fish" does not include salmon.</p>
      <label>Not in a packed lunch<textarea name="notAtWork" rows={2} defaultValue={settings.notAtWork.join(', ')} placeholder="Things with a strong smell" /></label>
      <div className="row">
        <label>Cooking on a work day, min<input name="weekdayMinutes" type="number" inputMode="numeric" min="5" max="240" defaultValue={settings.weekdayMinutes} required /></label>
        <label>Food budget for a week, EUR<input name="weeklyBudget" inputMode="decimal" defaultValue={settings.weeklyBudget === null ? '' : amountToText(settings.weeklyBudget, 'EUR')} autoComplete="off" /></label>
      </div>
      <label>Calories in a day (optional)<input name="kcalTarget" type="number" inputMode="numeric" min="1" max="20000" defaultValue={settings.kcalTarget ?? ''} /></label>
      <p className="hint">A flexible reference for a day, and seven times that for a week. It never changes what is suggested, and Cadence does not propose a number.</p>
      <label className="tick"><input type="checkbox" checked={hasCard} onChange={(e) => setHasCard(e.target.checked)} />I have a meal card</label>
      {hasCard && (
        <>
          <div className="row">
            <label>It pays each day, EUR<input name="cardLimit" inputMode="decimal" defaultValue={settings.cardLimit === null ? '' : amountToText(settings.cardLimit, 'EUR')} required autoComplete="off" /></label>
            <label>Balance now, EUR<input name="balance" inputMode="decimal" defaultValue={balance} placeholder="Not known" autoComplete="off" /></label>
          </div>
          <p className="hint">Not on Sundays. The balance follows what you pay with the card in Money. Correct it here whenever you check the card.</p>
        </>
      )}
      {settings.hiddenIdeas.length > 0 && <label className="tick"><input type="checkbox" checked={bringBack} onChange={(e) => setBringBack(e.target.checked)} />Bring back {settings.hiddenIdeas.length} {settings.hiddenIdeas.length === 1 ? 'idea' : 'ideas'} you deleted</label>}
    </Dialog>
  )
}
