import { digits, PLACES } from './addition'
import type { Lesson, LessonStep, Mark } from './types'

/**
 * Multiplying a whole number by one digit in columns, the way a teacher writes it on a board: multiply each digit of
 * the top number from the right, add what was carried, and carry the tens of each result.
 */
export function multiplicationLesson(a: number, b: number): Lesson {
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
