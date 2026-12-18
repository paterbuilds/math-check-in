import type { Lesson, LessonStep, Mark } from './types'

export const PLACES = ['ones', 'tens', 'hundreds', 'thousands', 'ten thousands', 'hundred thousands']

/** Digits from the right: 478 -> [8, 7, 4]. */
export const digits = (n: number): number[] => [...String(n)].reverse().map(Number)

/** "the ones, the tens and the hundreds" */
export const placeList = (n: number): string => {
  const names = PLACES.slice(0, n).map(p => `the ${p}`)
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/**
 * Adding two whole numbers in columns, the way a teacher writes it on a board: line the numbers up, then add each
 * column from the right, carrying when a column makes 10 or more.
 */
export function additionLesson(a: number, b: number): Lesson {
  const da = digits(a)
  const db = digits(b)
  const width = Math.max(da.length, db.length)
  const total = String(a + b)
  const steps: LessonStep[] = [{
    say: `Write ${a} on top and ${b} under it. Line up ${placeList(width)}.`,
    marks: [
      ...da.map((d, col): Mark => ({ row: 'top', col, text: String(d) })),
      ...db.map((d, col): Mark => ({ row: 'bottom', col, text: String(d) })),
    ],
  }]

  steps.push(...addColumns(da, db, {}))

  steps.push({ say: `${a} plus ${b} is ${total}.`, marks: [] })
  return { skillId: 'add-multidigit', title: `${a} + ${b}`, sign: '+', cols: Math.max(width, total.length), steps }
}

/**
 * The column steps of an addition, right to left, written in the sum row.
 */
export interface ColumnOptions {
  /** The name of each column from the right; decimals shift it. */
  places?: string[]
  /** Steps to add once a column is done (the answer's decimal point). */
  after?: (col: number) => LessonStep[]
  /** Where carried digits go: above the top number, or above the first partial-product row. */
  carryRow?: 'carry' | 'sumCarry'
  /** Name no places ("Start on the right", "Next column"): the digits are not ones and tens, as in dec-multiply. */
  plain?: boolean
}

export function addColumns(da: number[], db: number[], { places = PLACES, after, carryRow = 'carry', plain }: ColumnOptions): LessonStep[] {
  const steps: LessonStep[] = []
  const width = Math.max(da.length, db.length)
  let carry = 0
  for (let col = 0; col < width; col++) {
    const here = [da[col], db[col]].filter((d): d is number => d !== undefined)
    const sum = carry + here.reduce((x, y) => x + y, 0)
    const last = col === width - 1
    const lead = plain ? (col === 0 ? 'Start on the right.' : 'Next column.') : col === 0 ? `Start with the ${places[col]}.` : `Now the ${places[col]}.`
    const terms = [...(carry ? [`The carried ${carry}`] : []), ...here.map(String)]
    const work = terms.length === 1 ? `Only ${here[0]} is here.` : `${terms.join(' plus ')} is ${sum}.`
    const marks: Mark[] = [{ row: 'sum', col, text: String(sum % 10) }]
    let write: string
    if (sum < 10) {
      write = `Write ${sum}.`
    } else if (last) {
      write = `There are no more columns, so write ${sum}.`
      marks.push({ row: 'sum', col: col + 1, text: '1' })
    } else {
      write = `Write ${sum % 10} and carry the 1 to the ${plain ? 'next column' : places[col + 1]}.`
      marks.push({ row: carryRow, col: col + 1, text: '1' })
    }
    steps.push({ say: `${lead} ${work} ${write}`, marks, focusCol: col })
    if (after) steps.push(...after(col))
    carry = sum >= 10 ? 1 : 0
  }
  return steps
}
