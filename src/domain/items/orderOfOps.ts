import type { Rng } from '../rng'
import type { Item } from '../types'
import { formatNumber as fmt, lineChoices } from './distractors'
import { registerTemplates } from './generator'
import type { ItemTemplate } from './generator'
import { evalExpr, firstFalseLine, speakLines, speakText, superscript, typedMade } from './wholeOpsCommon'
import type { Made } from './wholeOpsCommon'

const SKILL = 'order-of-ops'

/**
 * An expression as tokens. '^' is a power (Stage 4 exp-order-of-ops): the number after it is the exponent, drawn as a
 * superscript ("3 ^ 2" renders "3²"). Order-of-ops expressions never contain it, so they render and step as before.
 */
export type Tok = number | '+' | '-' | '×' | '÷' | '(' | ')' | '^'
const isNum = (t: Tok | undefined): t is number => typeof t === 'number'

export const render = (toks: Tok[]): string =>
  toks.map(t => (t === '-' ? '−' : typeof t === 'number' ? fmt(t) : t)).join(' ').replace(/\( /g, '(').replace(/ \)/g, ')')
    .replace(/ \^ (\d+)/g, (_m, e: string) => superscript(Number(e)))

function applyOp(l: number, op: Tok, r: number): number {
  const v = op === '+' ? l + r : op === '-' ? l - r : op === '×' ? l * r : op === '^' ? l ** r : r !== 0 && l % r === 0 ? l / r : NaN
  if (!Number.isSafeInteger(v) || v < 0) throw new Error('not a whole number')
  return v
}

/** The operator the rules say to do next: innermost parentheses first, then powers, then × ÷, then + − (left to right). */
export function nextOpIndex(t: Tok[]): number {
  const close = t.indexOf(')')
  const lo = close < 0 ? 0 : t.lastIndexOf('(', close) + 1
  const hi = close < 0 ? t.length : close
  for (let i = lo; i < hi; i++) if (t[i] === '^') return i
  for (let i = lo; i < hi; i++) if (t[i] === '×' || t[i] === '÷') return i
  for (let i = lo; i < hi; i++) if (t[i] === '+' || t[i] === '-') return i
  throw new Error('nothing left to do')
}

/** Do the operator at index i (plus an optional slip), dropping parentheses around a finished number. */
export function applyAt(t: Tok[], i: number, adjust = 0): Tok[] {
  const v = applyOp(t[i - 1] as number, t[i], t[i + 1] as number) + adjust
  if (v < 0) throw new Error('negative')
  const out = [...t.slice(0, i - 1), v, ...t.slice(i + 2)]
  for (let k = 1; k + 1 < out.length; k++) {
    if (out[k - 1] === '(' && isNum(out[k]) && out[k + 1] === ')') { out.splice(k + 1, 1); out.splice(k - 1, 1); break }
  }
  return out
}

/** Left-to-right with no priority (the classic mistake): the first operator that sits between two plain numbers. */
export function leftmostIndex(t: Tok[]): number {
  for (let i = 1; i + 1 < t.length; i++) if ((t[i] === '+' || t[i] === '-' || t[i] === '×' || t[i] === '÷' || t[i] === '^') &&isNum(t[i - 1]) && isNum(t[i + 1])) return i
  return -1
}

// ---------- expression families ----------

const r = (rng: Rng, lo: number, hi: number): number => rng.int(lo, hi)

/** Each family gives the tokens; a family may produce an invalid draw, which the callers reject and retry. */
const SHORT: ((rng: Rng) => Tok[])[] = [
  rng => [r(rng, 2, 20), '+', r(rng, 2, 9), '×', r(rng, 2, 9)],
  rng => [r(rng, 3, 12), '×', r(rng, 2, 9), '-', r(rng, 1, 20)],
  rng => ['(', r(rng, 2, 15), '+', r(rng, 2, 15), ')', '×', r(rng, 2, 9)],
  rng => { const c = r(rng, 2, 9); return [r(rng, 10, 40), '-', c * r(rng, 2, 9), '÷', c] },
  rng => { const c = r(rng, 2, 9); return ['(', r(rng, 20, 60), '-', r(rng, 1, 19), ')', '÷', c] },
  rng => [r(rng, 2, 20), '+', r(rng, 2, 9), '×', r(rng, 2, 9), '-', r(rng, 1, 15)],
  rng => { const b = r(rng, 2, 9); return [b * r(rng, 2, 9), '÷', b, '+', r(rng, 2, 9), '×', r(rng, 2, 9)] },
]

/** Four operations each, so a worked solution has four steps. */
const LONG: ((rng: Rng) => Tok[])[] = [
  rng => { const e = r(rng, 2, 9); return [r(rng, 2, 20), '+', r(rng, 2, 9), '×', r(rng, 2, 9), '-', e * r(rng, 2, 9), '÷', e] },
  rng => { const e = r(rng, 2, 9); return ['(', r(rng, 2, 12), '+', r(rng, 2, 12), ')', '×', r(rng, 2, 9), '-', e * r(rng, 2, 9), '÷', e] },
  rng => [r(rng, 2, 9), '×', r(rng, 2, 9), '+', r(rng, 2, 9), '×', r(rng, 2, 9), '-', r(rng, 1, 20)],
  rng => { const e = r(rng, 2, 5); return [r(rng, 2, 20), '+', '(', r(rng, 5, 15), '-', r(rng, 1, 4), ')', '×', e * r(rng, 1, 3), '÷', e] },
]

/** Answer by stepping through the rules (the generator's own route); null if any step is not a whole number. */
export function reduce(t: Tok[]): number | null {
  try {
    let cur = t
    while (cur.length > 1) cur = applyAt(cur, nextOpIndex(cur))
    return cur[0] as number
  } catch { return null }
}

