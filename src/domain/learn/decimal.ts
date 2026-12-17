import { addColumns, PLACES } from './addition'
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
