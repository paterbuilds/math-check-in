import { frac, row } from './lines'
import type { LinesLesson, LinesStep } from './types'

const SKILL = 'ratio-meaning'
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1)

/** A mix of two things, measured in the same unit: rice and water in cups. */
interface Mix { intro: (a: number, b: number) => string; first: string; second: string; unit: string }

const MIXES = {
  rice: { intro: (a, b) => `A recipe uses ${a} cup${a === 1 ? '' : 's'} of rice for every ${b} cup${b === 1 ? '' : 's'} of water.`, first: 'rice', second: 'water', unit: 'cup' },
  concrete: { intro: (a, b) => `A concrete mix uses ${a} bucket${a === 1 ? '' : 's'} of cement for every ${b} bucket${b === 1 ? '' : 's'} of sand.`, first: 'cement', second: 'sand', unit: 'bucket' },
} satisfies Record<string, Mix>

const parts = (n: number): string => (n === 1 ? '1 part is' : `${n} parts are`)

/**
 * What a ratio means, on a bar: a parts of the first thing (solid) and b of the second (striped), so the whole is
 * a + b parts and each thing is a fraction of the whole. The bar is drawn, so a + b is 12 at most.
 */
export function ratioPartsLesson(a: number, b: number, mix: keyof typeof MIXES): LinesLesson {
  if (![a, b].every(n => Number.isInteger(n) && n >= 1) || a + b > 12) throw new Error('two whole numbers from 1, 12 parts at most')
  const m: Mix = MIXES[mix]
  const [t, r] = [a + b, `${a} : ${b}`]
  const bars = [{ parts: t, shaded: a, striped: b }]
  const of = (name: string, n: number): LinesStep['line'] => row(cap(name), '=', frac(n, t, { fresh: true }), 'of the mix')
  return {
    board: 'lines', skillId: SKILL, title: `${cap(m.first)} to ${m.second}, ${r}`,
    steps: [
      { say: `${m.intro(a, b)} The ratio of ${m.first} to ${m.second} is ${r}. Solid parts are ${m.first}, striped parts are ${m.second}.`, line: row(String(a), ':', String(b)), bars },
      { say: `Each part is 1 ${m.unit}. ${parts(a)} ${m.first} and ${parts(b)} ${m.second}, so the whole mix is ${a} + ${b} = ${t} parts.`, line: row(String(a), '+', String(b), '=', { text: String(t), fresh: true }), note: true },
      { say: `${cap(m.first)} is ${a} of the ${t} parts. So ${m.first} is ${a}/${t} of the whole mix.`, line: of(m.first, a), note: true },
      { say: `${cap(m.second)} is the other ${b} of the ${t} parts. So ${m.second} is ${b}/${t} of the mix.`, line: of(m.second, b), note: true },
      { say: `The ratio of ${m.first} to ${m.second} is ${r}. ${cap(m.first)} is ${a}/${t} of the mix and ${m.second} is ${b}/${t}.` },
    ],
  }
}

/** "a : b = ? : c": what turned b into c (multiply or divide), then the same to a. */
export function equalRatioLesson(a: number, b: number, c: number): LinesLesson {
  if (![a, b, c].every(n => Number.isInteger(n) && n >= 1) || b === c) throw new Error('three whole numbers from 1')
  const up = c % b === 0
  if (!up && b % c !== 0) throw new Error('the new number must be a multiple or a factor of the old one')
  const k = up ? c / b : b / c
  if (!up && a % k !== 0) throw new Error('the answer must be a whole number')
  const [op, x] = up ? ['×', a * k] : ['÷', a / k]
  const done = `${a} : ${b} = ${x} : ${c}`
  return {
    board: 'lines', skillId: SKILL, title: `${a} : ${b} = ? : ${c}`,
    steps: [
      { say: `Find the missing number. ${a} to ${b} is the same ratio as the missing number to ${c}. Equal ratios multiply both numbers by the same number.`, line: row(String(a), ':', String(b), '=', '?', ':', String(c)) },
      { say: `${b} became ${c}, and ${b} ${op} ${k} = ${c}. So ${up ? `the times number is ${k}` : `divide by ${k}`}.`, line: row(String(b), op, { text: String(k), fresh: true }, '=', String(c)), note: true },
      { say: `Do the same to the other number. ${a} ${op} ${k} = ${x}.`, line: row(String(a), op, String(k), '=', { text: String(x), fresh: true }), note: true },
      { say: `Write ${x} in place of the question mark: ${done}.`, line: row(String(a), ':', String(b), '=', String(x), ':', String(c)), note: true },
      { say: `${done}. Both numbers were ${up ? 'multiplied' : 'divided'} by ${k}.` },
    ],
  }
}

/**
 * A ratio table (two rows, cups of one thing and cups of another) with one blank, not in the first column: the times
 * number from the first column to the blank's column, read off the full row, then the same times number on the blank.
 */
export function ratioTableLesson(a: number, b: number, ks: number[], blank: { col: number; row: 0 | 1 }, names: [string, string]): LinesLesson {
  if (ks.length < 3 || blank.col < 1 || blank.col >= ks.length || ks[blank.col] % ks[0] !== 0) throw new Error('3 columns or more, the blank not in the first, a whole times number')
  const rows = [ks.map(k => k * a), ks.map(k => k * b)]
  const k = ks[blank.col] / ks[0]
  const [known, missing] = blank.row === 0 ? [1, 0] : [0, 1]
  const [fromK, fromM] = [rows[known][0], rows[missing][0]]
  const x = fromM * k
  const list = (v: string[]): string => `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}`
  const shown = rows.map((r, i) => r.map((v, j) => (i === blank.row && j === blank.col ? '?' : String(v))))
  const spoken = shown.map(v => list(v.map(s => (s === '?' ? 'a blank' : s))))
  const line = (i: number): LinesStep['line'] => [{ text: `${cap(names[i])}: ${shown[i].join(', ')}` }]
  const firstCol = `${rows[0][0]} cup${rows[0][0] === 1 ? '' : 's'} of ${names[0]} to ${rows[1][0]} cup${rows[1][0] === 1 ? '' : 's'} of ${names[1]}`
  return {
    board: 'lines', skillId: SKILL, title: `${cap(names[0])} and ${names[1]} table`,
    steps: [
      { say: `The table shows cups of ${names[0]} and cups of ${names[1]} in the same ratio. The ${names[0]} row is ${spoken[0]}.`, line: line(0), note: true },
      { say: `The ${names[1]} row is ${spoken[1]}. Find the number that goes in the blank.`, line: line(1), note: true },
      { say: `The first column is ${firstCol}. In the blank column, ${names[known]} is ${rows[known][blank.col]}, and ${fromK} × ${k} = ${rows[known][blank.col]}.`, line: row(String(fromK), '×', { text: String(k), fresh: true }, '=', String(rows[known][blank.col])), note: true },
      { say: `${cap(names[missing])} is multiplied by the same number. ${fromM} × ${k} = ${x}.`, line: row(String(fromM), '×', String(k), '=', { text: String(x), fresh: true }), note: true },
      { say: `The blank is ${x}. ${x} cups of ${names[missing]} go with ${rows[known][blank.col]} cups of ${names[known]}, the same ratio as ${a} : ${b}.` },
    ],
  }
}
