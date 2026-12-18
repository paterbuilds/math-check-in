import type { DivisionLesson, DivisionMark, DivisionStep } from './types'

const TIMES = ['zero times', 'one time', 'two times', 'three times', 'four times', 'five times', 'six times', 'seven times', 'eight times', 'nine times']
/** "the first two digits" */
const COUNT = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
/** The most 0s written after the dividend to keep going. */
const MAX_ADDED = 6

/** A number's digits written in a row, right-aligned so its last digit is in col `right`. */
const written = (n: number, row: DivisionMark['row'], right: number, sub?: true): DivisionMark[] =>
  [...String(n)].reverse().map((d, i): DivisionMark => ({ row, col: right + i, text: d, ...(sub ? { sub } : {}) })).reverse()

interface Work {
  /** The dividend's digits, left to right, as they stand once any point has moved. */
  D: number[]
  /** How many of those digits are before the point; D.length when there is no point. */
  P: number
  /** The whole-number divisor. */
  b: number
  /** The dividend as written, for "the point in 45.6" and "a 0 after 7.4". */
  shown: string
  /** Digit columns under the bracket, counting the 0s that will be added. */
  cols: number
}

/**
 * The steps of a long division by bring-down: divide, multiply, subtract, bring down the next digit. With a point in
 * the dividend, the answer's point goes above it before the first digit after it is used, and while something is
 * left at the end a 0 is written after the dividend and brought down.
 */
function divideSteps({ D, P, b, shown, cols }: Work): DivisionStep[] {
  const steps: DivisionStep[] = []
  const col = (i: number): number => cols - 1 - i
  const digit = (i: number): number => D[i] ?? 0
  /** The number being divided right now, and the working row it is written in (0 = still in the dividend). */
  let cur = 0
  let row = 0
  let justSubtracted = false
  /** Divide cur by b: write the answer digit above digit i, then multiply and subtract. */
  const divide = (i: number, lead: string): void => {
    const q = Math.floor(cur / b)
    const p = q * b
    const why = b < 10 ? '' : p === cur ? `, because ${q} times ${b} is ${p}` : `, because ${q} times ${b} is ${p} and ${q + 1} times ${b} is ${p + b}, which is too big`
    steps.push({
      say: `${lead}${b} goes into ${cur} ${TIMES[q]}${why}. Write ${q} above the ${digit(i)}.`,
      marks: [{ row: 'quotient', col: col(i), text: String(q) }], focusCol: col(i),
    })
    steps.push({
      say: `${q} times ${b} is ${p}. Write ${p} under the ${cur} and subtract. ${cur} minus ${p} is ${cur - p}.`,
      marks: [...written(p, row + 1, col(i), true), ...written(cur - p, row + 2, col(i))], focusCol: col(i),
    })
    cur -= p
    row += 2
    justSubtracted = true
  }

  const whole = Number(D.slice(0, P).join(''))
  let next: number
  if (whole >= b) {
    // 0s in front (0.96 after its point moved is 09.6) are passed over.
    const z = D.findIndex(d => d !== 0)
    let k = z + 1
    cur = D[z]
    while (cur < b) cur = cur * 10 + D[k++]
    if (k - z === 1) {
      divide(z, z === 0 ? `Start on the left with the ${D[z]}. ` : `Start with the ${D[z]}. `)
    } else {
      steps.push({
        say: `Start on the left. ${b} does not go into ${Math.floor(cur / 10)}, so use the first ${COUNT[k - z]} digits, ${cur}.`,
        marks: [], focusCol: col(k - 1),
      })
      divide(k - 1, '')
    }
    next = k
  } else {
    // A decimal with a whole part too small to divide: the answer starts 0 point.
    steps.push({
      say: `Start on the left. ${b} does not go into ${whole}. Write 0 above the ${D[P - 1]}.`,
      marks: [{ row: 'quotient', col: col(P - 1), text: '0' }], focusCol: col(P - 1),
    })
    cur = whole
    next = P
  }

  let dividend = shown
  for (let i = next; i < cols; i++) {
    if (i === P) steps.push({ say: `Put a point in the answer, straight above the point in ${shown}.`, marks: [{ row: 'quotient', col: col(P - 1), text: '.' }] })
    const d = digit(i)
    const left = cur
    cur = cur * 10 + d
    const below: DivisionMark[] = row ? [{ row, col: col(i), text: String(d) }] : []
    if (i >= D.length) {
      steps.push({
        say: `${left} is ${justSubtracted ? '' : 'still '}left. Write a 0 after ${dividend}${row ? ' and bring it down' : ''}. That makes ${cur}.`,
        marks: [{ row: 'dividend', col: col(i), text: '0' }, ...below], focusCol: col(i),
      })
      dividend += '0'
    } else if (row === 0) {
      steps.push({ say: `Use the next digit too, the ${d}. That makes ${cur}.`, marks: [], focusCol: col(i) })
    } else {
      steps.push({ say: `Bring down the ${d}. That makes ${cur}.`, marks: below, focusCol: col(i) })
    }
    if (cur >= b) divide(i, '')
    else {
      steps.push({
        say: cur === 0 ? `${b} goes into 0 zero times. Write 0 above the 0.` : `${b} does not go into ${cur}. Write 0 above the ${d} to hold the place.`,
        marks: [{ row: 'quotient', col: col(i), text: '0' }], focusCol: col(i),
      })
      justSubtracted = false
    }
  }
  return steps
}

