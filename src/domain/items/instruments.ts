import type { Rng } from '../rng'
import type { Frac, Item, VisualSpec } from '../types'
import { parseFraction } from '../answers'
import { fracText, fracValueEq, simplify, toMixed } from '../fractions'
import { speakMath } from '../speakMath'
import { buildChoices, choiceIdFor, lineChoices } from './distractors'
import type { Wrong } from './distractors'
import { choiceWithValue, fracChoiceMade } from './fractionCommon'
import type { FracWrong } from './fractionCommon'
import type { ChoiceCount, ItemTemplate } from './generator'
import { toWords } from './numberSense'
import type { Made } from './wholeOpsCommon'

/**
 * Reading rulers, scales and gauges (non-word formats). Inch rulers, gas gauges and measuring cups read in fractions
 * (2 5/8 inches, 3/4 tank, 2 1/4 cups); centimeter rulers, thermometers and gram scales read in whole units. Each
 * solve() re-reads the reading from the picture or the prompt.
 */

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
/** n/d as a simplified mixed number. */
const ratio = (n: number, d: number): Frac => simplify(toMixed({ whole: 0, num: n, den: d }))
const F = (num: number, den: number): Frac => ({ whole: 0, num, den })
const W = (whole: number): Frac => ({ whole, num: 0, den: 1 })

/** A typed answer for a reading: a whole number on the digit pad, otherwise a fraction (unsimplified accepted with the note). */
function typedReading(base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'visual'>>, v: Frac): Made {
  return { ...base, speak: speakMath(base.prompt), answer: v.num === 0 ? { kind: 'number', value: v.whole } : { kind: 'fraction', value: v } }
}

/** Typed reading 60% of the time, otherwise multiple choice. */
function fracReading(rng: Rng, base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'visual'>>, v: Frac, wrongs: FracWrong[], n: ChoiceCount): Made {
  return rng.next() < 0.6 ? typedReading(base, v) : fracChoiceMade(base, rng, v, wrongs, n)
}

function wholeReading(rng: Rng, base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'visual'>>, v: number, wrongs: Wrong[], n: ChoiceCount): Made {
  if (rng.next() < 0.6) return typedReading(base, W(v))
  return { ...base, speak: speakMath(base.prompt), answer: { kind: 'choice', choiceId: choiceIdFor(v) }, choices: buildChoices(rng, v, wrongs, n) }
}

const fracSolve = (item: Item, v: Frac): string => (item.answer.kind === 'choice' ? choiceWithValue(item, v) : fracText(v))
const wholeSolve = (item: Item, v: number): string => (item.answer.kind === 'choice' ? choiceIdFor(v) : String(v))

// ---------- read-ruler ----------

const RULER = 'read-ruler'

const rulerVisual: ItemTemplate = {
  id: `${RULER}.visual`, skillId: RULER, format: 'visual',
  make(rng, { choices }) {
    const thing = rng.pick(['bolt', 'nail', 'screw', 'piece of wire'])
    if (rng.next() < 0.65) {
      const tpu = rng.pick([4, 8, 8] as const)
      const units = rng.int(6, 12)
      let mark: number
      do mark = rng.int(1, units * tpu - 1)
      while (mark % tpu === 0 && rng.next() < 0.85)
      const visual: VisualSpec = { kind: 'ruler', unit: 'in', units, ticksPerUnit: tpu, mark }
      const prompt = `A ${thing} lies along the ruler from 0 to the arrow. How long is the ${thing}, in inches?`
      const v = ratio(mark, tpu)
      // Counted from 1 instead of 0; only the part past the last whole inch; the marks read as tenths or as sixteenths.
      const wrongs: FracWrong[] = [
        { value: ratio(mark + tpu, tpu), error: 'concept' },
        { value: ratio(mark, 10), error: 'concept' },
        { value: ratio(mark, 2 * tpu), error: 'concept' },
      ]
      if (v.whole > 0 && v.num > 0) wrongs.push({ value: ratio(mark % tpu, tpu), error: 'concept' })
      return fracReading(rng, { skillId: RULER, format: 'visual', prompt, visual }, v, wrongs, choices)
    }
    const units = rng.int(10, 15)
    const mark = rng.int(1, units * 10 - 1)
    const visual: VisualSpec = { kind: 'ruler', unit: 'cm', units, ticksPerUnit: 10, mark }
    const inCm = mark % 10 === 0
    const prompt = `A ${thing} lies along the ruler from 0 to the arrow. How long is the ${thing}, in ${inCm ? 'centimeters' : 'millimeters'}?`
    return typedReading({ skillId: RULER, format: 'visual', prompt, visual }, W(inCm ? mark / 10 : mark))
  },
  solve: item => {
    const v = item.visual
    if (v?.kind !== 'ruler') throw new Error('no ruler')
    if (v.unit === 'cm') return String(/millimeters/.test(item.prompt) ? v.mark : v.mark / v.ticksPerUnit)
    return fracSolve(item, ratio(v.mark, v.ticksPerUnit))
  },
}

