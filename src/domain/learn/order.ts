import { formatNumber as fmt } from '../items/distractors'
import { toWords } from '../items/numberSense'
import { applyAt, nextOpIndex, render } from '../items/orderOfOps'
import type { Tok } from '../items/orderOfOps'
import { superText } from './lines'
import type { LinesLesson, LinesStep, Span } from './types'

type Op = '+' | '-' | '×' | '÷' | '^'
const RANK: Record<Op, number> = { '+': 1, '-': 1, '×': 2, '÷': 2, '^': 3 }
const VERB: Record<Op, string> = { '+': 'add', '-': 'subtract', '×': 'multiply', '÷': 'divide', '^': 'do the power' }
const WORD: Record<string, string> = { '+': 'plus', '-': 'minus', '×': 'times', '÷': 'divided by' }
const PAIR: Record<number, string> = { 1: 'Add and subtract', 2: 'Multiply and divide' }
const isOp = (t: Tok): t is Op => typeof t === 'string' && t in RANK
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1)

/**
 * Tokens as spans, with `at[k]` the span that token k is drawn in. A power is drawn on the span before it (after a
 * parenthesis it is a span of its own, so the parentheses can be underlined without it), and the spaces are spans of
 * their own.
 */
function spansOf(toks: Tok[], freshAt = -1): { spans: Span[]; at: number[] } {
  const spans: Span[] = []
  const at: number[] = []
  toks.forEach((t, k) => {
    if (t === '^' || toks[k - 1] === '^') {
      if (t !== '^' && toks[k - 2] === ')') spans.push({ text: '', sup: String(t) })
      else if (t !== '^') spans[spans.length - 1] = { ...spans[spans.length - 1], sup: String(t) }
      at[k] = spans.length - 1
      return
    }
    if (k > 0 && toks[k - 1] !== '(' && t !== ')') spans.push({ text: ' ' })
    at[k] = spans.length
    spans.push({ text: typeof t === 'number' ? fmt(t) : t === '-' ? '−' : t, ...(k === freshAt ? { fresh: true as const } : {}) })
  })
  return { spans, at }
}

/** "4 plus 3 is 7." A power is said as the multiplication it stands for. */
function arithmetic(l: number, op: Op, r: number, v: number): string {
  if (op !== '^') return `${fmt(l)} ${WORD[op]} ${fmt(r)} is ${fmt(v)}.`
  const means = r <= 3 ? Array<string>(r).fill(fmt(l)).join(' times ') : `${toWords(r)} ${fmt(l)}s multiplied`
  return `${fmt(l)}${superText(String(r))} is ${means}, which is ${fmt(v)}.`
}

/**
 * Order of operations, one operation per line: the part done next is underlined, and the next line has its answer in
 * its place with the rest copied. Which operation comes next is the question generator's own rule (nextOpIndex), so
 * the lesson and the questions cannot disagree. The rules are said in plain words, with no name for them
 * (Michael, 2026-12-17). Tokens with '^' (exp-order-of-ops) add "then powers".
 */
export function orderLesson(toks: Tok[], skillId = 'order-of-ops'): LinesLesson {
  const title = render(toks)
  const steps: LinesStep[] = [{
    say: `Write the problem. The order matters: parentheses first, ${toks.includes('^') ? 'then powers, ' : ''}then multiply and divide, then add and subtract.`,
    line: spansOf(toks).spans,
  }]
  let cur = toks
  /** Where the last step worked: inside parentheses that are still open, inside ones it finished, or outside. */
  let before: 'start' | 'open' | 'closed' | 'out' = 'start'
  while (cur.length > 1) {
    const i = nextOpIndex(cur)
    const op = cur[i] as Op
    const close = cur.indexOf(')')
    const inside = close >= 0
    const lo = inside ? cur.lastIndexOf('(', close) + 1 : 0
    const others = cur.slice(lo, inside ? close : cur.length).filter((t, k): t is Op => isOp(t) && lo + k !== i)
    // The op this one is done before: the highest-ranked one below it, leftmost.
    const lower = others.filter(o => RANK[o] < RANK[op]).sort((a, b) => RANK[b] - RANK[a])[0]
    const same = others.filter(o => RANK[o] === RANK[op])
    const where = inside
      ? before === 'open' ? 'Still inside the parentheses.' : before === 'closed' ? 'Now the next parentheses.' : 'Parentheses first.'
      : before === 'open' || before === 'closed' ? 'No parentheses are left.' : ''
    const why = same.some(o => o !== op) ? `${PAIR[RANK[op]]} rank the same, so go left to right.`
      : lower !== undefined ? `${cap(VERB[op])} before you ${VERB[lower]}.${same.length ? ' Go left to right.' : ''}`
        : same.length ? 'Go left to right.'
          : inside ? '' : `Now ${VERB[op]}.`
    const next = applyAt(cur, i)
    // The parentheses go when the number inside them is finished.
    const dropped = cur[i - 2] === '(' && cur[i + 2] === ')'
    const result = dropped ? i - 2 : i - 1
    const value = next[result] as number
    const write = steps.length === 1 && next.length > 1 ? `Write ${fmt(value)} in its place and copy the rest.` : ''
    const { at } = spansOf(cur)
    steps.push({
      say: [where, why, arithmetic(cur[i - 1] as number, op, cur[i + 1] as number, value), write].filter(Boolean).join(' '),
      line: spansOf(next, result).spans,
      under: dropped ? [at[i - 2], at[i + 2]] : [at[i - 1], at[i + 1]],
    })
    before = !inside ? 'out' : dropped ? 'closed' : 'open'
    cur = next
  }
  steps.push({ say: `${title} is ${fmt(cur[0] as number)}.` })
  return { board: 'lines', skillId, title, steps }
}
