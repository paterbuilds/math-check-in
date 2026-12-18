import { gcd } from '../math'
import { frac, row } from './lines'
import type { FigureLesson, FigureStep } from './types'

const count = (n: number): string => Array.from({ length: n }, (_, i) => i + 1).join(', ')
const many = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`

/**
 * Reading a ruler (`read-ruler`): the object lies from 0 to tick `mark`. Inches: the last whole inch, what one small
 * space is worth, the spaces past the whole inch, simplified, then the two together. Centimeters: 10 millimeters for
 * each whole centimeter, then 1 for each small space; a reading on a whole centimeter is given in centimeters.
 */
export function rulerLesson(thing: string, units: number, tpu: 4 | 8 | 10, mark: number, unit: 'in' | 'cm' = 'in'): FigureLesson {
  const w = Math.floor(mark / tpu), r = mark % tpu
  const inCm = unit === 'cm' && r === 0
  const unitWords = unit === 'in' ? 'inches' : inCm ? 'centimeters' : 'millimeters'
  const steps: FigureStep[] = [{
    say: `A ${thing} lies along the ruler from 0 to the arrow. How long is the ${thing}, in ${unitWords}?`,
    figure: { kind: 'ruler', unit, units, ticksPerUnit: tpu, mark },
  }]
  const whole = unit === 'in' ? 'inch' : 'centimeter'
  if (r === 0) {
    const exactly = many(w, whole, unit === 'in' ? 'inches' : 'centimeters')
    steps.push({ say: `Find the last whole ${whole}. The arrow is right on the ${w}.`, line: [{ text: exactly, fresh: true }], note: true })
    steps.push({ say: `The ${thing} is ${exactly} long.` })
  } else if (unit === 'cm') {
    steps.push({ say: `Find the last whole centimeter: ${w}. Each centimeter is 10 millimeters, so that is ${w} × 10 = ${w * 10} millimeters.`, line: row(String(w), '×', '10', '=', String(w * 10)), note: true })
    steps.push({ say: `Each small space is 1 millimeter. Count the spaces from the ${w} to the arrow: ${count(r)}.`, line: row(String(w * 10), '+', String(r), '=', { text: String(mark), fresh: true }), note: true })
    steps.push({ say: `The ${thing} is ${mark} millimeters long.` })
  } else {
    const g = gcd(r, tpu), [n, d] = [r / g, tpu / g]
    steps.push(w === 0
      ? { say: `Find the last whole inch. The arrow is before the 1, so the ${thing} is less than 1 inch.`, line: row('Whole inches:', '0'), note: true }
      : { say: `Find the last whole inch. The arrow is past the ${w} but not yet at the ${w + 1}. So the ${thing} is ${many(w, 'inch', 'inches')} and part of an inch.`, line: row('Whole inches:', String(w)), note: true })
    steps.push({ say: `Each inch is cut into ${tpu} equal spaces. So one small space is 1/${tpu} inch.`, line: row('One space', '=', frac(1, tpu), 'inch'), note: true })
    const counted: FigureStep = { say: `Count the spaces from the ${w} to the arrow: ${count(r)}. That is ${r}/${tpu} inch.`, line: row(`${r} ${r === 1 ? 'space' : 'spaces'}`, '=', frac(r, tpu), 'inch'), note: true }
    steps.push(counted)
    if (g > 1) steps.push({ say: `Simplify: ${r} and ${tpu} can both be divided by ${g}. ${r}/${tpu} = ${n}/${d}.`, line: row(frac(r, tpu), '=', frac(n, d)), note: true })
    const length = `${w > 0 ? `${w} ` : ''}${n}/${d}`
    const name = w > 0 ? 'inches' : 'inch'
    if (w > 0) steps.push({ say: `Put the whole inches and the part together: ${w} and ${n}/${d} is ${length} inches.`, line: row(frac(n, d, { text: String(w), fresh: true }), 'inches'), note: true })
    else {
      const last = steps[steps.length - 1]
      steps[steps.length - 1] = { ...last, line: last.line!.map((p, i, a) => (p.num !== undefined && a.slice(i + 1).every(q => q.num === undefined) ? { ...p, fresh: true } : p)) }
    }
    steps.push({ say: `The ${thing} is ${length} ${name} long.` })
  }
  return { board: 'figure', skillId: 'read-ruler', title: steps[0].say.slice(steps[0].say.indexOf('How long')), steps }
}
