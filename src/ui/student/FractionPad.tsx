import { useState } from 'preact/hooks'
import { parseFraction } from '../../domain/answers'

type Box = 'whole' | 'num' | 'den'
type Boxes = Record<Box, string>

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
const MAX_DIGITS = 6
const BOX_LABEL: Record<Box, string> = { whole: 'Whole number', num: 'Top number', den: 'Bottom number' }

/**
 * The answer the boxes spell, in canonical form ("1 3/4", "3/4", "2"), or null while it cannot be sent: nothing typed,
 * a top without a bottom (or the reverse), or a bottom of 0.
 */
export function fractionEntry(b: Boxes): string | null {
  if (b.num === '' && b.den === '') return b.whole === '' ? null : String(Number(b.whole))
  if (b.num === '' || b.den === '') return null
  const f = parseFraction(`${b.whole === '' ? '' : `${b.whole} `}${b.num}/${b.den}`)
  if (!f) return null
  return f.whole > 0 ? `${f.whole} ${f.num}/${f.den}` : `${f.num}/${f.den}`
}

interface Props { mixed: boolean; startWhole: boolean; disabled: boolean; onAnswer: (given: string) => void }

/**
 * A whole-number box (only when `mixed`), a top box over a bottom box, filled from big digit keys. Ruling R20: the whole
 * box is selected first when `startWhole` (a mixed number is asked for, so its whole part is typed first); otherwise the
 * top box is, and the optional whole box is reached by tapping it or by "Next box" after the bottom box.
 */
export function FractionPad({ mixed, startWhole, disabled, onAnswer }: Props) {
  const order: Box[] = mixed ? ['whole', 'num', 'den'] : ['num', 'den']
  const [boxes, setBoxes] = useState<Boxes>({ whole: '', num: '', den: '' })
  const [at, setAt] = useState<Box>(mixed && startWhole ? 'whole' : 'num')
  const entry = fractionEntry(boxes)

  const type = (d: string): void => setBoxes(b => (b[at].length >= MAX_DIGITS ? b : { ...b, [at]: b[at] + d }))
  const erase = (): void => setBoxes(b => ({ ...b, [at]: b[at].slice(0, -1) }))
  const next = (): void => setAt(order[(order.indexOf(at) + 1) % order.length])
  const submit = (): void => { if (!disabled && entry !== null) onAnswer(entry) }
  const onKeyDown = (e: KeyboardEvent): void => {
    if (disabled) return
    if (/^\d$/.test(e.key)) type(e.key)
    else if (e.key === 'Backspace') erase()
    else if (e.key === '/') next()
    else return
    e.preventDefault()
  }

  const box = (which: Box) => (
    <button type="button" class={`frac-box frac-box-${which}`} aria-pressed={at === which} disabled={disabled} onClick={() => setAt(which)}>
      <span class="sr-only">{BOX_LABEL[which]}</span>{' '}<span class="frac-box-value">{boxes[which]}</span>
    </button>
  )

  return (
    <div class="answers typed frac-pad" onKeyDown={onKeyDown}>
      <div class="frac-entry" role="group" aria-label="Your answer">
        {mixed && box('whole')}
        <div class="frac-entry-stack">
          {box('num')}
          <span class="frac-entry-bar" aria-hidden="true" />
          {box('den')}
        </div>
      </div>
      <div class="pad">
        {DIGITS.map(k => <button key={k} type="button" class="pad-key" disabled={disabled} onClick={() => type(k)}>{k}</button>)}
        <button type="button" class="pad-key" aria-label="Delete last digit" disabled={disabled} onClick={erase}>⌫</button>
        <button type="button" class="pad-key" disabled={disabled} onClick={() => type('0')}>0</button>
        <button type="button" class="pad-key pad-key-word" disabled={disabled} onClick={next}>Next box</button>
      </div>
      <button type="button" class="primary done" disabled={disabled || entry === null} onClick={submit}>Done</button>
    </div>
  )
}