const RULER_SPOT_RE = /each inch in (\d+) equal parts\. A nail ends (\d+) parts past the (\d+)-inch mark/

const rulerSpot: ItemTemplate = {
  id: `${RULER}.spotMistake`, skillId: RULER, format: 'spotMistake',
  make(rng) {
    const tpu = rng.pick([4, 8, 8])
    const k = rng.int(2, tpu - 1)
    const w = rng.int(1, 11)
    const g = gcd(k, tpu)
    const part = F(k / g, tpu / g)
    const steps: ('one' | 'parts' | 'simplify' | 'length')[] = g > 1 ? ['one', 'parts', 'simplify', 'length'] : ['one', 'parts', 'length']
    const bad = rng.int(1, steps.length)
    const lines = steps.map((s, i) => {
      const wrong = i + 1 === bad
      const n = i + 1
      switch (s) {
        // Wrong: one part read as a tenth (or an eighth on a ruler in fourths).
        case 'one': return `${n}. One part is 1/${wrong ? (tpu === 8 ? 10 : 8) : tpu} inch.`
        // Wrong: the parts counted as sixteenths (or eighths).
        case 'parts': return `${n}. ${k} parts make ${k}/${wrong ? 2 * tpu : tpu} inch.`
        // Wrong: only the top divided.
        case 'simplify': return `${n}. ${k}/${tpu} inch = ${wrong ? `${k / g}/${tpu}` : fracText(part)} inch.`
        // Wrong: one whole inch too many.
        case 'length': return `${n}. Length: ${w} + ${fracText(part)} = ${wrong ? w + 1 : w} ${fracText(part)} inches.`
      }
    })
    const prompt = `A ruler marks each inch in ${tpu} equal parts. A nail ends ${k} parts past the ${w}-inch mark. Which line has a mistake?`
    const spoken = lines.map(l => { const m = /^(\d+)\. (.*)$/.exec(l)!; return `Line ${toWords(Number(m[1]))}. ${speakMath(m[2]).replace(/\.$/, '')}.` })
    return {
      skillId: RULER, format: 'spotMistake', prompt, speak: `${speakMath(prompt)} ${spoken.join(' ')}`,
      answer: { kind: 'choice', choiceId: `line${bad}` }, choices: lineChoices(lines.length, bad), visual: { kind: 'worked', lines },
    }
  },
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    const [tpu, k, w] = RULER_SPOT_RE.exec(item.prompt)!.slice(1).map(Number)
    const truth: Frac = { whole: 0, num: k, den: tpu }
    const eq = (s: string, v: Frac): boolean => { const f = parseFraction(s); return f !== null && fracValueEq(f, v) }
    for (const line of item.visual.lines) {
      const n = /^(\d+)\./.exec(line)![1]
      let m: RegExpExecArray | null
      let ok: boolean
      if ((m = /One part is (\S+) inch\.$/.exec(line))) ok = eq(m[1], F(1, tpu))
      else if ((m = /(\d+) parts make (\S+) inch\.$/.exec(line))) ok = Number(m[1]) === k && eq(m[2], truth)
      else if ((m = /^\d+\. (\S+) inch = (\S+) inch\.$/.exec(line))) ok = eq(m[1], truth) && eq(m[2], truth)
      else if ((m = /Length: (\d+) \+ (\S+) = (.+) inches\.$/.exec(line))) ok = Number(m[1]) === w && eq(m[2], truth) && eq(m[3], { whole: w, num: k, den: tpu })
      else throw new Error(`cannot read "${line}"`)
      if (!ok) return `line${n}`
    }
    throw new Error('no mistake found')
  },
}