function symbolicMade(rng: Rng): Made {
  for (;;) {
    const toks = rng.pick(SHORT.concat(LONG))(rng)
    const answer = reduce(toks)
    if (answer === null || answer > 999) continue
    const text = render(toks)
    return typedMade(SKILL, 'symbolic', `${text} = ?`, `What is ${speakText(text)}?`, answer)
  }
}

function spotMade(rng: Rng): Made {
  for (let tries = 0; tries < 5000; tries++) {
    const start = rng.pick(LONG)(rng)
    const badLine = rng.int(0, 3)
    const kind = rng.pick(['order', 'slip'] as const)
    const lines: string[] = []
    let cur = start
    try {
      for (let k = 0; k < 4; k++) {
        const right = nextOpIndex(cur)
        let next: Tok[]
        if (k !== badLine) next = applyAt(cur, right)
        else if (kind === 'order') {
          const wrong = leftmostIndex(cur)
          if (wrong < 0 || wrong === right) throw new Error('no order trap')
          next = applyAt(cur, wrong)
        } else next = applyAt(cur, right, rng.pick([1, -1, 10, -10]))
        lines.push(`${k + 1}. ${render(cur)} = ${render(next)}`)
        cur = next
      }
    } catch { continue }
    if (cur.length !== 1) continue
    // The only false line must be the one we spoiled (a "mistake" that keeps the value would not show).
    let found: string
    try { found = firstFalseLine(lines) } catch { continue }
    if (found !== `line${badLine + 1}`) continue
    const prompt = `A coworker simplified ${render(start)}. Each line is one step. Which line has a mistake?`
    return {
      skillId: SKILL, format: 'spotMistake', prompt,
      speak: `${speakText(prompt)} ${speakLines(lines)}`,
      answer: { kind: 'choice', choiceId: `line${badLine + 1}` },
      choices: lineChoices(lines.length, badLine + 1),
      visual: { kind: 'worked', lines },
    }
  }
  throw new Error('could not build an order-of-operations worked solution')
}

// ---------- word problems ----------

interface Story { re: RegExp; make: (rng: Rng) => { prompt: string; answer: number }; solve: (m: RegExpMatchArray) => number }

const STORIES: Story[] = [
  {
    re: /^You buy ([\d,]+) shirts at \$([\d,]+) each and a hat for \$([\d,]+)\. What is the total cost\?$/,
    make: rng => { const a = r(rng, 2, 9), b = r(rng, 5, 30), c = r(rng, 5, 40); return { prompt: `You buy ${a} shirts at $${b} each and a hat for $${c}. What is the total cost?`, answer: a * b + c } },
    solve: m => Number(m[1]) * Number(m[2]) + Number(m[3]),
  },
  {
    re: /^You have \$([\d,]+)\. You buy ([\d,]+) tickets at \$([\d,]+) each\. How much money is left\?$/,
    make: rng => { const b = r(rng, 2, 8), c = r(rng, 5, 25), a = b * c + r(rng, 5, 80); return { prompt: `You have $${a}. You buy ${b} tickets at $${c} each. How much money is left?`, answer: a - b * c } },
    solve: m => Number(m[1]) - Number(m[2]) * Number(m[3]),
  },
  {
    re: /^A job pays \$([\d,]+) a week\. You spend \$([\d,]+) a week on the bus\. How much do you have left after ([\d,]+) weeks\?$/,
    make: rng => { const c = r(rng, 10, 40), a = c + r(rng, 100, 500), b = r(rng, 2, 8); return { prompt: `A job pays $${a} a week. You spend $${c} a week on the bus. How much do you have left after ${b} weeks?`, answer: b * (a - c) } },
    solve: m => (Number(m[1]) - Number(m[2])) * Number(m[3]),
  },
  {
    re: /^You and your friends split a \$([\d,]+) bill equally among ([\d,]+) people\. Each person also adds a \$([\d,]+) tip\. How much does each person pay\?$/,
    make: rng => { const b = r(rng, 2, 6), q = r(rng, 5, 30), c = r(rng, 1, 8); return { prompt: `You and your friends split a $${b * q} bill equally among ${b} people. Each person also adds a $${c} tip. How much does each person pay?`, answer: q + c } },
    solve: m => Number(m[1]) / Number(m[2]) + Number(m[3]),
  },
]

const TEMPLATES: ItemTemplate[] = [
  {
    id: `${SKILL}.symbolic`, skillId: SKILL, format: 'symbolic',
    make: rng => symbolicMade(rng),
    solve: (item: Item) => String(evalExpr(item.prompt.replace(/ = \?$/, ''))),
  },
  {
    id: `${SKILL}.word`, skillId: SKILL, format: 'word',
    make(rng) {
      const { prompt, answer } = rng.pick(STORIES).make(rng)
      return typedMade(SKILL, 'word', prompt, speakText(prompt), answer)
    },
    solve: item => {
      const text = item.prompt.replace(/,/g, '')
      for (const s of STORIES) { const m = text.match(s.re); if (m) return String(s.solve(m)) }
      throw new Error(`unknown story: ${item.prompt}`)
    },
  },
  {
    id: `${SKILL}.spotMistake`, skillId: SKILL, format: 'spotMistake',
    make: rng => spotMade(rng),
    solve: item => {
      if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
      return firstFalseLine(item.visual.lines)
    },
  },
]

/** Idempotent: re-registering replaces templates with the same id. */
export function registerOrderOfOps(): void {
  registerTemplates(TEMPLATES)
}
