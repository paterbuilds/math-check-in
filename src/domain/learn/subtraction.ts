import { digits, placeList, PLACES } from './addition'
import type { Lesson, LessonStep, Mark } from './types'

/** One of each place: "take 1 ten". */
export const UNITS = ['one', 'ten', 'hundred', 'thousand', 'ten thousand', 'hundred thousand']

const list = (parts: string[]): string =>
  parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`

/**
 * Subtracting whole numbers in columns (a larger than b), the way a teacher writes it on a board: when the top digit
 * is too small, take 1 from the next place, cross out and write the new digits small above. When the next place
 * has 0, go left to the first place that has something and bring it back one place at a time.
 */
export function subtractionLesson(a: number, b: number, skillId: string): Lesson {
  const da = digits(a)
  const db = digits(b)
  const width = da.length
  const steps: LessonStep[] = [{
    say: `Write ${a} on top and ${b} under it. Line up ${placeList(width)}.`,
    marks: [
      ...da.map((d, col): Mark => ({ row: 'top', col, text: String(d) })),
      ...db.map((d, col): Mark => ({ row: 'bottom', col, text: String(d) })),
    ],
  }, ...subtractColumns(da, db, String(a - b).length)]

  steps.push({ say: `${a} minus ${b} is ${a - b}.`, marks: [] })
  return { skillId, title: `${a} − ${b}`, sign: '−', cols: width, steps }
}

/**
 * The column steps of a subtraction, right to left (top larger than bottom). answerLen: digits the answer needs, so a
 * 0 in front is left blank. places and units name each column (decimals shift them); after(col) adds steps once a
 * column is done (the answer's decimal point).
 */
export function subtractColumns(
  top: number[], db: number[], answerLen: number,
  places: string[] = PLACES, units: string[] = UNITS, after?: (col: number) => LessonStep[],
): LessonStep[] {
  const now = [...top] // the top number as it stands, after any crossing out
  const width = now.length
  const steps: LessonStep[] = []
  const changed = new Set<number>() // columns whose top digit is already crossed out

  /** Cross out the top digit in a column and write its new value small above it. */
  const rewrite = (col: number, value: number): Mark[] => {
    now[col] = value
    changed.add(col)
    return [{ row: 'top', col, text: '', strike: true }, { row: 'carry', col, text: String(value) }]
  }
  /** The column being worked on gets 10 more: the sentence and the marks. */
  const receive = (col: number): { say: string; marks: Mark[] } => {
    const x = now[col]
    const become = x === 1 ? `The 1 ${units[col]} becomes 11` : `The ${x} ${places[col]} become ${x + 10}`
    if (changed.has(col)) {
      now[col] = x + 10
      return { say: `${become}, so write 1 in front of the ${x}.`, marks: [{ row: 'carry', col, text: '1' }] }
    }
    return { say: `${become}, so cross out ${x} and write ${x + 10}.`, marks: rewrite(col, x + 10) }
  }

  for (let col = 0; col < width; col++) {
    const lead = col === 0 ? `Start with the ${places[col]}.` : `Now the ${places[col]}.`
    const y = db[col]
    let subtractLead = lead
    if (y !== undefined && now[col] < y) {
      const x = now[col]
      let from = col + 1
      while (now[from] === 0) from++
      if (from === col + 1) {
        const t = now[from]
        const marks = rewrite(from, t - 1)
        const got = receive(col)
        const take = units[from] === 'one' ? `take 1 from the ${t} ${t === 1 ? 'one' : 'ones'}` : `take 1 ${units[from]} from the ${t}`
        steps.push({
          say: `${lead} ${x} is smaller than ${y}, so ${take}. Cross out ${t} and write ${t - 1}. ${got.say}`,
          marks: [...marks, ...got.marks],
          focusCol: col,
        })
      } else {
        const zeros = list(PLACES.slice(col + 1, from).map(p => `0 ${p}`))
        steps.push({
          say: `${lead} ${x} is smaller than ${y}, so we need more ${places[col]}. There are ${zeros} to take from, so go to the ${places[from]}.`,
          marks: [],
          focusCol: col,
        })
        const t = now[from]
        steps.push({
          say: `Take 1 ${units[from]} from the ${t}. Cross out ${t} and write ${t - 1}. That 1 ${units[from]} is 10 ${places[from - 1]}.`,
          marks: rewrite(from, t - 1),
          focusCol: from,
        })
        for (let j = from - 1; j > col; j--) {
          const marks = rewrite(j, 9)
          const got = j - 1 === col ? receive(col) : { say: `That 1 ${units[j]} is 10 ${places[j - 1]}.`, marks: [] }
          steps.push({
            say: `Now take 1 ${units[j]} from the 10 ${places[j]}. That leaves 9 ${places[j]}, so cross out 0 and write 9. ${got.say}`,
            marks: [...marks, ...got.marks],
            focusCol: j,
          })
        }
      }
      subtractLead = `Now subtract the ${places[col]}.`
    }

    const diff = now[col] - (y ?? 0)
    const blank = col >= answerLen
    const work = y !== undefined ? `${now[col]} minus ${y} is ${diff}.` : blank ? 'Only 0 is left here.' : `Only ${now[col]} is here.`
    steps.push({
      say: `${subtractLead} ${work} ${blank ? 'A 0 at the front is not needed, so leave it blank.' : `Write ${diff}.`}`,
      marks: blank ? [] : [{ row: 'sum', col, text: String(diff) }],
      focusCol: col,
    })
    if (after) steps.push(...after(col))
  }
  return steps
}
