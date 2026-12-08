import type { Rng } from '../rng'
import type { Item } from '../types'
import { choiceIdFor, factSlip, wrongOp } from './distractors'
import type { Op, Wrong } from './distractors'
import { registerTemplates } from './generator'
import type { ItemTemplate } from './generator'
import { choiceMade, numbersIn, plural, SPOKEN, SYMBOL, speakText, typedMade } from './wholeOpsCommon'

const FACT_SKILLS: { skillId: string; op: Op }[] = [
  { skillId: 'add-facts', op: '+' },
  { skillId: 'sub-facts', op: '-' },
  { skillId: 'mul-facts', op: '×' },
  { skillId: 'div-facts', op: '÷' },
]

export const apply = (a: number, b: number, op: Op): number => (op === '+' ? a + b : op === '-' ? a - b : op === '×' ? a * b : a / b)

/**
 * Operands for a fact. 'any' covers the whole fact table (add/multiply 0..12; subtract: minuend up to 18, subtrahend 0..12;
 * divide: divisor 1..12, quotient 0..12). 'natural' keeps stories sensible (no zeros, no "1 boxes").
 */
export function pair(rng: Rng, op: Op, kind: 'any' | 'natural'): [number, number] {
  const lo = kind === 'any' ? 0 : 1
  switch (op) {
    case '+': return [rng.int(lo, 12), rng.int(lo, 12)]
    case '×': return [rng.int(lo, 12), rng.int(lo, 12)]
    case '-': {
      const a = kind === 'any' ? rng.int(0, 18) : rng.int(2, 18)
      return [a, kind === 'any' ? rng.int(0, Math.min(a, 12)) : rng.int(1, Math.min(a - 1, 12))]
    }
    case '÷': {
      const d = kind === 'any' ? rng.int(1, 12) : rng.int(2, 12)
      return [d * rng.int(kind === 'any' ? 0 : 1, 12), d]
    }
  }
}

export const key = (a: number, b: number, op: Op): string => `${a}${op}${b}`

export function factWrongs(a: number, b: number, op: Op): Wrong[] {
  const t = apply(a, b, op)
  const all: Wrong[] = [
    { value: factSlip(a, b, op), error: 'fact' },
    { value: t + 1, error: 'fact' }, { value: t - 1, error: 'fact' }, { value: t + 2, error: 'fact' }, { value: t - 2, error: 'fact' },
    { value: wrongOp(a, b, op), error: 'concept' },
  ]
  return all.filter(w => w.value >= 0)
}

function symbolic(skillId: string, op: Op): ItemTemplate {
  return {
    id: `${skillId}.symbolic`, skillId, format: 'symbolic',
    make(rng) {
      const [a, b] = pair(rng, op, 'any')
      return typedMade(skillId, 'symbolic', `${a} ${SYMBOL[op]} ${b} = ?`, `What is ${speakText(String(a))} ${SPOKEN[op]} ${speakText(String(b))}?`, apply(a, b, op), { factKey: key(a, b, op), operands: { a, b, op } })
    },
    solve: item => {
      const m = item.prompt.match(/^(\d+) ([+−×÷]) (\d+) = \?$/)!
      const a = Number(m[1]), b = Number(m[3])
      return String(m[2] === '+' ? a + b : m[2] === '−' ? a - b : m[2] === '×' ? a * b : a / b)
    },
  }
}

interface Story { prompt: (a: number, b: number) => string }

