import type { DataVisual } from '../../types'

/** Most gridline steps on a bar or line value axis, so every tick label has room. */
export const MAX_AXIS_STEPS = 12
/** Widest dot plot: whole numbers min..max, each labelled. */
export const MAX_DOT_PLOT_SPAN = 20
/** Largest denominator a fraction pie may print (12.5% -> 1/8, 5% -> 1/20; never 33/100). */
export const MAX_PIE_DENOMINATOR = 20
/** Longest pie slice label: it fits beside the pie on one line, with its value on the next line when needed. */
export const MAX_SLICE_LABEL = 16

const EPS = 1e-9
const whole = (x: number): boolean => Math.abs(x - Math.round(x)) < EPS

/** The picture's name in an error message. */
function name(v: DataVisual): string {
  switch (v.kind) {
    case 'dataTable': return `dataTable "${v.title ?? v.columns.join(', ')}"`
    case 'dotPlot': return `dotPlot "${v.label}"`
    default: return `${v.kind} "${v.title}"`
  }
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

/**
 * A percent as the simplified fraction a fraction pie prints: 25 -> [1, 4], 12.5 -> [1, 8]. The one source for both the
 * renderer's labels and assertDrawable's denominator check (it matches tests/helpers/pictureCues.ts percentFraction).
 */
export function percentToFraction(percent: number): [number, number] {
  let num = percent, den = 100
  while (!Number.isInteger(num)) { num = Number((num * 10).toFixed(9)); den *= 10 }
  const g = gcd(num, den)
  return [num / g, den / g]
}

/**
 * Ruling D1: throws (naming the picture) unless the data picture can be drawn and read exactly — bars on half steps of
 * the scale (multiples of step/2 within 0..max), line points on min + k·step/2 within min..max, whole dot plot values
 * within min..max (at most 20), pie percents > 0 summing to 100 over 2–6 slices, tables of at most 6 body rows × 5
 * columns with every row as wide as the header, and categories matched by values (bars and every line series). Also
 * (candidate ruling, Task D1): a value axis is a whole number of steps, at most 12, from its start to max; a dot plot
 * spans at most 20; a fraction pie's fractions have denominators of at most 20; a pie slice label has at most 16
 * characters. Pure, for templates' property tests.
 */
export function assertDrawable(v: DataVisual): void {
  const fail = (why: string): never => { throw new Error(`${name(v)}: ${why}`) }
  const axis = (from: number, max: number, step: number): void => {
    if (!(step > 0)) fail(`step ${step} is not positive`)
    if (!(max > from)) fail(`max ${max} is not above ${from}`)
    const steps = (max - from) / step
    if (!whole(steps)) fail(`max ${max} is not a whole number of steps of ${step} from ${from}`)
    if (Math.round(steps) > MAX_AXIS_STEPS) fail(`${Math.round(steps)} steps on the axis (at most ${MAX_AXIS_STEPS})`)
  }
  switch (v.kind) {
    case 'dataTable':
      if (v.columns.length < 1 || v.columns.length > 5) fail(`${v.columns.length} columns (1–5)`)
      if (v.rows.length < 1 || v.rows.length > 6) fail(`${v.rows.length} rows (1–6)`)
      v.rows.forEach((r, i) => { if (r.length !== v.columns.length) fail(`row ${i + 1} has ${r.length} cells for ${v.columns.length} columns`) })
      return
    case 'barGraph':
      if (v.categories.length < 1 || v.categories.length > 7) fail(`${v.categories.length} categories (1–7)`)
      if (v.values.length !== v.categories.length) fail(`${v.values.length} values for ${v.categories.length} categories`)
      axis(0, v.max, v.step)
      for (const x of v.values) {
        if (x < 0 || x > v.max) fail(`bar ${x} is outside 0 to ${v.max}`)
        if (!whole(x / (v.step / 2))) fail(`bar ${x} is not on a half step of ${v.step}`)
      }
      return
    case 'lineGraph':
      if (v.categories.length < 2 || v.categories.length > 12) fail(`${v.categories.length} points (2–12)`)
      if (v.series.length < 1 || v.series.length > 2) fail(`${v.series.length} series (1–2)`)
      axis(v.min, v.max, v.step)
      for (const s of v.series) {
        if (s.values.length !== v.categories.length) fail(`series "${s.label}" has ${s.values.length} values for ${v.categories.length} categories`)
        for (const x of s.values) {
          if (x < v.min || x > v.max) fail(`point ${x} in "${s.label}" is outside ${v.min} to ${v.max}`)
          if (!whole((x - v.min) / (v.step / 2))) fail(`point ${x} in "${s.label}" is not on a half step of ${v.step} from ${v.min}`)
        }
      }
      return
    case 'pieChart': {
      if (v.slices.length < 2 || v.slices.length > 6) fail(`${v.slices.length} slices (2–6)`)
      for (const s of v.slices) {
        if (!(s.percent > 0)) fail(`slice "${s.label}" is ${s.percent}%`)
        if (s.label.length > MAX_SLICE_LABEL) fail(`slice label "${s.label}" is longer than ${MAX_SLICE_LABEL} characters`)
        if (v.show === 'fraction' && percentToFraction(s.percent)[1] > MAX_PIE_DENOMINATOR) fail(`slice "${s.label}" (${s.percent}%) is no simple fraction`)
      }
      const sum = v.slices.reduce((a, s) => a + s.percent, 0)
      if (Math.abs(sum - 100) > EPS) fail(`percents sum to ${sum}, not 100`)
      return
    }
    case 'dotPlot':
      if (!Number.isInteger(v.min) || !Number.isInteger(v.max) || v.max <= v.min) fail(`min ${v.min} and max ${v.max} are not whole with min below max`)
      if (v.max - v.min > MAX_DOT_PLOT_SPAN) fail(`spans ${v.max - v.min} (at most ${MAX_DOT_PLOT_SPAN})`)
      if (v.values.length < 1 || v.values.length > 20) fail(`${v.values.length} values (1–20)`)
      for (const x of v.values) if (!Number.isInteger(x) || x < v.min || x > v.max) fail(`value ${x} is not a whole number from ${v.min} to ${v.max}`)
      return
  }
}
