import { formatNumber } from '../items/distractors'
import { toWords } from '../items/numberSense'
import { chartFor, PLACES, PLACE_ONE } from './chart'
import type { ChartLesson, ChartStep } from './types'

/** The value of one digit (place counts from the ones, 0 up): find its column, then write it with a 0 for every column to its right. */
export function placeValueLesson(n: number, place: number): ChartLesson {
  const s = String(n)
  const col = s.length - 1 - place
  const d = s[col]
  if (!Number.isInteger(n) || n < 10 || n > 999_999_999 || d === undefined || d === '0' || s.split(d).length !== 2) throw new RangeError(`${n} needs a digit at place ${place} that is not 0 and is written only once`)
  const shown = formatNumber(n)
  const value = formatNumber(Number(d) * 10 ** place)
  const named = `${d} ${d === '1' ? PLACE_ONE[place] : PLACES[place]}`
  const box: [number, number] = [col, col]
  const steps: ChartStep[] = [
    { say: `Find the value of the ${d} in ${shown}. A digit’s value depends on the column it sits in.` },
    { say: `Write ${shown} in a place value chart, one digit in each column.`, digits: [...s].map((text, c) => ({ col: c, text })), groups: true },
    { say: `Find the ${d}. It sits in the ${PLACES[place]} column.`, box },
    { say: `So the ${d} means ${named}.`, box, note: named },
    {
      say: place === 0 ? `There are no columns to its right, so nothing more is written. The value is ${d}.`
        : `Count the columns to its right: ${place}. Write the ${d} with ${toWords(place)} ${place > 1 ? '0s' : '0'} after it: ${value}.`,
      box, note: `${named} = ${value}`,
    },
    { say: `The value of the ${d} in ${shown} is ${value}.` },
  ]
  return { board: 'chart', skillId: 'place-value', title: `The value of the ${d} in ${shown}`, ...chartFor(n), steps }
}