// ---------- read-scale-gauge ----------

const GAUGE = 'read-scale-gauge'

/** A whole-number dial: a step between marks, a label every few marks, and a reading on a mark. */
function wholeDial(rng: Rng, kind: 'thermometer' | 'scale'): { step: number; labelEvery: number; min: number; max: number; value: number } {
  const [step, labelEvery] = kind === 'thermometer' ? rng.pick([[1, 10], [2, 10], [5, 20]]) : rng.pick([[10, 100], [20, 100], [25, 100], [50, 200]])
  const min = kind === 'thermometer' ? labelEvery * rng.int(0, 2) : 0
  const max = min + labelEvery * rng.int(5, 7)
  let j: number
  do j = rng.int(1, (max - min) / step - 1)
  while ((j * step) % labelEvery === 0 && rng.next() < 0.85)
  return { step, labelEvery, min, max, value: min + j * step }
}

/** Wrong whole readings: each mark counted as 1 from the label below; one mark more or less. */
function dialWrongs(d: { step: number; labelEvery: number; min: number; value: number }): Wrong[] {
  const below = d.min + Math.floor((d.value - d.min) / d.labelEvery) * d.labelEvery
  return [
    { value: below + (d.value - below) / d.step, error: 'concept' },
    { value: d.value + d.step, error: 'unknown' },
    { value: d.value - d.step, error: 'unknown' },
  ]
}

const gaugeVisual: ItemTemplate = {
  id: `${GAUGE}.visual`, skillId: GAUGE, format: 'visual',
  make(rng, { choices }) {
    const kind = rng.pick(['thermometer', 'scale', 'gas', 'cup'] as const)
    const base = { skillId: GAUGE, format: 'visual' as const }
    if (kind === 'thermometer' || kind === 'scale') {
      const d = wholeDial(rng, kind)
      const visual: VisualSpec = kind === 'thermometer'
        ? { kind: 'gauge', label: 'Thermometer', ...d, unit: '°F' }
        : { kind: 'gauge', label: 'Kitchen scale', ...d, unit: 'g' }
      const prompt = kind === 'thermometer' ? 'What temperature does the thermometer show, in degrees?' : 'How many grams does the kitchen scale show?'
      return wholeReading(rng, { ...base, prompt, visual }, d.value, dialWrongs(d), choices)
    }
    if (kind === 'gas') {
      // Values are k/4 or k/8 of a tank, which floats hold exactly.
      const parts = rng.pick([4, 8])
      const k = rng.int(1, parts - 1)
      const visual: VisualSpec = { kind: 'gauge', label: 'Gas gauge', min: 0, max: 1, step: 1 / parts, labelEvery: 1 / 2, value: k / parts, unit: 'tank' }
      const prompt = 'The gas gauge goes from E, for empty, to F, for full. What fraction of a tank of gas is left?'
      // The empty part read instead of the full part; the marks read as tenths; the marks read as the denominator's double.
      const wrongs: FracWrong[] = [{ value: ratio(parts - k, parts), error: 'concept' }, { value: ratio(k, 10), error: 'concept' }, { value: ratio(k, 2 * parts), error: 'concept' }]
      return fracReading(rng, { ...base, prompt, visual }, ratio(k, parts), wrongs, choices)
    }
    const cups = rng.int(2, 4)
    const tpc = rng.pick([2, 3, 4] as const)
    let level: number
    do level = rng.int(1, cups * tpc - 1)
    while (level % tpc === 0)
    const visual: VisualSpec = { kind: 'measuringCup', cups, ticksPerCup: tpc, level }
    const prompt = 'How many cups of water are in the measuring cup?'
    const v = ratio(level, tpc)
    // Each mark counted as a whole cup; only the part past the last whole cup; the level as a fraction of the whole cup.
    const wrongs: FracWrong[] = [{ value: W(level), error: 'concept' }, { value: ratio(level, cups * tpc), error: 'concept' }]
    if (v.whole > 0) wrongs.push({ value: ratio(level % tpc, tpc), error: 'concept' })
    return fracReading(rng, { ...base, prompt, visual }, v, wrongs, choices)
  },
  solve: item => {
    const v = item.visual
    if (v?.kind === 'measuringCup') return fracSolve(item, ratio(v.level, v.ticksPerCup))
    if (v?.kind !== 'gauge') throw new Error('no gauge')
    if (v.unit === 'tank') return fracSolve(item, ratio(Math.round(v.value / v.step), Math.round(1 / v.step)))
    return wholeSolve(item, v.value)
  },
}

