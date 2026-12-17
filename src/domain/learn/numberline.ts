import type { LineHop, NumberLineLesson } from './types'

/**
 * A number as the board and the steps write it: a real minus sign, commas in thousands, and dp decimal places when
 * given (otherwise as short as it can be). Rounded first, so 0.1 + 0.2 is "0.3".
 */
export function num(v: number, dp?: number): string {
  const r = Math.round(Math.abs(v) * 1e6) / 1e6
  const [whole, frac] = (dp === undefined ? String(r) : r.toFixed(dp)).split('.')
  const text = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (frac === undefined ? '' : `.${frac}`)
  return (v < 0 && Number(text.replace(/,/g, '')) !== 0 ? '−' : '') + text
}

/** Hops of one mark each from one number to another, numbered 1, 2, 3… */
export function unitHops(from: number, to: number, size = 1): LineHop[] {
  const dir = to > from ? size : -size
  return Array.from({ length: Math.round(Math.abs(to - from) / size) }, (_v, i) => ({ from: from + dir * i, to: from + dir * (i + 1), label: String(i + 1) }))
}

/**
 * Reading a point on a number line: look at the labels, find the two the point is between, work out what one small
 * mark is worth, then hop from the label before it. step is the gap between labels, cut into parts equal parts.
 */
export function readPointLesson(min: number, max: number, step: number, parts: number, at: number): NumberLineLesson {
  const tick = step / parts
  const below = min + Math.floor((at - min) / step) * step
  const k = (at - below) / tick
  if (!Number.isInteger(tick) || !Number.isInteger(k) || k === 0 || at <= min || at >= max) throw new Error('the point must be on a small mark between two labels')
  const labels = Array.from({ length: Math.min(4, Math.floor((max - min) / step) + 1) }, (_v, i) => num(min + i * step))
  const marks = parts - 1
  return {
    board: 'numberline', skillId: 'number-line', title: 'What number is at the point?', min, max, tick, labelEvery: parts,
    steps: [
      { say: `This number line goes from ${num(min)} to ${num(max)}. A point is marked on it. Find the number at the point.`, points: [{ at }] },
      { say: `Look at the labels. They go ${labels.join(', ')}. Each labelled mark is ${num(step)} more than the last.` },
      { say: `The point is between ${num(below)} and ${num(below + step)}. So the number is more than ${num(below)} and less than ${num(below + step)}.` },
      {
        say: `${marks === 1 ? 'There is 1 small mark' : `There are ${marks} small marks`} between ${num(below)} and ${num(below + step)}. ${marks === 1 ? 'It cuts' : 'They cut'} the gap of ${num(step)} into ${parts} equal parts, so each part is ${num(tick)}.`,
      },
      {
        say: k === 1
          ? `Start at ${num(below)} and hop 1 small mark to the point. ${num(below)} plus ${num(tick)} is ${num(at)}.`
          : `Start at ${num(below)} and hop ${k} small marks to the point. ${k} hops of ${num(tick)} is ${num(k * tick)}, and ${num(below)} plus ${num(k * tick)} is ${num(at)}.`,
        hops: k === 1 ? [{ from: below, to: at, label: `+${num(tick)}` }] : unitHops(below, at, tick),
        points: [{ at, label: num(at), answer: true }],
      },
      { say: `The point is at ${num(at)}.` },
    ],
  }
}
