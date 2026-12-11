import { useState } from 'preact/hooks'
import type { Item } from '../../domain/types'
import { FractionPad } from './FractionPad'
import { MathText } from './MathText'
import { decimalEntry, moneyEntry, NumberPad, percentEntry } from './NumberPad'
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
  if (item.answer.kind === 'money') {
    return <NumberPad key={item.id} sign={{ text: '$', side: 'before' }} maxPlaces={2} entry={moneyEntry} disabled={disabled} onAnswer={onAnswer} />
  }
  if (item.answer.kind === 'decimal') {
    // Spec §8.2: the place limit is fixed per kind (3 for decimals, 2 for percents), so it never hints at the answer.
    return item.answer.percent
      ? <NumberPad key={item.id} sign={{ text: '%', side: 'after' }} maxPlaces={2} entry={percentEntry} disabled={disabled} onAnswer={onAnswer} />
      : <NumberPad key={item.id} maxPlaces={3} entry={decimalEntry} disabled={disabled} onAnswer={onAnswer} />
  }
  if (item.answer.kind === 'time') return <TimeEntry key={item.id} mode={item.answer.mode} disabled={disabled} onAnswer={onAnswer} />
  return <WholeNumberPad key={item.id} disabled={disabled} onAnswer={onAnswer} />
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0']

/** Whole-number answers: a typed box with an on-screen pad (Ruling S9: renamed from NumberPad, behaviour unchanged). */
function WholeNumberPad({ disabled, onAnswer }: { disabled: boolean; onAnswer: (given: string) => void }) {
  const [value, setValue] = useState('')
  const submit = (): void => { if (value.trim() !== '' && !disabled) onAnswer(value.trim()) }
  return (
    <div class="answers typed">
      <label class="typed-label">
        <span>Your answer</span>
        <input
          class="typed-input" type="text" inputMode="none" autoComplete="off" value={value} disabled={disabled}
          onInput={e => setValue((e.currentTarget as HTMLInputElement).value.replace(/[^\d,\s.$]/g, ''))}
          onKeyDown={e => { if (e.key === 'Enter') submit() }}
        />
      </label>
      <div class="pad">
        {KEYS.map(k => (
          <button key={k} type="button" class="pad-key" disabled={disabled} onClick={() => setValue(v => v + k)}>{k}</button>
        ))}
        <button type="button" class="pad-key" aria-label="Delete last digit" disabled={disabled} onClick={() => setValue(v => v.slice(0, -1))}>⌫</button>
      </div>
      <button type="button" class="primary done" disabled={disabled || value.trim() === ''} onClick={submit}>Done</button>
    </div>
  )
}
