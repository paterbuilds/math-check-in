import { count, rep } from './chart'
import { num } from './numberline'
import type { ChartLesson, Counter, DotBlock } from './types'

/**
 * Adding a positive and a negative number with counters (Michael, 2026-12-17: a second method for neg-add): a dot
 * is positive 1, a ring is negative 1, and a dot with a ring makes 0. The bigger group is the top row, so each pair
 * is one above the other; the pairs are crossed out and what is left is the answer. Sizes 1 to 9.
 */
export function zeroPairsLesson(a: number, b: number): ChartLesson {
  if (![a, b].every(n => Number.isInteger(n) && n !== 0 && Math.abs(n) <= 9) || a < 0 === b < 0) throw new Error('counters need one positive and one negative whole number, each 9 or less in size')
  const title = `${num(a)} + ${b < 0 ? `(${num(b)})` : num(b)}`
  const [big, small] = Math.abs(a) >= Math.abs(b) ? [a, b] : [b, a]
  const kind = (n: number): Counter => (n > 0 ? 'dot' : 'ring')
  const [bn, sn] = [Math.abs(big), Math.abs(small)]
  const left = bn - sn
  const block = (cells: Counter[]): DotBlock => ({ cols: bn, cells })
  const name = kind(big)
  return {
    board: 'chart', skillId: 'neg-add', title,
    steps: [
      {
        say: `Find ${title} with counters. A dot is positive 1 and a ring is negative 1. Draw ${count(bn, name)} for ${num(big)}, and ${count(sn, kind(small))} under them for ${num(small)}.`,
        dots: { blocks: [block([...rep(name, bn), ...rep(kind(small), sn)])] },
      },
      {
        say: 'A dot and a ring together make 0. Cross out pairs, one dot with one ring, until one kind runs out.',
        dots: { blocks: [block([...rep('cross', sn), ...rep(name, left), ...rep('cross', sn)])] },
      },
      {
        say: left === 0
          ? `${count(sn, 'pair')} are crossed out and nothing is left, so the answer is 0.`
          : `${sn === 1 ? '1 pair is' : `${sn} pairs are`} crossed out. ${left === 1 ? `1 ${name} is` : `${left} ${name}s are`} left. ${name === 'dot' ? 'Dots are positive' : 'Rings are negative'}, so the answer is ${num(a + b)}.`,
        note: `${title} = ${num(a + b)}`,
      },
      { say: `${title} is ${num(a + b)}. ${left === 0 ? 'A number and its opposite add to 0.' : 'The bigger group decides the sign.'}` },
    ],
  }
}