const STORIES: Record<Op, Story[]> = {
  '+': [
    { prompt: (a, b) => `You sell ${a} ${plural(a, 'ticket')} in the morning and ${b} in the afternoon. How many tickets do you sell in all?` },
    { prompt: (a, b) => `A driver delivers ${a} ${plural(a, 'package')} before lunch and ${b} after lunch. How many packages is that in all?` },
  ],
  '-': [
    { prompt: (a, b) => `A shelf has ${a} cans. You sell ${b} ${plural(b, 'can')}. How many cans are left?` },
    { prompt: (a, b) => `You have ${a} ${plural(a, 'dollar')}. You spend ${b} ${plural(b, 'dollar')} on lunch. How many dollars are left?` },
  ],
  '×': [
    { prompt: (a, b) => `You have ${a} ${plural(a, 'box')}. Each box holds ${b} ${plural(b, 'can')}. How many cans do you have in all?` },
    { prompt: (a, b) => `You work ${a} ${plural(a, 'day')} and earn ${b} ${plural(b, 'dollar')} each day. How many dollars do you earn in all?` },
  ],
  '÷': [
    { prompt: (a, b) => `You split ${a} ${plural(a, 'dollar')} equally among ${b} people. How many dollars does each person get?` },
    { prompt: (a, b) => `You pack ${a} ${plural(a, 'can')} equally into ${b} boxes. How many cans go in each box?` },
  ],
}

/** Story problems: the two operands are the only numbers, in the order given (dividend first, minuend first). */
function word(skillId: string, op: Op): ItemTemplate {
  return {
    id: `${skillId}.word`, skillId, format: 'word',
    make(rng, { choices }) {
      const [a, b] = pair(rng, op, 'natural')
      const prompt = rng.pick(STORIES[op]).prompt(a, b)
      return choiceMade({ skillId, format: 'word', prompt, factKey: key(a, b, op) }, rng, apply(a, b, op), factWrongs(a, b, op), choices)
    },
    solve: item => {
      const [a, b] = numbersIn(item.prompt)
      return choiceIdFor(apply(a, b, op))
    },
  }
}

const visual = (skillId: string, op: Op): ItemTemplate => ({
  id: `${skillId}.visual`, skillId, format: 'visual',
  make(rng, { choices }) {
    switch (op) {
      case '+': {
        let a = rng.int(1, 12), b = rng.int(1, 12)
        while (a + b > 20) { a = rng.int(1, 12); b = rng.int(1, 12) }
        return choiceMade({ skillId, format: 'visual', prompt: 'The dots are in two groups. How many dots are there in all?', visual: { kind: 'dots', groups: [a, b] }, factKey: key(a, b, op) },
          rng, a + b, factWrongs(a, b, op), choices)
      }
      case '-': {
        const a = rng.int(2, 18), b = rng.int(1, Math.min(a - 1, 12))
        return choiceMade({ skillId, format: 'visual', prompt: 'Some dots are crossed out. How many dots are not crossed out?', visual: { kind: 'dots', groups: [a], crossed: b }, factKey: key(a, b, op) },
          rng, a - b, factWrongs(a, b, op), choices)
      }
      case '×': {
        const r = rng.int(1, 12), c = rng.int(1, 12)
        return choiceMade({ skillId, format: 'visual', prompt: 'The dots are in equal rows. How many dots are there in all?', visual: { kind: 'array', rows: r, cols: c }, factKey: key(r, c, op) },
          rng, r * c, factWrongs(r, c, op), choices)
      }
      case '÷': {
        const q = rng.int(1, 12), d = rng.int(1, 12)
        return choiceMade({ skillId, format: 'visual', prompt: `The array has ${q * d} dots, with ${d} in each row. How many rows are there?`, visual: { kind: 'array', rows: q, cols: d }, factKey: key(q * d, d, op) },
          rng, q, factWrongs(q * d, d, op), choices)
      }
    }
  },
  solve: (item: Item) => {
    const v = item.visual
    switch (v?.kind) {
      case 'dots': return choiceIdFor(v.crossed === undefined ? v.groups.reduce((s, x) => s + x, 0) : v.groups[0] - v.crossed)
      case 'array': return choiceIdFor(op === '÷' ? numbersIn(item.prompt)[0] / v.cols : v.rows * v.cols)
      default: throw new Error('no picture')
    }
  },
})

export const FACT_TEMPLATES: ItemTemplate[] = FACT_SKILLS.flatMap(({ skillId, op }) => [symbolic(skillId, op), word(skillId, op), visual(skillId, op)])

/** Idempotent: re-registering replaces templates with the same id. */
export function registerFacts(): void {
  registerTemplates(FACT_TEMPLATES)
}
