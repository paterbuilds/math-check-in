import { addColumns, PLACES } from './addition'
import { partialSteps } from './multiplication'
import { subtractColumns, UNITS } from './subtraction'
import type { Lesson, LessonStep, Mark } from './types'

const DEC_PLACES = ['tenths', 'hundredths', 'thousandths']
const DEC_UNITS = ['tenth', 'hundredth', 'thousandth']
const COUNT = ['no', 'one', 'two', 'three']

/** Digits after the point in a number as written: "12.75" -> 2. */
export const afterPoint = (n: string): number => (n.includes('.') ? n.length - n.indexOf('.') - 1 : 0)

/** Digits from the right once the number has d digits after the point: ("4.5", 2) -> [0, 5, 4]. */
const padded = (n: string, d: number): number[] =>
  [...n.replace('.', '') + '0'.repeat(d - afterPoint(n))].reverse().map(Number)

/** n (in hundredths, say) written with d digits after the point: (855, 2) -> "8.55". */
export const showDecimal = (n: number, d: number): string =>
  d === 0 ? String(n) : `${Math.floor(n / 10 ** d)}.${String(n % 10 ** d).padStart(d, '0')}`

/**
 * Adding or subtracting decimals in columns, the way a teacher writes it on a board: line up the points, fill the
 * shorter number with 0s, work each column from the right as for whole numbers, and put the answer's point under the
 * others once the column right of it is done. money-change is the same work with dollars, ending with the change.
 */
export function decimalLesson(a: string, b: string, op: '+' | '−', skillId: string): Lesson {
  const money = skillId === 'money-change'
  const cash = (n: string): string => (money ? `$${n}` : n)
  const d = Math.max(afterPoint(a), afterPoint(b))
  const da = padded(a, d)
  const db = padded(b, d)
  const places = [...DEC_PLACES.slice(0, d).reverse(), ...PLACES]
  const units = [...DEC_UNITS.slice(0, d).reverse(), ...UNITS]
  const width = Math.max(da.length, db.length)
  const value = (ds: number[]): number => Number(ds.slice().reverse().join(''))
  const answer = showDecimal(op === '+' ? value(da) + value(db) : value(da) - value(db), d)

  /** Step 1 writes each number as given: its digits and its point. The 0s that fill it come in step 2. */
  const given = (n: string, ds: number[], row: 'top' | 'bottom'): Mark[] => {
    const fill = d - afterPoint(n)
    return [
      ...ds.slice(fill).map((x, i): Mark => ({ row, col: i + fill, text: String(x) })),
      ...(afterPoint(n) ? [{ row, col: d, text: '.' } as Mark] : []),
    ]
  }
  const steps: LessonStep[] = [{
    say: `Write ${cash(a)} on top and ${cash(b)} under it. Line up the decimal points.`,
    marks: [...given(a, da, 'top'), ...given(b, db, 'bottom')],
  }]

  const short = afterPoint(a) < d ? a : afterPoint(b) < d ? b : null
  if (short !== null) {
    const row = short === a ? 'top' : 'bottom'
    const had = afterPoint(short)
    const missing = d - had
    const zeros = missing === 1 ? 'a 0' : `${COUNT[missing]} 0s`
    const lastDigit = short[short.length - 1]
    const what = had === 0
      ? `${short} is a whole number, so write a point and ${zeros} after the ${lastDigit}.`
      : `${short} has no ${DEC_PLACES.slice(had, d).join(' or ')}, so write ${zeros} after the ${lastDigit}.`
    steps.push({
      say: `${what} Now both numbers have ${COUNT[d]} ${d === 1 ? 'digit' : 'digits'} after the point.`,
      marks: [
        ...(had === 0 ? [{ row, col: d, text: '.' } as Mark] : []),
        ...Array.from({ length: missing }, (_, i): Mark => ({ row, col: missing - 1 - i, text: '0' })),
      ],
    })
  }

  const point = (col: number): LessonStep[] =>
    col === d - 1 ? [{ say: 'Put the decimal point in the answer, under the other points.', marks: [{ row: 'sum', col: d, text: '.' }] }] : []
  steps.push(...(op === '+'
    ? addColumns(da, db, { places, after: point })
    : subtractColumns(da, db, answer.length - 1, places, units, point)))

  const said = `${cash(a)} ${op === '+' ? 'plus' : 'minus'} ${cash(b)} is ${cash(answer)}.`
  steps.push({ say: money ? `${said} That is the change.` : said, marks: [] })
  return { skillId, title: `${cash(a)} ${op} ${cash(b)}`, sign: op, cols: Math.max(width, answer.length - 1), decimals: d, steps }
}

