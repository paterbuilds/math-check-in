import { useState } from 'preact/hooks'

/** The display holds at most this many characters (digits, point and minus sign). */
export const MAX_DISPLAY = 12

type Op = '+' | '−' | '×' | '÷'

export interface CalcState {
  /** The number shown, at most MAX_DISPLAY characters ("0", "1.23", "-2", "5." while typing). */
  display: string
  /**
   * The full value behind a shown result (null while a number is being typed). Chaining uses it, so 100 ÷ 3 × 3 = gives
   * 100 rather than working on the rounded 33.333333333.
   */
  exact: number | null
  /** The running total (full value) and the operator waiting for its second number. */
  acc: number | null
  op: Op | null
  /** The next digit starts a new number (after an operator, =, √, x², π or a message). */
  fresh: boolean
  /** The last key was an operator, so another operator replaces it (after √, x² or π the shown number is an operand). */
  opJustPressed: boolean
  /** Shown instead of the number, e.g. "Can’t divide by 0"; the next digit or point starts over. */
  message: string | null
}

export const CALC_START: CalcState = { display: '0', exact: null, acc: null, op: null, fresh: true, opJustPressed: false, message: null }

const DIV_ZERO = 'Can’t divide by 0'
const TOO_BIG = 'Too big to show'
const NEG_ROOT = 'Can’t take the root of a negative'
const OPS: Record<Op, (a: number, b: number) => number> = { '+': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => a / b }
const isOp = (k: string): k is Op => k in OPS

/** What the calculator shows: the message, if there is one, or the number (with a real minus sign, "−7"). */
export const calcShown = (s: CalcState): string => s.message ?? s.display.replace('-', '−')

/**
 * `n` as display text of at most MAX_DISPLAY characters: rounded to 12 significant digits (so 0.1 + 0.2 shows 0.3),
 * then to as many decimal places as fit. Null when the whole-number part alone does not fit.
 */
function fit(n: number): string | null {
  if (!Number.isFinite(n)) return null
  const clean = Number(n.toPrecision(12))
  for (let places = MAX_DISPLAY - 2; places >= 0; places--) {
    const s = String(Number(clean.toFixed(places)))
    if (s.length <= MAX_DISPLAY && !/e/i.test(s)) return s
  }
  return null
}

/** Works out `acc op shown`: the new state showing the result, or a message (divide by 0, too big). */
function compute(s: CalcState): { value: number } | { message: string } {
  const b = s.exact ?? Number(s.display)
  if (s.acc === null || s.op === null) return { value: b }
  if (s.op === '÷' && b === 0) return { message: DIV_ZERO }
  return { value: OPS[s.op](s.acc, b) }
}

/** The shown number after √, x² or π (spec §8.2): kept at full value in `exact`, so 2 √ x² = gives 2. */
function showValue(s: CalcState, value: number): CalcState {
  const shown = fit(value)
  if (shown === null) return { ...CALC_START, message: TOO_BIG }
  return { ...s, display: shown, exact: value, fresh: true, opJustPressed: false, message: null }
}

/**
 * √, x² and π act at once, as the TI-30XS's one-touch keys do: √ and x² on the shown number (after an operator, the
 * number shown), π replacing it. The result is the number being keyed, so a waiting operator still applies to it.
 */
function unaryStep(s: CalcState, key: '√' | 'x²' | 'π'): CalcState {
  if (key === 'π') return showValue(s, Math.PI)
  const v = s.exact ?? Number(s.display)
  if (key === 'x²') return showValue(s, v * v)
  return v < 0 ? { ...CALC_START, message: NEG_ROOT } : showValue(s, Math.sqrt(v))
}

/**
 * One key press on a basic calculator (pure). Keys: digits, ".", "+", "−", "×", "÷", "=", "Clear", and Stage 5's
 * "√", "x²", "π". Operations run left to right as keyed, like a basic calculator: 2 + 3 × 4 = gives 20.
 */
export function calcStep(s: CalcState, key: string): CalcState {
  if (key === 'Clear') return CALC_START
  if (/^\d$/.test(key) || key === '.') {
    const start = s.message !== null ? CALC_START : s
    if (start.fresh) return { ...start, display: key === '.' ? '0.' : key, exact: null, fresh: false, opJustPressed: false, message: null }
    if (key === '.') return start.display.includes('.') || start.display.length >= MAX_DISPLAY ? start : { ...start, display: start.display + '.' }
    if (start.display.length >= MAX_DISPLAY) return start
    return { ...start, display: start.display === '0' ? key : start.display + key }
  }
  if (s.message !== null) return s
  if (key === '√' || key === 'x²' || key === 'π') return unaryStep(s, key)
  if (isOp(key) || key === '=') {
    // A second operator in a row replaces the first.
    if (isOp(key) && s.opJustPressed) return { ...s, op: key }
    if (key === '=' && s.op === null) return { ...s, fresh: true }
    const r = compute(s)
    if ('message' in r) return { ...CALC_START, message: r.message }
    const shown = fit(r.value)
    if (shown === null) return { ...CALC_START, message: TOO_BIG }
    return { display: shown, exact: r.value, acc: key === '=' ? null : r.value, op: key === '=' ? null : key, fresh: true, opJustPressed: key !== '=', message: null }
  }
  return s
}

/** Stage 5's one-touch keys, one row above the digits. */
const FN_KEYS = ['√', 'x²', 'π']
const KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '=', '+']
const KEY_LABEL: Record<string, string> = {
  '÷': 'Divide', '×': 'Times', '−': 'Minus', '+': 'Plus', '=': 'Equals', '.': 'Point', '√': 'Square root', 'x²': 'Square', 'π': 'Pi',
}
const keyName = (k: string): string => KEY_LABEL[k] ? `Calculator ${KEY_LABEL[k].toLowerCase()}` : `Calculator ${k}`

/** A basic calculator (four functions, √, x² and π), shown only for skills where the GED allows one. */
export function Calculator() {
  const [state, setState] = useState<CalcState>(CALC_START)
  const press = (k: string): void => setState(s => calcStep(s, k))
  return (
    <div class="calculator" role="group" aria-label="Calculator">
      <output class="calc-display" aria-live="polite" data-calc-display data-message={state.message === null ? undefined : ''}>{calcShown(state)}</output>
      <div class="calc-keys">
        <div class="calc-fn-row">
          {FN_KEYS.map(k => <button key={k} type="button" aria-label={keyName(k)} onClick={() => press(k)}>{k}</button>)}
        </div>
        {KEYS.map(k => (
          <button key={k} type="button" aria-label={keyName(k)} onClick={() => press(k)}>{k}</button>
        ))}
        <button type="button" class="calc-clear" aria-label="Calculator clear" onClick={() => press('Clear')}>Clear</button>
      </div>
    </div>
  )
}
