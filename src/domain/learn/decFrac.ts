import { gcd } from './fracSimplify'
import { frac, row } from './lines'
import type { LinesLesson, LinesStep } from './types'

const NAMES = ['', 'tenths', 'hundredths', 'thousandths']
const SKILL = 'dec-frac-convert'
/** "3 tenths", "1 tenth". */
const named = (count: number, places: number): string => (count === 1 ? NAMES[places].slice(0, -1) : NAMES[places])

/** units over 10^places as a decimal: (75, 2) -> "0.75", (5, 2) -> "0.05". */
const decimal = (units: number, places: number): string => `0.${String(units).padStart(places, '0')}`

/** A fraction under 1 to work on (no bars are drawn, so any bottom number). */
const checkProper = (n: number, d: number): void => {
  if (!Number.isInteger(n) || !Number.isInteger(d) || n < 1 || n >= d) throw new Error('the fraction must be under 1 and above 0')
}

/**
 * A decimal under 1 (up to 3 places) as a fraction: the last digit's place names the bottom number (10, 100 or
 * 1000), the digits are the top, then the fraction is simplified in one step by the biggest number that goes into both.
 */
export function decToFracLesson(text: string): LinesLesson {
  const m = /^0\.(\d{1,3})$/.exec(text)
  if (!m || Number(m[1]) === 0) throw new Error('a decimal under 1 with 1 to 3 places, not 0')
  const places = m[1].length
  const [top, bottom] = [Number(m[1]), 10 ** places]
  const g = gcd(top, bottom)
  const answer = g > 1 ? `${top / g}/${bottom / g}` : `${top}/${bottom}`
  const steps: LinesStep[] = [
    { say: `Write ${text} as a fraction. Look at the last digit: ${m[1][places - 1]} is in the ${NAMES[places]} place.`, line: [{ text }] },
    { say: `So ${text} is ${top} ${named(top, places)}. Write ${top} on top and ${bottom} on the bottom.`, line: [frac(top, bottom, { fresh: true })] },
  ]
  if (g > 1) steps.push({ say: `${g} goes into both ${top} and ${bottom}. Divide both by ${g} to get the simplest form.`, line: [frac(top / g, bottom / g, { fresh: true })] })
  steps.push({ say: `${text} = ${answer}.` })
  return { board: 'lines', skillId: SKILL, title: `${text} as a fraction`, steps }
}

/**
 * A fraction as a decimal by making the bottom number 10, 100 or 1000 (the smallest that the bottom number goes
 * into), then reading the top as tenths, hundredths or thousandths.
 */
export function fracToDecByTenLesson(n: number, d: number): LinesLesson {
  checkProper(n, d)
  const places = [1, 2, 3].find(p => 10 ** p % d === 0)
  if (places === undefined) throw new Error('the bottom number must go into 10, 100 or 1000')
  const P = 10 ** places
  const [k, t] = [P / d, (n * P) / d]
  const dec = decimal(t, places)
  const title = `${n}/${d} as a decimal`
  const steps: LinesStep[] = [{
    say: d === P
      ? `Write ${n}/${d} as a decimal. The bottom number is already ${P}.`
      : `Write ${n}/${d} as a decimal. Decimals count tenths, hundredths and thousandths, so make the bottom number ${P}.`,
    line: [frac(n, d)],
  }]
  if (k > 1) {
    steps.push({
      say: `${P} is ${d} × ${k}, so multiply the top and bottom by ${k}. ${n} × ${k} = ${t} and ${d} × ${k} = ${P}.`,
      line: row(frac(n, d), '=', frac(`${n} × ${k}`, `${d} × ${k}`), '=', frac(t, P, { fresh: true })), note: true,
    })
  }
  steps.push({ say: `${t}/${P} is ${t} ${named(t, places)}. Written as a decimal, that is ${dec}.`, line: [{ text: dec, fresh: true }] })
  steps.push({ say: `${n}/${d} = ${dec}.` })
  return { board: 'lines', skillId: SKILL, title, steps }
}

/**
 * A fraction as a decimal by dividing the top by the bottom: a 0 is put after what is left each time, one digit after
 * the point for each division, until nothing is left. The fraction must end within 3 places.
 */
export function fracToDecDivideLesson(n: number, d: number): LinesLesson {
  checkProper(n, d)
  if ((n * 1000) % d !== 0) throw new Error('the decimal must end within 3 places')
  const title = `${n}/${d} as a decimal`
  const steps: LinesStep[] = [{ say: `Write ${n}/${d} as a decimal. A fraction is its top divided by its bottom, so work out ${n} ÷ ${d}.`, line: [frac(n, d)] }]
  const digits: number[] = []
  let left = n
  while (left > 0) {
    const v = left * 10
    const [q, r] = [Math.floor(v / d), v % d]
    const start = digits.length === 0
      ? `${d} does not go into ${n}, so the answer starts with 0 and a point. Put a 0 after the ${n} to make ${v}.`
      : `Bring down a 0 next to the ${left} left over to make ${v}.`
    steps.push({
      say: `${start} ${v} ÷ ${d} = ${q} with ${r === 0 ? 'nothing left over, so stop' : `${r} left over`}.`,
      line: r === 0 ? row(String(v), '÷', String(d), '=', { text: String(q), fresh: true }) : row(String(v), '÷', String(d), '=', { text: String(q), fresh: true }, 'with', String(r), 'left over'),
      note: true,
    })
    digits.push(q)
    left = r
  }
  const dec = `0.${digits.join('')}`
  steps.push({ say: `The digits after the point are ${digits.join(', ')}. So ${n}/${d} = ${dec}.`, line: [{ text: dec, fresh: true }] })
  steps.push({ say: `${n}/${d} = ${dec}.` })
  return { board: 'lines', skillId: SKILL, title, steps }
}
