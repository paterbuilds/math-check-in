import { num } from './amounts'
import { frac, row } from './lines'
import type { LinesLesson, LinesStep } from './types'

/**
 * "a : b = c : ?" three ways (Michael, 2026-12-17: all three, one example each): the times number from a to c, how
 * many go with 1 (b ÷ a), or cross-multiplying and dividing, which also works when the answer is a decimal.
 */
export function proportionLesson(a: number, b: number, c: number, method: 'times' | 'one' | 'cross'): LinesLesson {
  if (![a, b, c].every(n => Number.isInteger(n) && n >= 1)) throw new Error('three whole numbers from 1')
  if (method === 'times' && (c % a !== 0 || c === a)) throw new Error('the third number must be a multiple of the first')
  if (method === 'one' && (b % a !== 0 || b === a)) throw new Error('the second number must be a multiple of the first')
  if (method === 'cross' && (b * c * 100) % a !== 0) throw new Error('the answer must end within 2 places')
  const x = num((b * c * 100) / a)
  const done = `${a} : ${b} = ${c} : ${x}`
  const S = String
  const steps: LinesStep[] = [{ say: `Find the missing number. ${a} to ${b} is the same ratio as ${c} to the missing number.`, line: row(S(a), ':', S(b), '=', S(c), ':', '?') }]
  let close: string
  if (method === 'times') {
    const k = c / a
    steps.push(
      { say: `Look at the first numbers. ${a} became ${c}, and ${a} × ${k} = ${c}. So the times number is ${k}.`, line: row(S(a), '×', { text: S(k), fresh: true }, '=', S(c)), note: true },
      { say: `Do the same to the second number. ${b} × ${k} = ${x}.`, line: row(S(b), '×', S(k), '=', { text: x, fresh: true }), note: true },
    )
    close = `Both numbers were multiplied by ${k}.`
  } else if (method === 'one') {
    const u = b / a
    steps.push(
      { say: `Find how many go with 1 first. ${b} ÷ ${a} = ${u}, so each 1 goes with ${u}.`, line: row(S(b), '÷', S(a), '=', { text: S(u), fresh: true }), note: true },
      { say: `The third number is ${c}, so multiply it by ${u}. ${c} × ${u} = ${x}.`, line: row(S(c), '×', S(u), '=', { text: x, fresh: true }), note: true },
    )
    close = `The second number is always ${u} times the first.`
  } else {
    const bc = b * c
    steps.push(
      { say: 'Write each ratio as a fraction, with the first number on top.', line: row(frac(a, b), '=', frac(c, '?')), note: true },
      { say: `Cross-multiply: ${a} times the missing number equals ${b} × ${c}, which is ${bc}.`, line: row(S(a), '×', '?', '=', S(b), '×', S(c), '=', { text: S(bc), fresh: true }), note: true },
      { say: `Divide by ${a} to find the missing number. ${bc} ÷ ${a} = ${x}.`, line: row('?', '=', S(bc), '÷', S(a), '=', { text: x, fresh: true }), note: true },
    )
    close = 'Cross-multiplying works for any numbers, even when the answer is a decimal.'
  }
  steps.push(
    { say: `Write ${x} in place of the question mark: ${done}.`, line: row(S(a), ':', S(b), '=', S(c), ':', x), note: true },
    { say: `${done}. ${close}` },
  )
  return { board: 'lines', skillId: 'proportion', title: `${a} : ${b} = ${c} : ?`, steps }
}
