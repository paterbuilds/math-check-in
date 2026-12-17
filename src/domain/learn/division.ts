import type { DivisionLesson, DivisionMark, DivisionStep } from './types'

const TIMES = ['zero times', 'one time', 'two times', 'three times', 'four times', 'five times', 'six times', 'seven times', 'eight times', 'nine times']
/** "the first two digits" */
const COUNT = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']

/** A number's digits written in a row, right-aligned so its last digit is in col `right`. */
const written = (n: number, row: DivisionMark['row'], right: number, sub?: true): DivisionMark[] =>
  [...String(n)].reverse().map((d, i): DivisionMark => ({ row, col: right + i, text: d, ...(sub ? { sub } : {}) })).reverse()

/**
 * Long division of whole numbers by bring-down, the way a teacher writes it under a bracket: divide, multiply,
 * subtract, bring down the next digit. The check-in's questions always divide evenly, so a pair that leaves a
 * remainder is refused.
 */
export function divisionLesson(a: number, b: number): DivisionLesson {
  if (!Number.isInteger(a) || !Number.isInteger(b) || b < 2 || a < b || a % b !== 0) throw new Error(`divisionLesson: ${a} ÷ ${b} is not an even division`)
  const D = [...String(a)].map(Number)
  const n = D.length
  const col = (i: number): number => n - 1 - i
  const steps: DivisionStep[] = [{
    say: `Write ${a} under the bracket and ${b} outside it. We are finding how many ${b}s are in ${a}.`,
    marks: [...written(a, 'dividend', 0), ...written(b, 'divisor', 0)],
  }]

  /** The number being divided right now, and the working row it is written in (0 = still in the dividend). */
  let cur = D[0]
  let row = 0
  /** Divide cur by b: write the answer digit above digit i, then multiply and subtract. */
  const divide = (i: number, lead: string): void => {
    const q = Math.floor(cur / b)
    const p = q * b
    const why = b < 10 ? '' : p === cur ? `, because ${q} times ${b} is ${p}` : `, because ${q} times ${b} is ${p} and ${q + 1} times ${b} is ${p + b}, which is too big`
    steps.push({
      say: `${lead}${b} goes into ${cur} ${TIMES[q]}${why}. Write ${q} above the ${D[i]}.`,
      marks: [{ row: 'quotient', col: col(i), text: String(q) }], focusCol: col(i),
    })
    steps.push({
      say: `${q} times ${b} is ${p}. Write ${p} under the ${cur} and subtract. ${cur} minus ${p} is ${cur - p}.`,
      marks: [...written(p, row + 1, col(i), true), ...written(cur - p, row + 2, col(i))], focusCol: col(i),
    })
    cur -= p
    row += 2
  }

  let k = 1
  while (cur < b) cur = cur * 10 + D[k++]
  if (k === 1) {
    divide(0, `Start on the left with the ${D[0]}. `)
  } else {
    steps.push({
      say: `Start on the left. ${b} does not go into ${Math.floor(cur / 10)}, so use the first ${COUNT[k]} digits, ${cur}.`,
      marks: [], focusCol: col(k - 1),
    })
    divide(k - 1, '')
  }
  for (let i = k; i < n; i++) {
    cur = cur * 10 + D[i]
    steps.push({ say: `Bring down the ${D[i]}. That makes ${cur}.`, marks: [{ row, col: col(i), text: String(D[i]) }], focusCol: col(i) })
    if (cur >= b) divide(i, '')
    else {
      steps.push({
        say: cur === 0 ? `${b} goes into 0 zero times. Write 0 above the 0.` : `${b} does not go into ${cur}. Write 0 above the ${D[i]} to hold the place.`,
        marks: [{ row: 'quotient', col: col(i), text: '0' }], focusCol: col(i),
      })
    }
  }

  steps.push({ say: `Nothing is left over. ${a} divided by ${b} is ${a / b}.`, marks: [] })
  return { board: 'division', skillId: 'div-long', title: `${a} ÷ ${b}`, cols: n, divisorCols: String(b).length, steps }
}
