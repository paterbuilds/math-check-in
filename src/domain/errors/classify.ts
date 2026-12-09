import { normalizeNumber } from '../answers'
import { factSlip, noCarry, shiftedPartial } from '../items/distractors'
import type { ErrorType, Item, Op } from '../types'

const compute = (a: number, b: number, op: Op): number | null => {
  switch (op) {
    case '+': return a + b
    case '-': return a - b
    case '×': return a * b
    case '÷': return b !== 0 && a % b === 0 ? a / b : null
  }
}

/** The correct digit string with one 0 inserted or one 0 removed. */
function oneZeroOff(correct: string, given: string): boolean {
  for (let i = 0; i <= correct.length; i++) if (correct.slice(0, i) + '0' + correct.slice(i) === given) return true
  for (let i = 0; i < correct.length; i++) {
    if (correct[i] === '0' && correct.slice(0, i) + correct.slice(i + 1) === given && given !== '') return true
  }
  return false
}

/** Basic facts: a one-row slip changes one operand by one (e.g. 7 x 8 -> 6 x 8). */
function oneRowSlips(a: number, b: number, op: Op): number[] {
  const isFact = op === '÷' ? a <= 144 && b <= 12 : a <= 18 && b <= 12
  if (!isFact) return []
  return [[a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]]
    .filter(([x, y]) => x >= 0 && y >= 0)
    .map(([x, y]) => compute(x, y, op))
    .filter((v): v is number => v !== null)
}

/**
 * What kind of slip a wrong typed answer looks like. Choice items return the chosen choice's error tag.
 * Typed items with operands are checked in order: regrouping, placeValue, fact, concept, lostTrack, else unknown.
 */
export function classifyError(item: Item, given: string): ErrorType {
  const answer = item.answer
  if (answer.kind === 'choice') return item.choices?.find(c => c.id === given)?.error ?? 'unknown'

  if (answer.kind !== 'number' && answer.kind !== 'digits') return 'unknown' // fraction, money and time errors are classified separately
  const correctStr = answer.kind === 'number' ? String(answer.value) : answer.value
  const correct = Number(correctStr)
  const cleaned = given.replace(/[,\s]/g, '')
  // Number answers are compared as numbers; digit answers keep their leading zeros.
  const givenNum = answer.kind === 'number' ? normalizeNumber(given) : /^\d+$/.test(cleaned) ? Number(cleaned) : null
  if (givenNum === null) return 'lostTrack'
  const givenStr = answer.kind === 'number' ? String(givenNum) : cleaned
  if (givenStr === correctStr) return 'unknown'

  const is = (candidate: number | null): boolean => candidate !== null && candidate !== correct && candidate === givenNum
  const ops = item.operands

  if (ops) {
    const { a, b, op } = ops
    if (op !== '÷' && is(noCarry(a, b, op))) return 'regrouping'
  }

  if (oneZeroOff(correctStr, givenStr) || is(correct * 10) || is(correct % 10 === 0 ? correct / 10 : null) || (ops?.op === '×' && is(shiftedPartial(ops.a, ops.b)))) {
    return 'placeValue'
  }

  if (ops) {
    const { a, b, op } = ops
    if (is(factSlip(a, b, op)) || oneRowSlips(a, b, op).some(v => is(v))) return 'fact'
    const others: (number | null)[] = [a + b, a - b, b - a, a * b, compute(a, b, '÷')]
    if (others.some(v => is(v))) return 'concept'
  }

  if (cleaned === '' || givenStr.length <= correctStr.length - 2) return 'lostTrack'
  return 'unknown'
}
