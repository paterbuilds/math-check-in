import type { Rng } from '../rng'
import type { Item, LadderRung } from '../types'
import { digitsOf, formatNumber as fmt } from './distractors'
import type { Op } from './distractors'
import { registerTemplates } from './generator'
import type { ChoiceCount, ItemTemplate } from './generator'
import { WHOLE_OPS_SKILLS } from '../skillmap/wholeOps'
import { evalExpr, firstFalseLine, lineChoices, numbersIn, speakLines, speakText, SPOKEN, SYMBOL, typedMade } from './wholeOpsCommon'
import type { Made } from './wholeOpsCommon'

type Spec = { skillId: string; op: Op; rungs: LadderRung[] | undefined }

const SPECS: Spec[] = [
  { skillId: 'add-multidigit', op: '+' }, { skillId: 'sub-multidigit', op: '-' }, { skillId: 'sub-across-zeros', op: '-' },
  { skillId: 'mul-multidigit', op: '×' }, { skillId: 'div-long', op: '÷' },
].map(s => ({ ...s, op: s.op as Op, rungs: WHOLE_OPS_SKILLS.find(k => k.id === s.skillId)!.ladder }))

const PLACE = ['ones', 'tens', 'hundreds', 'thousands', 'ten-thousands']
const nonzeroPlaces = (n: number): { place: number; value: number }[] =>
  digitsOf(n).map((d, i) => ({ place: i, value: d * 10 ** i })).filter(x => x.value !== 0)

// ---------- operands ----------

/** Whole number with exactly `len` digits; sometimes has zeros inside. */
function digitsNumber(rng: Rng, len: number): number {
  let s = String(rng.int(1, 9))
  for (let i = 1; i < len; i++) s += rng.next() < 0.12 ? '0' : String(rng.int(0, 9))
  return Number(s)
}

interface Operands { a: number; b: number; answer: number }

/** `spot` asks for operands whose worked solution has at least two parts. */
export function operands(rng: Rng, skillId: string, A: number, B: number, spot: boolean): Operands {
  for (let tries = 0; tries < 2000; tries++) {
    switch (skillId) {
      case 'add-multidigit': { const a = digitsNumber(rng, A), b = digitsNumber(rng, B); return { a, b, answer: a + b } }
      case 'sub-multidigit': {
        let a = digitsNumber(rng, A), b = digitsNumber(rng, B)
        if (a === b) continue
        if (a < b) [a, b] = [b, a]
        if (spot && nonzeroPlaces(b).length < 2) continue
        return { a, b, answer: a - b }
      }
      case 'mul-multidigit': {
        const a = digitsNumber(rng, A), b = digitsNumber(rng, B)
        if (spot && nonzeroPlaces(a).length < 2) continue
        return { a, b, answer: a * b }
      }
      case 'div-long': {
        const d = B === 1 ? rng.int(2, 9) : rng.int(11, 99)
        if (d % 10 === 0) continue
        const lo = Math.max(2, Math.ceil(10 ** (A - 1) / d)), hi = Math.floor((10 ** A - 1) / d)
        if (lo > hi) continue
        const q = rng.int(lo, hi)
        if (q % 10 === 0) continue
        if (spot && nonzeroPlaces(q).length < 2) continue
        return { a: d * q, b: d, answer: q }
      }
      case 'sub-across-zeros': return acrossZeros(rng)
    }
  }
  throw new Error(`could not make operands for ${skillId}`)
}

/** True when column subtraction needs a borrow from a middle zero digit (the borrow passes through the zero). */
export function borrowCrossesZero(a: number, b: number): boolean {
  const da = digitsOf(a), db = digitsOf(b)
  let borrow = 0
  for (let i = 0; i < da.length; i++) {
    if (borrow === 1 && da[i] === 0 && i < da.length - 1) return true
    borrow = da[i] - borrow < (db[i] ?? 0) ? 1 : 0
  }
  return false
}

/** Minuend (3-5 digits) with a zero among its middle digits and a ones digit smaller than the subtrahend's, so borrowing crosses the zero. */
function acrossZeros(rng: Rng): Operands {
  for (;;) {
    const len = rng.int(3, 5)
    const d = [rng.int(1, 9)]
    for (let i = 1; i < len - 1; i++) d.push(rng.next() < 0.7 ? 0 : rng.int(1, 9))
    if (!d.slice(1).includes(0)) d[rng.int(1, len - 2)] = 0
    const last = rng.int(0, 8)
    const a = Number(d.join('') + last)
    const bLast = rng.int(last + 1, 9)
    const maxHigh = Math.floor((a - 1 - bLast) / 10)
    if (maxHigh < 1) continue
    const b = rng.int(1, maxHigh) * 10 + bLast
    if (!borrowCrossesZero(a, b)) continue
    return { a, b, answer: a - b }
  }
}