/**
 * Multiplying decimals (b at most two digits, its last digit not 0), the way a teacher writes it on a board: line up
 * the last digits, multiply as whole numbers, then count the digits after both points and put the answer's point that
 * many digits from the right. The answer must have more digits than that count (no 0s to write in front).
 * method 'estimate' (Michael, 2026-12-17: a second way to place the point) rounds both numbers to whole numbers,
 * multiplies those, and puts the point where the answer comes out near that; both numbers must be 1 or more.
 */
export function decimalMultiplyLesson(a: string, b: string, method: 'count' | 'estimate' = 'count'): Lesson {
  const pa = afterPoint(a)
  const pb = afterPoint(b)
  const d = pa + pb
  const ints = (n: string): number[] => [...n.replace('.', '')].reverse().map(Number)
  const [A, B] = [a, b].map(n => Number(n.replace('.', '')))
  const given = (n: string, p: number, row: 'top' | 'bottom'): Mark[] => [
    ...ints(n).map((x, col): Mark => ({ row, col, text: String(x) })),
    ...(p ? [{ row, col: p, text: '.' } as Mark] : []),
  ]
  const [ones, tens] = ints(b)
  const { steps, product } = partialSteps(A, B, B < 10
    ? { first: `Multiply each digit by ${B}.`, shift: '', plain: true }
    : {
        first: `Start with the ${ones} in ${b}.`,
        shift: `Now multiply by the ${tens}. It is one place to the left, so write a 0 on the right first.`,
        plain: true,
      })
  const written = showDecimal(product, d)
  const zeros = /0+$/.exec(written.split('.')[1] ?? '')?.[0].length ?? 0
  const answer = zeros === d ? written.split('.')[0] : written.slice(0, written.length - zeros)
  const leaveOff = zeros === 0 ? '' : zeros === 1 ? ' The 0 at the end can be left off.' : ' The 0s at the end can be left off.'
  const [ra, rb] = [a, b].map(n => Math.round(Number(n)))
  if (method === 'estimate' && (d === 0 || Number(a) < 1 || Number(b) < 1)) throw new Error('estimating needs a decimal and two numbers of 1 or more')
  const abouts = [[a, ra], [b, rb]].filter(([n]) => String(n).includes('.')).map(([n, r]) => `${n} is about ${r}`)
  const place: LessonStep[] = method === 'count' ? [{
    say: `Count the digits after the points. ${a} has ${pa || 'none'} and ${b} has ${pb || 'none'}. That makes ${d}, so put the point ${d} ${d === 1 ? 'digit' : 'digits'} from the right.${leaveOff}`,
    marks: [{ row: 'sum', col: d, text: '.' }],
  }] : [
    { say: `The digits of the answer are ${product}. To place the point, estimate. ${abouts.join(' and ')}, and ${ra} times ${rb} is ${ra * rb}.`, marks: [] },
    {
      say: `The answer must be near ${ra * rb}. ${written} is near ${ra * rb}, but ${showDecimal(product, d - 1)} and ${showDecimal(product, d + 1)} are not. So the answer is ${written}.${leaveOff}`,
      marks: [{ row: 'sum', col: d, text: '.' }],
    },
  ]
  return {
    skillId: 'dec-multiply', title: `${a} × ${b}`, sign: '×', decimals: d,
    cols: Math.max(ints(a).length, ints(b).length, String(product).length),
    ...(B >= 10 ? { partials: true as const } : {}),
    steps: [
      {
        say: `Write ${a} on top and ${b} under it. Line up the last digits. For now, multiply as if there were no decimal points.`,
        marks: [...given(a, pa, 'top'), ...given(b, pb, 'bottom')],
      },
      ...steps,
      ...place,
      { say: `${a} times ${b} is ${answer}.`, marks: [] },
    ],
  }
}
