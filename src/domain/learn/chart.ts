import { formatNumber } from '../items/distractors'
import { toWords } from '../items/numberSense'
import type { ChartLesson, ChartStep, Counter } from './types'

/** Place names from the ones up, as chart headings ("ten thousands") and for one of them ("ten thousand"). */
export const PLACES = ['ones', 'tens', 'hundreds', 'thousands', 'ten thousands', 'hundred thousands', 'millions', 'ten millions', 'hundred millions']
export const PLACE_ONE = ['one', 'ten', 'hundred', 'thousand', 'ten thousand', 'hundred thousand', 'million', 'ten million', 'hundred million']

/** A group of up to three digits: its heading, the word said after it ('' for the ones group), its chart columns and digits. */
export interface Group { name: string; word: string; cols: [number, number]; digits: string; value: number }

const GROUP_NAMES = ['ones', 'thousands', 'millions']
const GROUP_WORDS = ['', 'thousand', 'million']
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1)

/** The groups of three of a whole number, left to right. Chart columns count from the left, one per digit. */
export function groupsOf(n: number): Group[] {
  const s = String(n)
  const out: Group[] = []
  for (let end = s.length, g = 0; end > 0; end -= 3, g++) {
    const start = Math.max(0, end - 3)
    out.unshift({ name: GROUP_NAMES[g], word: GROUP_WORDS[g], cols: [start, end - 1], digits: s.slice(start, end), value: Number(s.slice(start, end)) })
  }
  return out
}

/** The chart for a whole number: a column for every digit, and group headings when there is more than one group. */
export function chartFor(n: number): Pick<ChartLesson, 'columns' | 'groups'> {
  const len = String(n).length
  const gs = groupsOf(n)
  return { columns: Array.from({ length: len }, (_v, i) => PLACES[len - 1 - i]), ...(gs.length > 1 ? { groups: gs.map(g => ({ name: cap(g.name), cols: g.cols })) } : {}) }
}

/** A group's words as they are said: "forty-seven thousand", "three hundred eighty-five". */
export const groupWords = (g: Group): string => (g.word ? `${toWords(g.value)} ${g.word}` : toWords(g.value))
/** A number as it is said, with a comma between the groups: "forty-seven thousand, three hundred eighty-five". */
export const spokenNumber = (n: number): string => groupsOf(n).filter(g => g.value > 0).map(groupWords).join(', ')

export const wholeNumber = (n: number): void => {
  if (!Number.isInteger(n) || n < 1000 || n > 999_999_999) throw new RangeError(`a number from 1,000 to 999,999,999 is needed, got ${n}`)
}
const groupsStep = (gs: Group[], lead: string): string => (gs.length === 2
  ? `${lead} The right group is the ones group. The left group is the thousands group.`
  : `${lead} From the left, the groups are millions, thousands and ones.`)

/** Reading a number aloud: digits in the chart, split into groups of three, each group read like a small number and then named. */
export function readNumberLesson(n: number): ChartLesson {
  wholeNumber(n)
  const s = String(n)
  const gs = groupsOf(n)
  const shown = formatNumber(n)
  const steps: ChartStep[] = [
    { say: `Read ${shown} aloud. Start with a place value chart. Every digit gets a column of its own.` },
    { say: `Write the digits in the chart. The last digit, ${s[s.length - 1]}, goes in the ones. The first digit, ${s[0]}, lands in the ${PLACES[s.length - 1]}.`, digits: [...s].map((text, col) => ({ col, text })) },
    { say: groupsStep(gs, `The comma${gs.length > 2 ? 's split' : ' splits'} the number into groups of three, counted from the right.`), groups: true },
  ]
  gs.forEach((g, i) => {
    const zeros = [...g.digits].filter(c => c === '0').length
    const hold = zeros === 0 ? '' : zeros === 1 ? ' The 0 is not read. It only holds its place.' : ' The 0s are not read. They only hold their places.'
    const w = toWords(g.value)
    if (g.value === 0) {
      steps.push({ say: g.word ? `The ${g.name} group is all 0s. Say nothing for it, not even its name.` : 'The ones group is all 0s, so there is nothing more to say.', box: g.cols })
      return
    }
    const say = i === 0 ? `Start on the left. Read the ${g.name} group like a small number: ${w}. Then say the group’s name: ${g.word}.`
      : g.word ? `Next, the ${g.name} group: ${w}. Then say its name: ${g.word}.`
        : `Read the ones group the same way: ${w}. The ones group has no name to say.`
    steps.push({ say: say + hold, box: g.cols, words: [{ cols: g.cols, text: groupWords(g) }] })
  })
  steps.push({ say: `Put them together. ${shown} is ${spokenNumber(n)}.` })
  return { board: 'chart', skillId: 'read-numbers', title: `Read ${shown} aloud`, ...chartFor(n), steps }
}

/** n counters of one kind. */
export const rep = (kind: Counter, n: number): Counter[] => Array.from({ length: n }, () => kind)
/** "1 dot", "3 dots". */
export const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`