// ---------- worked solutions for spot-the-mistake ----------

const DELTAS = [1, -1, 10, -10, 100]

/** Lines (without numbers) for a worked solution, with one stated value wrong. null if the slip leaves the arithmetic nonsense. */
function worked(op: Op, a: number, b: number, bad: number, delta: number): { lines: string[]; checkable: number } | null {
  const lines: string[] = []
  let m = 0
  const slip = (v: number): number => (m++ === bad ? v + delta : v)
  switch (op) {
    case '+': {
      lines.push(`Start: ${fmt(a)} + ${fmt(b)}`)
      const da = digitsOf(a), db = digitsOf(b), stated: number[] = []
      for (let i = 0; i < Math.max(da.length, db.length); i++) {
        const pa = (da[i] ?? 0) * 10 ** i, pb = (db[i] ?? 0) * 10 ** i
        const v = slip(pa + pb)
        stated.push(v)
        lines.push(`${cap(PLACE[i])}: ${fmt(pa)} + ${fmt(pb)} = ${fmt(v)}`)
      }
      const total = slip(stated.reduce((s, x) => s + x, 0))
      lines.push(`Add the parts: ${stated.map(fmt).join(' + ')} = ${fmt(total)}`, `Answer: ${fmt(total)}`)
      break
    }
    case '-': {
      lines.push(`Start: ${fmt(a)} − ${fmt(b)}`)
      let running = a
      for (const { place, value } of nonzeroPlaces(b).reverse()) {
        const v = slip(running - value)
        lines.push(`Take away the ${PLACE[place]}: ${fmt(running)} − ${fmt(value)} = ${fmt(v)}`)
        running = v
      }
      lines.push(`Answer: ${fmt(running)}`)
      break
    }
    case '×': {
      lines.push(`Start: ${fmt(a)} × ${fmt(b)}`)
      const stated: number[] = []
      for (const { place, value } of nonzeroPlaces(a)) {
        const v = slip(value * b)
        stated.push(v)
        lines.push(`Multiply the ${PLACE[place]}: ${fmt(value)} × ${fmt(b)} = ${fmt(v)}`)
      }
      const total = slip(stated.reduce((s, x) => s + x, 0))
      lines.push(`Add the parts: ${stated.map(fmt).join(' + ')} = ${fmt(total)}`, `Answer: ${fmt(total)}`)
      break
    }
    case '÷': {
      lines.push(`Start: ${fmt(a)} ÷ ${fmt(b)}`)
      let running = a
      const parts = nonzeroPlaces(a / b).reverse()
      for (const { value } of parts) {
        const v = slip(running - b * value)
        lines.push(`Take out ${fmt(b)} × ${fmt(value)}: ${fmt(running)} − ${fmt(b * value)} = ${fmt(v)}`)
        running = v
      }
      lines.push(`Answer: ${fmt(a / b)}`)
      break
    }
  }
  if (bad >= m) throw new Error('bad line out of range')
  const numbered = lines.map((l, i) => `${i + 1}. ${l}`)
  const stateds = numbered.slice(1).filter(l => /^\d+\. [^:]+: .+ = .+$/.test(l)).map(l => l.match(/ = (.+)$/)![1])
  if (stateds.some(s => s.startsWith('-'))) return null
  return { lines: numbered, checkable: m }
}

const cap = (s: string): string => s[0].toUpperCase() + s.slice(1)

function spotMade(rng: Rng, skillId: string, op: Op, o: Operands, choices: ChoiceCount, rungId?: string): Made {
  for (let tries = 0; tries < 200; tries++) {
    const probe = worked(op, o.a, o.b, 0, 0)!
    const bad = rng.int(0, probe.checkable - 1)
    // A longer-division slip can only push the leftover up; other operations may go either way.
    const delta = op === '÷' ? rng.pick([1, 10, 100]) : rng.pick(DELTAS)
    const w = worked(op, o.a, o.b, bad, delta)
    if (!w) continue
    const checkableLines = w.lines.map((l, i) => (i > 0 && / = /.test(l) ? i + 1 : 0)).filter(Boolean)
    const badLine = checkableLines[bad]
    const prompt = `A coworker worked out ${fmt(o.a)} ${SYMBOL[op]} ${fmt(o.b)}. Each line is one step. Which line has a mistake?`
    return {
      skillId, format: 'spotMistake', prompt,
      speak: `${speakText(prompt)} ${speakLines(w.lines)}`,
      answer: { kind: 'choice', choiceId: `line${badLine}` },
      choices: lineChoices(rng, w.lines.length, badLine, checkableLines, choices),
      visual: { kind: 'worked', lines: w.lines },
      ...(rungId ? { rungId } : {}),
    }
  }
  throw new Error('could not build a worked solution')
}

