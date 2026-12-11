import { useState } from 'preact/hooks'
import type { Item } from '../../domain/types'
import { FractionPad } from './FractionPad'
import { MathText } from './MathText'
import { signedEntry } from '../../domain/answers'
import { decimalEntry, MINUS, moneyEntry, NumberPad, percentEntry, toggleSign } from './NumberPad'
import { TimeEntry } from './TimeEntry'
import { WorkedLines } from './Visual'

interface Props { item: Item; disabled: boolean; onAnswer: (given: string) => void }

/** Spot-the-mistake: choices are lines of the worked visual, picked by tapping the line (Ruling R7). */
export const picksLines = (item: Item): boolean =>
  item.visual?.kind === 'worked' && (item.choices ?? []).every(c => c.id.startsWith('line'))

/** Big choice buttons, tappable worked lines, the fraction, number (money, decimal, percent) or time pad, or a typed whole number with an on-screen number pad. */
export function AnswerInputs({ item, disabled, onAnswer }: Props) {
  if (item.answer.kind === 'choice') {
    const choices = item.choices ?? []
    if (picksLines(item) && item.visual?.kind === 'worked') {
      return (
        <div class="answers">
          <p class="hint">Tap the line with the mistake.</p>
          <WorkedLines lines={item.visual.lines} disabled={disabled} pick={{ ids: new Set(choices.map(c => c.id)), onPick: onAnswer }} />
        </div>
      )
    }
    return (
      <div class="answers choices">
        {choices.map(c => (
          <button key={c.id} type="button" class="choice" data-choice={c.id} disabled={disabled} onClick={() => onAnswer(c.id)}><MathText text={c.label} fractions={false} /></button>
        ))}
      </div>
    )
  }
  if (item.answer.kind === 'fraction') {
    // Ruling R13: always offer the whole-number box (showing it only for answers of 1 or more would give away the
    // answer's size), except when an improper fraction is asked for. Ruling R20: a mixed number asked for starts on the whole box.
    const { form } = item.answer
    return <FractionPad key={item.id} mixed={form !== 'improper'} startWhole={form === 'mixed'} disabled={disabled} onAnswer={onAnswer} />
  }
  // Stage 4 §8.2: every signed item gets the "−" key, whatever the answer's sign (spec §4: the pad never gives it away).
  const signed = item.signed === true
  if (item.answer.kind === 'money') {
    return <NumberPad key={item.id} sign={{ text: '$', side: 'before' }} maxPlaces={2} entry={signed ? signedMoney : moneyEntry} signed={signed} disabled={disabled} onAnswer={onAnswer} />
  }
  if (item.answer.kind === 'decimal') {
    // Spec §8.2: the place limit is fixed per kind (3 for decimals, 2 for percents), so it never hints at the answer.
    // Percent answers never take a sign in this stage. Small scientific-notation numbers take 6 places (Stage 4 §8.2).
    return item.answer.percent
      ? <NumberPad key={item.id} sign={{ text: '%', side: 'after' }} maxPlaces={2} entry={percentEntry} disabled={disabled} onAnswer={onAnswer} />
      : <NumberPad key={item.id} maxPlaces={item.padPlaces ?? 3} entry={signed ? signedDecimal : decimalEntry} signed={signed} disabled={disabled} onAnswer={onAnswer} />
  }
  if (item.answer.kind === 'time') return <TimeEntry key={item.id} mode={item.answer.mode} disabled={disabled} onAnswer={onAnswer} />
  return <WholeNumberPad key={item.id} signed={signed} disabled={disabled} onAnswer={onAnswer} />
}

const signedMoney = (typed: string): string | null => signedEntry('money', typed)
const signedDecimal = (typed: string): string | null => signedEntry('decimal', typed)

/** The whole-number box on signed items: a sign is kept only as the first character, and shown as the true minus "−". */
function signedFilter(raw: string): string {
  const neg = /^\s*[-−]/.test(raw)
  const rest = raw.replace(/[^\d,\s.$]/g, '')
  return neg ? MINUS + rest.replace(/^\s+/, '') : rest
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0']

/**
 * Whole-number answers: a typed box with an on-screen pad (Ruling S9: renamed from NumberPad). Items without `signed`
 * behave exactly as before and send the trimmed text. Signed items add a "−" key (the "-" key on a keyboard too) and
 * send the canonical signed form ("-5"); Done stays off until the entry reads as a number.
 */
function WholeNumberPad({ signed, disabled, onAnswer }: { signed: boolean; disabled: boolean; onAnswer: (given: string) => void }) {
  const [value, setValue] = useState('')
  const given = signed ? signedEntry('number', value) : value.trim() === '' ? null : value.trim()
  const submit = (): void => { if (given !== null && !disabled) onAnswer(given) }
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Enter') submit()
    else if (signed && (e.key === '-' || e.key === MINUS)) { e.preventDefault(); if (!disabled) setValue(toggleSign) }
  }
  return (
    <div class="answers typed">
      <label class="typed-label">
        <span>Your answer</span>
        {value.startsWith(MINUS) && <span class="sr-only">negative</span>}
        <input
          class="typed-input" type="text" inputMode="none" autoComplete="off" value={value} disabled={disabled}
          onInput={e => {
            const el = e.currentTarget as HTMLInputElement
            if (!signed) { setValue(el.value.replace(/[^\d,\s.$]/g, '')); return }
            // Set the box too: when the filtered text equals the state, Preact would not redraw and "−−12" would stay.
            const clean = signedFilter(el.value)
            el.value = clean
            setValue(clean)
          }}
          onKeyDown={onKeyDown}
        />
      </label>
      <div class="pad">
        {KEYS.map(k => (
          <button key={k} type="button" class="pad-key" disabled={disabled} onClick={() => setValue(v => v + k)}>{k}</button>
        ))}
        <button type="button" class="pad-key" aria-label="Delete last digit" disabled={disabled} onClick={() => setValue(v => v.slice(0, -1))}>⌫</button>
        {signed && <button type="button" class="pad-key pad-key-sign" aria-label="Negative sign" disabled={disabled} onClick={() => setValue(toggleSign)}>{MINUS}</button>}
      </div>
      <button type="button" class="primary done" disabled={disabled || given === null} onClick={submit}>Done</button>
    </div>
  )
}