/**
 * Long division of whole numbers, the way a teacher writes it under a bracket. The check-in's questions always
 * divide evenly, so a pair that leaves a remainder is refused.
 */
export function divisionLesson(a: number, b: number): DivisionLesson {
  if (!Number.isInteger(a) || !Number.isInteger(b) || b < 2 || a < b || a % b !== 0) throw new Error(`divisionLesson: ${a} ÷ ${b} is not an even division`)
  const D = [...String(a)].map(Number)
  const steps: DivisionStep[] = [{
    say: `Write ${a} under the bracket and ${b} outside it. We are finding how many ${b}s are in ${a}.`,
    marks: [...written(a, 'dividend', 0), ...written(b, 'divisor', 0)],
  }]
  steps.push(...divideSteps({ D, P: D.length, b, shown: String(a), cols: D.length }))
  steps.push({ say: `Nothing is left over. ${a} divided by ${b} is ${a / b}.`, marks: [] })
  return { board: 'division', skillId: 'div-long', title: `${a} ÷ ${b}`, cols: D.length, divisorCols: String(b).length, steps }
}

/**
 * Dividing decimals (given as written: "4.56", "1.2"). A decimal divisor is made whole first by moving the point the
 * same number of places in both numbers; then it is long division, with the answer's point straight above the
 * dividend's. A dividend with no point after the move must divide evenly: 0s are only added after a point.
 * Dividing by 10, 100 or 1000 is a different method (moving the point) and is not taught here.
 */
export function decimalDivisionLesson(a: string, b: string): DivisionLesson {
  const [aInt, aFrac = ''] = a.split('.')
  const [bInt, bFrac = ''] = b.split('.')
  const divisor = Number(bInt + bFrac)
  const shift = bFrac.length
  const given = [...aInt + aFrac].map(Number)
  const P = aInt.length + shift
  const D = [...given, ...Array<number>(Math.max(0, P - given.length)).fill(0)]
  // How many 0s have to be added after the dividend before nothing is left.
  let rest = D.reduce((r, d) => (r * 10 + d) % divisor, 0)
  let added = 0
  while (rest && added <= MAX_ADDED) { rest = rest * 10 % divisor; added++ }
  if (!/^\d+(\.\d+)?$/.test(a) || !/^\d+(\.\d+)?$/.test(b) || divisor < 2 || rest || (added && P === D.length)) {
    throw new Error(`decimalDivisionLesson: ${a} ÷ ${b} is not supported`)
  }
  const cols = D.length + added
  const col = (i: number): number => cols - 1 - i
  const shown = `${Number(D.slice(0, P).join(''))}${P < D.length ? `.${D.slice(P).join('')}` : ''}`
  const divisorDigits = [...bInt + bFrac]

  const steps: DivisionStep[] = [{
    say: `Write ${a} under the bracket and ${b} outside it.`,
    marks: [
      ...given.map((d, i): DivisionMark => ({ row: 'dividend', col: col(i), text: String(d) })),
      ...(aFrac ? [{ row: 'dividend', col: col(aInt.length - 1), text: '.' } as DivisionMark] : []),
      ...divisorDigits.map((d, i): DivisionMark => ({ row: 'divisor', col: divisorDigits.length - 1 - i, text: d })),
      ...(shift ? [{ row: 'divisor', col: shift, text: '.' } as DivisionMark] : []),
    ],
  }]
  if (shift) {
    steps.push({
      say: `${b} is not a whole number. Move the point ${shift} ${shift === 1 ? 'place' : 'places'} right in both numbers. ${b} becomes ${divisor} and ${a} becomes ${shown}.`,
      marks: [
        { row: 'divisor', col: shift, text: '.', strike: true, to: 0 },
        ...(aFrac ? [{ row: 'dividend', col: col(aInt.length - 1), text: '.', strike: true, to: col(P - 1) } as DivisionMark] : []),
        ...D.slice(given.length).map((_, j): DivisionMark => ({ row: 'dividend', col: col(given.length + j), text: '0' })),
        ...(P < D.length ? [{ row: 'dividend', col: col(P - 1), text: '.' } as DivisionMark] : []),
      ],
    })
  }
  const work = divideSteps({ D, P, b: divisor, shown, cols })
  steps.push(...work)
  // The answer as it now stands above the bracket.
  const at = (m: DivisionMark): number => m.col - (m.text === '.' ? 0.5 : 0)
  const answer = work.flatMap(s => s.marks).filter(m => m.row === 'quotient').sort((x, y) => at(y) - at(x)).map(m => m.text).join('')
  steps.push({ say: `Nothing is left over. ${a} divided by ${b} is ${answer}.`, marks: [] })
  return {
    board: 'division', skillId: 'dec-divide', title: `${a} ÷ ${b}`, cols, divisorCols: divisorDigits.length,
    decimals: answer.includes('.') ? answer.split('.')[1].length : 0, steps,
  }
}
