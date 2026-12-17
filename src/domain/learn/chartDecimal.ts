import { toWords } from '../items/numberSense'
import type { ChartLesson, ChartStep } from './types'

const COLUMNS = ['ones', 'tenths', 'hundredths', 'thousandths']

const check = (whole: number, part: number, places: number): void => {
  if (![whole, part, places].every(Number.isInteger) || whole < 0 || whole > 9 || places < 1 || places > 3 || part < 1 || part % 10 === 0 || String(part).length > places) throw new RangeError(`cannot write ${whole} and ${part} at ${places} places`)
}
/** "thirty-five hundredths", "two and five tenths", "one thousandth". */
export const decimalWords = (whole: number, part: number, places: number): string =>
  `${whole ? `${toWords(whole)} and ` : ''}${toWords(part)} ${COLUMNS[places].slice(0, -1)}${part === 1 ? '' : 's'}`

/**
 * A decimal from its words (whole ones, then part counted in tenths, hundredths or thousandths): the last word names
 * the column the last digit sits in; the other digits go to its left, and empty places get a 0.
 */
export function decMeaningLesson(whole: number, part: number, places: number): ChartLesson {
  check(whole, part, places)
  const ps = String(part)
  const words = decimalWords(whole, part, places)
  const text = `${whole}.${ps.padStart(places, '0')}`
  const lastWord = COLUMNS[places].slice(0, part === 1 ? -1 : undefined)
  const empty = Array.from({ length: places - ps.length }, (_v, i) => i + 1)
  const steps: ChartStep[] = [
    { say: `Write ${words} as a decimal. The last word, ${lastWord}, names a column in the place value chart.` },
    { say: 'After the point the columns are tenths, hundredths and thousandths. The point sits between the ones and the tenths.' },
    {
      say: `The number ends in the ${COLUMNS[places]} column, so ${ps.length === 1 ? `the ${ps}` : `the last digit of ${ps}, the ${ps[ps.length - 1]},`} goes there.`,
      digits: [{ col: places, text: ps[ps.length - 1] }], box: [places, places],
    },
  ]
  if (ps.length > 1) steps.push({ say: `Write the other digit${ps.length > 2 ? 's' : ''} of ${ps} to its left, one in each column.`, digits: [...ps.slice(0, -1)].map((t, i) => ({ col: places - ps.length + 1 + i, text: t })) })
  if (empty.length) {
    steps.push({
      say: empty.length === 1 ? `The ${COLUMNS[empty[0]]} column is still empty. Write a 0 there to hold the place.` : `The ${empty.map(c => COLUMNS[c]).join(' and ')} columns are still empty. Write a 0 in each to hold the place.`,
      digits: empty.map(col => ({ col, text: '0', zero: true as const })),
    })
  }
  steps.push(whole === 0
    ? { say: 'There are no whole ones, so write 0 in the ones column, in front of the point.', digits: [{ col: 0, text: '0', zero: true }] }
    : { say: `The word “and” stands for the point. Before it you hear ${toWords(whole)}, so write ${whole} in the ones column.`, digits: [{ col: 0, text: String(whole) }] })
  steps.push({ say: `Read the chart from left to right: ${text}.`, note: text })
  steps.push({ say: `As a decimal, ${words} is ${text}.` })
  return { board: 'chart', skillId: 'dec-meaning', title: `Write ${words} as a decimal`, columns: COLUMNS, point: 1, steps }
}

/** Hundredths as a picture: a square cut into 100, shaded a column at a time; full columns are tenths, the rest hundredths. */
export function decGridLesson(hundredths: number): ChartLesson {
  check(0, hundredths, 2)
  const [t, u] = [Math.floor(hundredths / 10), hundredths % 10]
  const words = decimalWords(0, hundredths, 2)
  const text = `0.${String(hundredths).padStart(2, '0')}`
  const steps: ChartStep[] = [
    { say: `Write ${words} as a decimal, this time with a picture. The square is one whole, cut into 100 small squares. Each small square is one hundredth.`, grid: 0 },
    { say: `Shade ${hundredths} small square${hundredths === 1 ? '' : 's'}, one column at a time. That is ${words}.`, grid: hundredths },
    { say: `A full column is 10 small squares, which is one tenth of the whole. ${t === 0 ? 'No column is full, so there are 0 tenths.' : `${t} ${t === 1 ? 'column is' : 'columns are'} full, so there ${t === 1 ? 'is 1 tenth' : `are ${t} tenths`}.`}`, note: `${t} tenth${t === 1 ? '' : 's'}` },
    { say: `${u} more ${u === 1 ? 'square is' : 'squares are'} shaded. ${u === 1 ? 'That is 1 hundredth' : `Those are ${u} hundredths`}.`, note: `${t} tenth${t === 1 ? '' : 's'} and ${u} hundredth${u === 1 ? '' : 's'}` },
    { say: `No whole square is full, so write 0 and the point. Then ${t} for the tenths and ${u} for the hundredths: ${text}.`, note: text },
    { say: `As a decimal, ${words} is ${text}.` },
  ]
  return { board: 'chart', skillId: 'dec-meaning', title: `Write ${words} as a decimal`, steps }
}