const marks = (n: number): string => (n === 1 ? 'mark' : 'marks')

const gaugeSymbolic: ItemTemplate = {
  id: `${GAUGE}.symbolic`, skillId: GAUGE, format: 'symbolic',
  make(rng) {
    const kind = rng.pick(['thermometer', 'scale', 'gas', 'cup'] as const)
    const base = { skillId: GAUGE, format: 'symbolic' as const }
    if (kind === 'thermometer' || kind === 'scale') {
      // Re-drawn until the reading is between labels: "0 marks above the 40-degree label" is no question.
      let d: ReturnType<typeof wholeDial>
      do d = wholeDial(rng, kind)
      while ((d.value - d.min) % d.labelEvery === 0)
      const below = d.min + Math.floor((d.value - d.min) / d.labelEvery) * d.labelEvery
      const j = (d.value - below) / d.step
      const prompt = kind === 'thermometer'
        ? `A thermometer is marked every ${d.step} ${d.step === 1 ? 'degree' : 'degrees'}. The red line ends ${j} ${marks(j)} above the ${below}-degree label. What temperature does it show, in degrees?`
        : `A kitchen scale is marked every ${d.step} grams. The needle is ${j} ${marks(j)} past the ${below}-gram label. How many grams does it show?`
      return typedReading({ ...base, prompt }, W(d.value))
    }
    if (kind === 'gas') {
      const parts = rng.pick([4, 8])
      const k = rng.int(1, parts - 1)
      const prompt = `A gas gauge has ${parts} equal parts from E, for empty, to F, for full. The needle is ${k} ${marks(k)} above E. What fraction of a tank is left?`
      return typedReading({ ...base, prompt }, ratio(k, parts))
    }
    const tpc = rng.pick([2, 3, 4])
    let j: number
    do j = rng.int(1, 3 * tpc - 1)
    while (j % tpc === 0)
    const prompt = `A measuring cup is marked every 1/${tpc} cup. The water is ${j} ${marks(j)} above the bottom. How many cups of water is that?`
    return typedReading({ ...base, prompt }, ratio(j, tpc))
  },
  solve: item => {
    const p = item.prompt
    let m = /marked every (\d+) (?:degree|degrees|grams)\. .* (\d+) marks? (?:above|past) the (\d+)-/.exec(p)
    if (m) return String(Number(m[3]) + Number(m[1]) * Number(m[2]))
    m = /has (\d+) equal parts .* needle is (\d+) marks?/.exec(p)
    if (m) return fracText(ratio(Number(m[2]), Number(m[1])))
    m = /marked every 1\/(\d+) cup\. The water is (\d+) marks?/.exec(p)
    if (m) return fracText(ratio(Number(m[2]), Number(m[1])))
    throw new Error(`cannot read "${p}"`)
  },
}

export const INSTRUMENT_TEMPLATES: ItemTemplate[] = [rulerVisual, rulerSpot, gaugeVisual, gaugeSymbolic]
