import { timeInParis } from '../../domain/dates'

/** The card said its balance on this very day, and nothing tells whether this was in it already. Only you know. */
export function BeforeCheck({ checkedAt }: { checkedAt: string }) {
  return (
    <fieldset className="chips plain">
      <legend>You wrote the card's balance that day at {timeInParis(checkedAt)}. When was this?</legend>
      <label><input type="radio" name="cardMoment" value="before" required />Before: the balance already counts it</label>
      <label><input type="radio" name="cardMoment" value="after" />After</label>
    </fieldset>
  )
}
