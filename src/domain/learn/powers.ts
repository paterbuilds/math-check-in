import { formatNumber as fmt } from '../items/distractors'
import { toWords } from '../items/numberSense'
import { row, superText } from './lines'
import type { LinesLesson, LinesStep, Span } from './types'

const check = (base: number, exp: number): void => {
  if (!Number.isInteger(base) || !Number.isInteger(exp) || base < 2 || exp < 2 || !Number.isSafeInteger(base ** exp)) throw new Error('a power lesson needs a whole base and power, both 2 or more')
}

/** base × base × … (exp times), every part fresh or none. */
const factors = (base: number, exp: number, fresh: boolean): Span[] =>
  row(...Array.from({ length: exp }, (_v, k) => [...(k > 0 ? ['×'] : []), fresh ? { text: fmt(base), fresh: true as const } : fmt(base)]).flat())

/** The first two steps of both power lessons: the power, then the multiplication it stands for. */
function writeOut(base: number, exp: number): LinesStep[] {
  const b = fmt(base)
  return [
    { say: `Write the problem. It has a big ${b} and a small ${exp}.`, line: [{ text: b, sup: String(exp) }] },
    {
      say: `The small ${exp} says how many ${b}s to multiply. Write ${b} ${toWords(exp)} times with a times sign between them.`,
      line: factors(base, exp, true), under: [0, 0],
    },
  ]
}

/** What a power means: 3 with a small 4 is four 3s multiplied, not 3 × 4. */
export function expMeaningLesson(base: number, exp: number): LinesLesson {
  check(base, exp)
  const title = `${fmt(base)}${superText(String(exp))}`
  const times = Array<string>(exp).fill(fmt(base)).join(' × ')
  return {
    board: 'lines', skillId: 'exp-meaning', title,
    steps: [...writeOut(base, exp), { say: `${title} means ${times}. It does not mean ${fmt(base)} × ${exp}.` }],
  }
}
