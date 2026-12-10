import { useState } from 'preact/hooks'
import { parseMoney } from '../../domain/answers'

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
const MAX_DOLLAR_DIGITS = 6

/** The amount typed so far, in canonical form ("12.50"), or null while it cannot be sent (nothing typed, a lone point). */
export function moneyEntry(typed: string): string | null {
  const cents = parseMoney(typed)
  return cents === null ? null : `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
}

/** `typed` with `key` added, or unchanged when the key would break the amount: a second point, a third digit after it. */
function addKey(typed: string, key: string): string {
  const point = typed.indexOf('.')
  if (key === '.') return point === -1 ? typed + key : typed
  if (point !== -1) return typed.length - point - 1 >= 2 ? typed : typed + key
  return typed.length >= MAX_DOLLAR_DIGITS ? typed : typed + key
}

interface Props { disabled: boolean; onAnswer: (given: string) => void }

/** A fixed "$" before the amount, big digit keys and one decimal point key (spec §8.2). */
export function MoneyPad({ disabled, onAnswer }: Props) {
  const [typed, setTyped] = useState('')
  const entry = moneyEntry(typed)

  const type = (key: string): void => setTyped(t => addKey(t, key))
  const erase = (): void => setTyped(t => t.slice(0, -1))
  const submit = (): void => { if (!disabled && entry !== null) onAnswer(entry) }
  const onKeyDown = (e: KeyboardEvent): void => {
    if (disabled) return
    if (/^[\d.]$/.test(e.key)) type(e.key)
    else if (e.key === 'Backspace') erase()
    else if (e.key === 'Enter') submit()
    else return
    e.preventDefault()
  }

  return (
    <div class="answers typed money-pad" onKeyDown={onKeyDown}>
      <div class="entry-label" id="money-entry-label">Your answer</div>
      <output class="money-entry" data-money-entry aria-labelledby="money-entry-label">
        <span class="money-sign">$</span>{typed}
      </output>
      <div class="pad">
        {DIGITS.map(k => <button key={k} type="button" class="pad-key" disabled={disabled} onClick={() => type(k)}>{k}</button>)}
        <button type="button" class="pad-key" aria-label="Delete last digit" disabled={disabled} onClick={erase}>⌫</button>
        <button type="button" class="pad-key" disabled={disabled} onClick={() => type('0')}>0</button>
        <button type="button" class="pad-key" aria-label="Decimal point" disabled={disabled} onClick={() => type('.')}>.</button>
      </div>
      <button type="button" class="primary done" disabled={disabled || entry === null} onClick={submit}>Done</button>
    </div>
  )
}
