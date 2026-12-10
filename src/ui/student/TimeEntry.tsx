import { useState } from 'preact/hooks'

type Box = 'hours' | 'minutes'
type Boxes = Record<Box, string>
type Mode = 'clock' | 'duration'

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
/** A third minutes digit may be typed, so 100 or more shows on screen (and cannot be sent) instead of being swallowed. */
const MAX_DIGITS: Record<Mode, Record<Box, number>> = {
  clock: { hours: 2, minutes: 3 },
  duration: { hours: 3, minutes: 3 },
}
const BOX_LABEL: Record<Box, string> = { hours: 'Hours', minutes: 'Minutes' }

/**
 * The time the boxes spell ("2:45", "1h 30m"), or null while it cannot be sent: a clock box left empty, clock minutes
 * not two digits, a clock hour outside 1–12, or minutes of 100 or more. A duration may leave one box empty; it counts
 * as 0. Ruling R18: minutes 60–99 are sent as typed ("7:95", "1h 65m"), so they are graded wrong and classified
 * unitConversion instead of making the student change the answer.
 */
export function timeEntry(b: Boxes, mode: Mode): string | null {
  if (mode === 'clock') {
    const hours = Number(b.hours)
    if (b.hours === '' || hours < 1 || hours > 12 || b.minutes.length !== 2) return null
    return `${hours}:${b.minutes}`
  }
  if ((b.hours === '' && b.minutes === '') || b.minutes.length > 2) return null
  return `${Number(b.hours)}h ${Number(b.minutes)}m`
}

interface Props { mode: Mode; disabled: boolean; onAnswer: (given: string) => void }

/** Clock mode `__ : __`, duration mode `__ hours __ minutes`, filled from big digit keys (spec §8.2). */
export function TimeEntry({ mode, disabled, onAnswer }: Props) {
  const [boxes, setBoxes] = useState<Boxes>({ hours: '', minutes: '' })
  const [at, setAt] = useState<Box>('hours')
  const entry = timeEntry(boxes, mode)

  const type = (d: string): void => setBoxes(b => (b[at].length >= MAX_DIGITS[mode][at] ? b : { ...b, [at]: b[at] + d }))
  const erase = (): void => setBoxes(b => ({ ...b, [at]: b[at].slice(0, -1) }))
  const next = (): void => setAt(a => (a === 'hours' ? 'minutes' : 'hours'))
  const submit = (): void => { if (!disabled && entry !== null) onAnswer(entry) }
  const onKeyDown = (e: KeyboardEvent): void => {
    if (disabled) return
    if (/^\d$/.test(e.key)) type(e.key)
    else if (e.key === 'Backspace') erase()
    else if (e.key === ':' || e.key === ' ') next()
    else if (e.key === 'Enter') submit()
    else return
    e.preventDefault()
  }

  const box = (which: Box) => (
    <button type="button" class={`time-box time-box-${which}`} aria-pressed={at === which} disabled={disabled} onClick={() => setAt(which)}>
      <span class="sr-only">{BOX_LABEL[which]}</span>{' '}<span class="time-box-value" {...(mode === 'clock' && which === 'minutes' ? { 'data-placeholder': '00' } : {})}>{boxes[which]}</span>
    </button>
  )

  return (
    <div class={`answers typed time-pad time-pad-${mode}`} onKeyDown={onKeyDown}>
      <div class="time-entry" role="group" aria-label="Your answer">
        {mode === 'clock'
          ? <>{box('hours')}<span class="time-colon" aria-hidden="true">:</span>{box('minutes')}</>
          : <>{box('hours')}<span class="time-word" aria-hidden="true">hours</span>{box('minutes')}<span class="time-word" aria-hidden="true">minutes</span></>}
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
