import { useState } from 'preact/hooks'
import { parseDecimal, parseMoney } from '../../domain/answers'
import { decText } from '../../domain/decimals'

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
const MAX_WHOLE_DIGITS = 6

/** The amount typed so far, in canonical form ("12.50"), or null while it cannot be sent (nothing typed, a lone point). */
export function moneyEntry(typed: string): string | null {
  const cents = parseMoney(typed)
  return cents === null ? null : `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
}

/** The decimal typed so far, in canonical form (".5" → "0.5", "0.50" → "0.5"), or null while it cannot be sent. */
export function decimalEntry(typed: string): string | null {
  const d = parseDecimal(typed)
  return d === null ? null : decText(d)
}

/** The percent typed so far, in canonical form ("12.5" → "12.5%"), or null while it cannot be sent. */
export function percentEntry(typed: string): string | null {
  const d = parseDecimal(typed, true)
  return d === null ? null : `${decText(d)}%`
}

/** The true minus sign shown on screen; a typed hyphen is shown as this too. */
export const MINUS = '−'

/** The "−" key (spec §8.2): puts a sign first when there is none, takes it away when there is one. Never mid-number. */
export function toggleSign(typed: string): string {
  return typed.startsWith(MINUS) ? typed.slice(1) : MINUS + typed
}

/** `typed` with `key` added, or unchanged when the key would break the number: a second point, a digit past `maxPlaces`. */
function addKey(typed: string, key: string, maxPlaces: number): string {
  const point = typed.indexOf('.')
  if (key === '.') return point === -1 ? typed + key : typed
  if (point !== -1) return typed.length - point - 1 >= maxPlaces ? typed : typed + key
  return typed.length >= MAX_WHOLE_DIGITS ? typed : typed + key
}

interface Props {
  /** A fixed sign shown beside the number: "$" before for money, "%" after for percents, none for plain decimals. */
  sign?: { text: '$' | '%'; side: 'before' | 'after' }
  /**
   * Fixed per kind of answer (3 for decimals, 2 for money and percents; 6 for small scientific-notation numbers), never
   * taken from the answer (spec §8.2).
   */
  maxPlaces: 2 | 3 | 6
  /** Canonical text of what is typed, or null while it cannot be sent. */
  entry: (typed: string) => string | null
  /** Signed items (Negatives strand): a "−" key, also the "-" key on a keyboard; `entry` then reads a leading "−". */
  signed?: boolean
  disabled: boolean
  onAnswer: (given: string) => void
}

/**
 * Big digit keys, one decimal point key and a fixed sign (Stage 3 spec §8.2): money, decimal and percent answers.
 * Enter and Space are left to the focused button; only digits, the point and Backspace are taken from a keyboard.
 * Signed items add a "−" key (and take "-" from a keyboard) that puts the sign first or takes it away (spec §8.2). It
 * shows on every signed item, whatever the answer's sign, so it never hints at the answer (spec §4).
 */
export function NumberPad({ sign, maxPlaces, entry, signed = false, disabled, onAnswer }: Props) {
  // What is typed; on signed items it may start with "−". Unsigned items never have one, so they work as before.
  const [typed, setTyped] = useState('')
  const canonical = entry(typed)
  const neg = typed.startsWith(MINUS)
  const digits = neg ? typed.slice(1) : typed

  const type = (key: string): void => setTyped(t => {
    const s = t.startsWith(MINUS) ? MINUS : ''
    return s + addKey(t.slice(s.length), key, maxPlaces)
  })
  const erase = (): void => setTyped(t => t.slice(0, -1))
  const toggle = (): void => setTyped(toggleSign)
  const submit = (): void => { if (!disabled && canonical !== null) onAnswer(canonical) }
  const onKeyDown = (e: KeyboardEvent): void => {
    if (disabled) return
    if (/^[\d.]$/.test(e.key)) type(e.key)
    else if (e.key === 'Backspace') erase()
    else if (signed && (e.key === '-' || e.key === MINUS)) toggle()
    else return
    e.preventDefault()
  }
  const signEl = sign && <span class={`number-sign number-sign-${sign.side}`}>{sign.text}</span>
  const money = sign?.text === '$'

  return (
    <div class={`answers typed number-pad${money ? ' money-pad' : ''}`} onKeyDown={onKeyDown}>
      <div class="entry-label" id="number-entry-label">Your answer</div>
      <output class="number-entry" data-number-entry data-money-entry={money ? '' : undefined} aria-labelledby="number-entry-label">
        {neg && <span class="number-neg" role="img" aria-label="negative">{MINUS}</span>}
        {sign?.side === 'before' && signEl}{digits}{sign?.side === 'after' && signEl}
      </output>
      <div class="pad">
        {DIGITS.map(k => <button key={k} type="button" class="pad-key" disabled={disabled} onClick={() => type(k)}>{k}</button>)}
        <button type="button" class="pad-key" aria-label="Delete last digit" disabled={disabled} onClick={erase}>⌫</button>
        <button type="button" class="pad-key" disabled={disabled} onClick={() => type('0')}>0</button>
        <button type="button" class="pad-key" aria-label="Decimal point" disabled={disabled} onClick={() => type('.')}>.</button>
        {signed && <button type="button" class="pad-key pad-key-sign" aria-label="Negative sign" disabled={disabled} onClick={toggle}>{MINUS}</button>}
      </div>
      <button type="button" class="primary done" disabled={disabled || canonical === null} onClick={submit}>Done</button>
    </div>
  )
}
