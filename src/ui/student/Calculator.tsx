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
  /** The next digit starts a new number (after an operator, = or a message). */
  fresh: boolean
  /** Shown instead of the number, e.g. "Can’t divide by 0"; the next digit or point starts over. */
  message: string | null
}

export const CALC_START: CalcState = { display: '0', exact: null, acc: null, op: null, fresh: true, message: null }

const DIV_ZERO = 'Can’t divide by 0'
const TOO_BIG = 'Too big to show'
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

/**
 * One key press on a basic four-function calculator (pure). Keys: digits, ".", "+", "−", "×", "÷", "=", "Clear".
 * Operations run left to right as keyed, like a basic calculator: 2 + 3 × 4 = gives 20.
 */
export function calcStep(s: CalcState, key: string): CalcState {
  if (key === 'Clear') return CALC_START
  if (/^\d$/.test(key) || key === '.') {
    const start = s.message !== null ? CALC_START : s
    if (start.fresh) return { ...start, display: key === '.' ? '0.' : key, exact: null, fresh: false, message: null }
    if (key === '.') return start.display.includes('.') || start.display.length >= MAX_DISPLAY ? start : { ...start, display: start.display + '.' }
    if (start.display.length >= MAX_DISPLAY) return start
    return { ...start, display: start.display === '0' ? key : start.display + key }
  }
  if (s.message !== null) return s
  if (isOp(key) || key === '=') {
    // A second operator in a row replaces the first.
    if (isOp(key) && s.fresh && s.op !== null) return { ...s, op: key }
    if (key === '=' && s.op === null) return { ...s, fresh: true }
    const r = compute(s)
    if ('message' in r) return { ...CALC_START, message: r.message }
    const shown = fit(r.value)
    if (shown === null) return { ...CALC_START, message: TOO_BIG }
    return { display: shown, exact: r.value, acc: key === '=' ? null : r.value, op: key === '=' ? null : key, fresh: true, message: null }
  }
  return s
}

const KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '=', '+']
const KEY_LABEL: Record<string, string> = { '÷': 'Divide', '×': 'Times', '−': 'Minus', '+': 'Plus', '=': 'Equals', '.': 'Point' }

/** A plain four-function calculator, shown only for skills where the GED allows one. */
export function Calculator() {
  const [state, setState] = useState<CalcState>(CALC_START)
  const press = (k: string): void => setState(s => calcStep(s, k))
  return (
    <div class="calculator" role="group" aria-label="Calculator">
      <output class="calc-display" aria-live="polite" data-calc-display data-message={state.message === null ? undefined : ''}>{calcShown(state)}</output>
      <div class="calc-keys">
        {KEYS.map(k => (
          <button key={k} type="button" aria-label={KEY_LABEL[k] ? `Calculator ${KEY_LABEL[k].toLowerCase()}` : `Calculator ${k}`} onClick={() => press(k)}>{k}</button>
        ))}
        <button type="button" class="calc-clear" aria-label="Calculator clear" onClick={() => press('Clear')}>Clear</button>
      </div>
    </div>
  )
}
