import { addColumns, digits, placeList, PLACES } from './addition'
import type { Lesson, LessonStep, Mark } from './types'

/**
 * Multiplying a whole number by one digit in columns, the way a teacher writes it on a board: multiply each digit of
 * the top number from the right, add what was carried, and carry the tens of each result.
 */
export function multiplicationLesson(a: number, b: number): Lesson {
  if (b >= 10) return twoDigitLesson(a, b)
  const da = digits(a)
  const width = da.length
  const total = String(a * b)
  const steps: LessonStep[] = [{
    say: `Write ${a} on top and ${b} under it, in the ones column.`,
    marks: [...da.map((d, col): Mark => ({ row: 'top', col, text: String(d) })), { row: 'bottom', col: 0, text: String(b) }],
  }]

  let carry = 0
  for (let col = 0; col < width; col++) {
    const product = b * da[col]
    const sum = product + carry
    const last = col === width - 1
    const lead = col === 0 ? `Start with the ${PLACES[col]}.` : `Now the ${PLACES[col]}.`
    const work = carry ? `${b} times ${da[col]} is ${product}, plus the carried ${carry} is ${sum}.` : `${b} times ${da[col]} is ${product}.`
    const marks: Mark[] = [{ row: 'sum', col, text: String(sum % 10) }]
    const tens = Math.floor(sum / 10)
    let write: string
    if (sum < 10) {
      write = `Write ${sum}.`
    } else if (last) {
      write = `There are no more columns, so write ${sum}.`
      marks.push({ row: 'sum', col: col + 1, text: String(tens) })
    } else {
      write = `Write ${sum % 10} and carry the ${tens} to the ${PLACES[col + 1]}.`
      marks.push({ row: 'carry', col: col + 1, text: String(tens) })
    }
    steps.push({ say: `${lead} ${work} ${write}`, marks, focusCol: col })
    carry = tens
  }

  steps.push({ say: `${a} times ${b} is ${total}.`, marks: [] })
  return { skillId: 'mul-multidigit', title: `${a} × ${b}`, sign: '×', cols: Math.max(width, total.length), steps }
}

/** How the steps of a two-row multiplication name things: by place (47 × 36) or plainly (3.4 × 2.6, done as 34 × 26). */
export interface RowWords {
  /** The first step of the first row: "Multiply by the 6 ones first." */
  first: string
  /** The step that writes the 0 under the second row: "Now multiply by the 3 tens. That is 30, so write a 0 in the ones first." */
  shift: string
  /** Add the rows naming no places ("Start on the right", "Next column"). */
  plain?: boolean
}

/**
 * The steps of multiplying by a two-digit number (ones digit not 0), after the set-up: multiply the top number by the
 * ones digit into the first row, write a 0 and multiply by the tens digit into the second row (its carries go in a
 * second small row), then add the two rows. A one-digit b is one row, written straight into the answer.
 * Returns the steps and the product.
 */
export function partialSteps(a: number, b: number, words: RowWords): { steps: LessonStep[]; product: number } {
  const da = digits(a)
  const [ones, tens] = digits(b)
  const steps: LessonStep[] = []
  const firstCarry = new Set<number>()

  const row = (m: number, part: 'part1' | 'part2' | 'sum', shift: number, carryRow: 'carry' | 'carry2', intro: string): void => {
    let carry = 0
    da.forEach((d, i) => {
      const product = m * d
      const sum = product + carry
      const last = i === da.length - 1
      const work = carry ? `${m} times ${d} is ${product}, plus the carried ${carry} is ${sum}.` : `${m} times ${d} is ${product}.`
      const marks: Mark[] = [{ row: part, col: i + shift, text: String(sum % 10) }]
      const up = Math.floor(sum / 10)
      let write: string
      if (sum < 10) {
        write = `Write ${sum}.`
      } else if (last) {
        write = `There are no more digits, so write ${sum}.`
        marks.push({ row: part, col: i + shift + 1, text: String(up) })
      } else {
        write = `Write ${sum % 10} and carry the ${up}.${carryRow === 'carry2' && firstCarry.has(i + 1) ? ' Write it above the first carry.' : ''}`
        marks.push({ row: carryRow, col: i + 1, text: String(up) })
        if (carryRow === 'carry') firstCarry.add(i + 1)
      }
      steps.push({ say: `${i === 0 && intro ? `${intro} ` : ''}${work} ${write}`, marks, focusCol: i + shift })
      carry = sum >= 10 ? up : 0
    })
  }

  if (b < 10) {
    row(b, 'sum', 0, 'carry', words.first)
    return { steps, product: a * b }
  }
  row(ones, 'part1', 0, 'carry', words.first)
  steps.push({ say: words.shift, marks: [{ row: 'part2', col: 0, text: '0' }], focusCol: 0 })
  row(tens, 'part2', 1, 'carry2', '')
  const adding = addColumns(digits(a * ones), digits(a * tens * 10), { carryRow: 'sumCarry', plain: words.plain })
  adding[0] = { ...adding[0], say: `Now add the two rows. ${adding[0].say}` }
  steps.push(...adding)
  return { steps, product: a * b }
}

/** 47 × 36: the two rows named by place. */
function twoDigitLesson(a: number, b: number): Lesson {
  const [ones, tens] = digits(b)
  const { steps, product } = partialSteps(a, b, {
    first: `Multiply by the ${ones} ones first.`,
    shift: `Now multiply by the ${tens} tens. That is ${tens * 10}, so write a 0 in the ones first.`,
  })
  const width = Math.max(digits(a).length, 2)
  return {
    skillId: 'mul-multidigit', title: `${a} × ${b}`, sign: '×', cols: Math.max(width, String(product).length), partials: true,
    steps: [
      {
        say: `Write ${a} on top and ${b} under it. Line up ${placeList(width)}.`,
        marks: [...digits(a).map((d, col): Mark => ({ row: 'top', col, text: String(d) })), ...digits(b).map((d, col): Mark => ({ row: 'bottom', col, text: String(d) }))],
      },
      ...steps,
      { say: `${a} times ${b} is ${product}.`, marks: [] },
    ],
  }
}
