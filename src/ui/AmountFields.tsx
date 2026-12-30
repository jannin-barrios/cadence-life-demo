import { CURRENCY_CODES, formatMoney, parseAmount, type Currency } from '../domain/money'

type Props = {
  amount: string
  onAmount: (typed: string) => void
  currency: Currency
  /** Without it, the currency is fixed. */
  onCurrency?: (currency: Currency) => void
  autoFocus?: boolean
  /** What an empty amount means, when it can be empty. */
  ifEmpty?: string
}

export function AmountFields({ amount, onAmount, currency, onCurrency, autoFocus, ifEmpty }: Props) {
  return (
    <>
      <div className="row">
        <label>
          Amount{onCurrency ? '' : `, ${currency}`}
          <input inputMode="decimal" value={amount} onChange={(e) => onAmount(e.target.value)} required={ifEmpty === undefined} autoFocus={autoFocus} autoComplete="off" />
        </label>
        {onCurrency && (
          <label>
            Currency
            <select value={currency} onChange={(e) => onCurrency(e.target.value as Currency)}>
              {CURRENCY_CODES.map((code) => <option key={code}>{code}</option>)}
            </select>
          </label>
        )}
      </div>
      <p className="hint" aria-live="polite">{amount.trim() === '' && ifEmpty ? ifEmpty : amountHint(amount, currency)}</p>
    </>
  )
}

/** Shows how the amount was understood before it is saved. */
function amountHint(amount: string, currency: Currency): string {
  if (amount.trim() === '') return 'You can write 12,50 or 12.50.'
  try {
    return formatMoney(parseAmount(amount, currency), currency)
  } catch (cause) {
    return cause instanceof Error ? cause.message : ''
  }
}
