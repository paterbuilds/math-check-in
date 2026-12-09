import { expect, test } from 'vitest'
import { speakFrac, speakMath } from '../../src/domain/speakMath'
import { speakText } from '../../src/domain/items/wholeOpsCommon'
import type { Frac } from '../../src/domain/types'

const f = (whole: number, num: number, den: number): Frac => ({ whole, num, den })

test.each([
  [f(0, 1, 2), 'one half'],
  [f(0, 3, 4), 'three fourths'],
  [f(0, 5, 12), 'five twelfths'],
  [f(1, 3, 8), 'one and three eighths'],
  [f(2, 0, 1), 'two'],
  [f(1, 1, 2), 'one and a half'],
  [f(0, 3, 2), 'three halves'],
  [f(0, 1, 3), 'one third'],
  [f(0, 2, 5), 'two fifths'],
  [f(0, 7, 9), 'seven ninths'],
  [f(0, 9, 20), 'nine twentieths'],
  [f(0, 45, 60), 'forty-five sixtieths'],
  [f(0, 1, 21), 'one twenty-first'],
  [f(0, 0, 1), 'zero'],
])('speakFrac(%o) is "%s"', (fr, words) => {
  expect(speakFrac(fr)).toBe(words)
})

test.each([
  ['3/4 cup', 'three fourths cup'],
  ['$5.50', 'five dollars and fifty cents'],
  ['$5.00', 'five dollars'],
  ['$0.75', 'seventy-five cents'],
  ['$1.01', 'one dollar and one cent'],
  ['2:05', 'two oh five'],
  ['2:45', 'two forty-five'],
  ['2:00', "two o'clock"],
  ['Add 1 3/8 inches to 2 1/2 inches.', 'Add one and three eighths inches to two and a half inches.'],
  ['Which is greater: 3/5 or 3/8?', 'Which is greater: three fifths or three eighths?'],
  ['What is 2/3 of 24?', 'What is two thirds of twenty-four?'],
  ['Divide top and bottom by 2: 45/60', 'Divide top and bottom by two: forty-five sixtieths'],
])('speakMath("%s") is "%s"', (text, words) => {
  expect(speakMath(text)).toBe(words)
})

test.each([
  'You buy 3 shirts at $12 each and a hat for $5. What is the total cost?',
  '47 + 38 = ?',
  'A coworker simplified 3 + 4 × (6 − 2). Each line is one step.',
  'Start: 1,250 ÷ 5',
])('Stage 1 text with no fractions reads as speakText does: %s', text => {
  expect(speakMath(text)).toBe(speakText(text))
})