// ---------- word problems ----------

interface WordStory { text: (a: number, b: number) => string }
const usd = (n: number): string => `$${fmt(n)}`

const WORDS: Record<Op, WordStory[]> = {
  '+': [
    { text: (a, b) => `A store took in ${usd(a)} on Saturday and ${usd(b)} on Sunday. How much did it take in all?` },
    { text: (a, b) => `A driver went ${fmt(a)} miles last month and ${fmt(b)} miles this month. How many miles is that in all?` },
  ],
  '-': [
    { text: (a, b) => `Your account had ${usd(a)}. You paid ${usd(b)} in bills. How much is left?` },
    { text: (a, b) => `A warehouse had ${fmt(a)} boxes. It shipped out ${fmt(b)} boxes. How many boxes are left?` },
  ],
  '×': [
    { text: (a, b) => `Each case holds ${fmt(a)} cans. A store orders ${fmt(b)} cases. How many cans is that in all?` },
    { text: (a, b) => `A plant makes ${fmt(a)} parts each week. How many parts does it make in ${fmt(b)} weeks?` },
  ],
  '÷': [
    { text: (a, b) => `A company packs ${fmt(a)} bottles into cases of ${fmt(b)}. How many cases does it fill?` },
    { text: (a, b) => `A bank shares ${usd(a)} equally among ${fmt(b)} accounts. How many dollars does each account get?` },
  ],
}

const ACROSS_ZEROS_WORDS: WordStory[] = [
  { text: (a, b) => `Your account had ${usd(a)}. You paid ${usd(b)} for repairs. How much is left?` },
  { text: (a, b) => `A warehouse had ${fmt(a)} boxes. It shipped out ${fmt(b)} boxes. How many boxes are left?` },
]

// ---------- templates ----------

function solveSymbolic(item: Item): string {
  const m = item.prompt.match(/^([\d,]+) ([+−×÷]) ([\d,]+) = \?$/)!
  return String(evalExpr(`${m[1]} ${m[2]} ${m[3]}`))
}

function solveWord(item: Item): string {
  const [a, b] = numbersIn(item.prompt)
  switch (item.skillId) {
    case 'add-multidigit': return String(a + b)
    case 'mul-multidigit': return String(a * b)
    case 'div-long': return String(a / b)
    default: return String(a - b)
  }
}

function solveSpot(item: Item): string {
  if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
  return firstFalseLine(item.visual.lines)
}

function templatesFor(spec: Spec, rung?: LadderRung): ItemTemplate[] {
  const { skillId, op } = spec
  const suffix = rung ? `.${rung.id}` : ''
  const dims = (): [number, number] => (rung ? [rung.digitsA, rung.digitsB] : [0, 0])
  const base = { skillId, ...(rung ? { rungId: rung.id } : {}) }
  const rungField = rung ? { rungId: rung.id } : {}
  return [
    {
      ...base, id: `${skillId}.symbolic${suffix}`, format: 'symbolic',
      make(rng) {
        const [A, B] = dims()
        const o = operands(rng, skillId, A, B, false)
        return typedMade(skillId, 'symbolic', `${fmt(o.a)} ${SYMBOL[op]} ${fmt(o.b)} = ?`,
          `What is ${speakText(String(o.a))} ${SPOKEN[op]} ${speakText(String(o.b))}?`, o.answer, { ...rungField, operands: { a: o.a, b: o.b, op } })
      },
      solve: solveSymbolic,
    },
    {
      ...base, id: `${skillId}.word${suffix}`, format: 'word',
      make(rng) {
        const [A, B] = dims()
        const o = operands(rng, skillId, A, B, false)
        const stories = skillId === 'sub-across-zeros' ? ACROSS_ZEROS_WORDS : WORDS[op]
        const prompt = rng.pick(stories).text(o.a, o.b)
        return typedMade(skillId, 'word', prompt, speakText(prompt), o.answer, { ...rungField, operands: { a: o.a, b: o.b, op } })
      },
      solve: solveWord,
    },
    {
      ...base, id: `${skillId}.spotMistake${suffix}`, format: 'spotMistake',
      make(rng, { choices }) {
        const [A, B] = dims()
        return spotMade(rng, skillId, op, operands(rng, skillId, A, B, true), choices, rung?.id)
      },
      solve: solveSpot,
    },
  ]
}

export const MULTIDIGIT_TEMPLATES: ItemTemplate[] = SPECS.flatMap(spec => spec.rungs ? spec.rungs.flatMap(r => templatesFor(spec, r)) : templatesFor(spec))

/** Idempotent: re-registering replaces templates with the same id. */
export function registerMultidigit(): void {
  registerTemplates(MULTIDIGIT_TEMPLATES)
}
