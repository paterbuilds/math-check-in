import { num } from './areaRect'
import { row } from './lines'
import type { FigureLesson, FigureStep, Span } from './types'

const SKILL = 'sqrt'
const fresh = (text: string): Span => ({ text, fresh: true })
const lesson = (title: string, steps: FigureStep[]): FigureLesson => ({ board: 'figure', skillId: SKILL, title, steps })
const wholeRoot = (n: number): number | null => {
  const k = Math.round(Math.sqrt(n))
  return k * k === n && k > 0 ? k : null
}

/** "This square is made of 36 tiles. What is √36?": count the tiles along one side, then check side × side. */
export function rootTilesLesson(n: number): FigureLesson {
  const k = wholeRoot(n)
  if (k === null) throw new Error('the tiles must make a square')
  const q = `This square is made of ${num(n)} tiles. What is √${num(n)}?`
  return lesson(q, [
    { say: q, figure: { kind: 'tileSquare', side: k } },
    { say: `A square has the same number of tiles along each side. The square root is that number. Count the tiles along one side: ${k}.`, line: row('One side:', String(k)), note: true },
    { say: `Check: ${k} × ${k} = ${num(n)}, all the tiles in the square.`, line: row(String(k), '×', String(k), '=', num(n)), note: true },
    { say: `So √${num(n)} = ${k}.`, line: row(`√${num(n)}`, '=', fresh(String(k))), note: true },
    { say: `The square root of ${num(n)} is ${k}.` },
  ])
}

/**
 * "What is √196?" (or a story: a square's side from its area): the number that times itself makes n. Try 10, then 15
 * or 5, then go one at a time from the nearer of the two. Square roots up to 15.
 */
export function rootTryLesson(question: string, n: number, story?: { why: string; answer: (k: number) => string }): FigureLesson {
  const k = wholeRoot(n)
  if (k === null || k > 15) throw new Error('a whole square root up to 15')
  const thing = story ? 'the side' : 'the square root'
  const steps: FigureStep[] = [{ say: question }, {
    say: story ? story.why : `The square root of ${num(n)} is the number that times itself makes ${num(n)}.`,
    line: row(`√${num(n)}`, '=', '?'), note: true,
  }]
  const tryLine = (g: number, verdict: string): Span[] =>
    g === k ? row(String(g), '×', String(g), '=', num(g * g)) : row(String(g), '×', String(g), '=', `${num(g * g)},`, verdict)
  const verdict = (g: number): string => (g === k ? 'That is it.' : g < k ? 'That is too small.' : 'That is too big.')
  const word = (g: number): string => (g < k ? 'too small' : 'too big')
  steps.push({ say: `Try a round number first: 10 × 10 = 100. ${verdict(10)}`, line: tryLine(10, word(10)), note: true })
  if (k !== 10) {
    const second = k > 10 ? 15 : 5
    const sq = second * second
    const s2 = second === k ? verdict(second)
      : (second < k) === (10 < k) ? `That is ${word(second)} too, so go ${k < 10 ? 'down' : 'up'} from ${second}.`
      : `That is ${word(second)}, so ${thing} is between ${Math.min(10, second)} and ${Math.max(10, second)}.`
    steps.push({ say: `Try ${second}: ${second} × ${second} = ${num(sq)}. ${s2}`, line: tryLine(second, word(second)), note: true })
    if (second !== k) {
      const bracketed = (second < k) !== (10 < k)
      let g: number, dir: number, lead = ''
      if (!bracketed) { g = second; dir = k < second ? -1 : 1 } else {
        const [lo, hi] = second < 10 ? [second, 10] : [10, second]
        const fromLo = n - lo * lo <= hi * hi - n
        g = fromLo ? lo : hi
        dir = fromLo ? 1 : -1
        lead = `${num(n)} is closer to ${num(g * g)}, so go ${fromLo ? 'up' : 'down'} from ${g}. `
      }
      do {
        g += dir
        steps.push({ say: `${lead}Try ${g}: ${g} × ${g} = ${num(g * g)}. ${verdict(g)}`, line: tryLine(g, word(g)), note: true })
        lead = ''
      } while (g !== k)
    }
  }
  steps.push({ say: `So √${num(n)} = ${k}.`, line: row(`√${num(n)}`, '=', fresh(String(k))), note: true })
  steps.push({ say: story ? story.answer(k) : `The square root of ${num(n)} is ${k}.` })
  return lesson(question, steps)
}

/** √2,500: take the 0s off in pairs, find √25, then one 0 in the answer for each pair. */
export function rootRoundLesson(n: number): FigureLesson {
  const k = wholeRoot(n)
  let base = n, pairs = 0
  while (base % 100 === 0) { base /= 100; pairs++ }
  const b = wholeRoot(base)
  if (k === null || b === null || pairs === 0) throw new Error('a square number ending in pairs of 0s')
  const q = `What is √${num(n)}?`
  const pairWords = pairs === 1 ? 'one pair' : `${pairs} pairs`
  return lesson(q, [
    { say: q },
    { say: `Take the 0s off two at a time. ${num(n)} is ${base} with ${pairWords} of 0s.`, line: [{ text: `${num(n)}: ${base} and ${Array(pairs).fill('00').join(' ')}` }], note: true },
    { say: `√${base} = ${b}, because ${b} × ${b} = ${base}.`, line: row(`√${base}`, '=', String(b)), note: true },
    {
      say: `Each pair of 0s under the root gives one 0 in the answer. Write ${pairs === 1 ? 'one 0' : `${pairs} 0s`} after ${b}: ${num(k)}.`,
      line: row(`√${num(n)}`, '=', fresh(num(k))), note: true,
    },
    { say: `Check: ${num(k)} × ${num(k)} = ${num(n)}.`, line: row(num(k), '×', num(k), '=', num(n)), note: true },
    { say: `The square root of ${num(n)} is ${num(k)}.` },
  ])
}

/** "Which two whole numbers is √50 between?": the square numbers either side of 50. */
export function rootBetweenLesson(n: number): FigureLesson {
  if (wholeRoot(n) !== null || n < 2) throw new Error('not a square number')
  const k = Math.floor(Math.sqrt(n)), h = k + 1
  const q = `Which two whole numbers is √${num(n)} between?`
  const sq = (x: number): Span => ({ text: String(x), sup: '2' })
  const closer = n - k * k < h * h - n ? k : h
  return lesson(q, [
    { say: q },
    { say: `${num(n)} is not a square number, so its square root is not a whole number. Find the square numbers either side of ${num(n)}.` },
    { say: `${k}² = ${k} × ${k} = ${num(k * k)}. That is less than ${num(n)}.`, line: row(sq(k), '=', num(k * k)), note: true },
    { say: `${h}² = ${h} × ${h} = ${num(h * h)}. That is more than ${num(n)}.`, line: row(sq(h), '=', num(h * h)), note: true },
    { say: `${num(n)} is between ${num(k * k)} and ${num(h * h)}, so √${num(n)} is between √${num(k * k)} and √${num(h * h)}.`, line: [{ text: `${num(n)} is between ${num(k * k)} and ${num(h * h)}` }], note: true },
    { say: `That is, √${num(n)} is between ${k} and ${h}.`, line: row(`√${num(n)} is between`, fresh(`${k} and ${h}`)), note: true },
    { say: `√${num(n)} is between ${k} and ${h}, closer to ${closer}.` },
  ])
}
