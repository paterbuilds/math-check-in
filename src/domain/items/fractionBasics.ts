import type { Rng } from '../rng'
import type { Choice, Frac, Item, VisualSpec } from '../types'
import { parseFraction } from '../answers'
import { fracText, fracValueEq, simplify } from '../fractions'
import { speakDen, speakFrac, speakMath } from '../speakMath'
import { choiceIdFor } from './distractors'
import type { ChoiceCount, ItemTemplate } from './generator'
import { toWords } from './numberSense'
import { biggerDenBigger, buildFracChoices, fracChoiceId, numOnlyScaled } from './fractionCommon'
import type { FracWrong } from './fractionCommon'
import { choiceMade, lineChoices, typedMade } from './wholeOpsCommon'
import type { Made } from './wholeOpsCommon'

const DENS = [2, 3, 4, 5, 6, 8, 10, 12]
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
const F = (num: number, den: number): Frac => ({ whole: 0, num, den })
const cmp = (a: Frac, b: Frac): number => (a.whole * a.den + a.num) * b.den - (b.whole * b.den + b.num) * a.den

/** A numerator 1..d-1 with no common factor with d. */
function coprimeNum(rng: Rng, d: number): number {
  for (;;) { const n = rng.int(1, d - 1); if (gcd(n, d) === 1) return n }
}

/** Every "n/d" or "w n/d" in a text, in order. */
const fractionsIn = (text: string): Frac[] => (text.match(/(?:\d+ )?\d+\/\d+/g) ?? []).map(s => parseFraction(s)!)

/** Id of the choice whose label is a fraction equal in value to v. */
function choiceWithValue(item: Item, v: Frac): string {
  const c = item.choices!.find(x => { const p = parseFraction(x.label); return p !== null && fracValueEq(p, v) })
  if (!c) throw new Error(`no choice worth ${fracText(v)} in ${item.id}`)
  return c.id
}

function fracChoiceMade(base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'speak' | 'visual'>>, rng: Rng, correct: Frac, wrongs: FracWrong[], n: ChoiceCount): Made {
  const { speak, ...rest } = base
  return { ...rest, speak: speak ?? speakMath(base.prompt), answer: { kind: 'choice', choiceId: fracChoiceId(correct) }, choices: buildFracChoices(rng, correct, wrongs, n) }
}

function typedFracMade(base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'visual'>>, value: Frac, mustSimplify = false): Made {
  return { ...base, speak: speakMath(base.prompt), answer: { kind: 'fraction', value, ...(mustSimplify ? { mustSimplify: true as const } : {}) } }
}

/** Value shown by a bar, circle or number-line picture. */
function pictureValue(v: VisualSpec | undefined): Frac {
  if (v?.kind === 'fractionBar' || v?.kind === 'fractionCircle') return F(v.shaded, v.parts)
  if (v?.kind === 'fractionLine') return F(v.mark, v.parts)
  throw new Error('no fraction picture')
}

const shadedPicture = (kind: 'bar' | 'circle', parts: number, shaded: number): VisualSpec =>
  (kind === 'bar' ? { kind: 'fractionBar', parts, shaded } : { kind: 'fractionCircle', parts, shaded })

// ---------- frac-meaning ----------

const MEANING = 'frac-meaning'

const meaningVisual: ItemTemplate = {
  id: `${MEANING}.visual`, skillId: MEANING, format: 'visual',
  make(rng, { choices }) {
    const d = rng.pick(DENS)
    const pic = rng.pick(['bar', 'circle', 'line'] as const)
    const typed = rng.next() < 0.5
    // A typed answer is in lowest terms, so writing what the picture shows never earns the 'unsimplified' note.
    const n = typed ? coprimeNum(rng, d) : rng.int(1, d - 1)
    const visual: VisualSpec = pic === 'line' ? { kind: 'fractionLine', max: 1, parts: d, mark: n } : shadedPicture(pic, d, n)
    const prompt = pic === 'line'
      ? 'The number line from 0 to 1 is split into equal parts. What fraction is the arrow pointing to?'
      : `What fraction of the ${pic} is shaded?`
    const base = { skillId: MEANING, format: 'visual' as const, prompt, visual }
    if (typed) return typedFracMade(base, F(n, d))
    const wrongs: FracWrong[] = pic === 'line'
      ? [{ value: F(n, d + 1), error: 'concept' }, { value: F(d - n, d), error: 'concept' }]
      : [{ value: F(d - n, d), error: 'concept' }, { value: F(n, d - n), error: 'wholeNumberThinking' }, { value: F(d, n), error: 'concept' }]
    return fracChoiceMade(base, rng, F(n, d), wrongs, choices)
  },
  solve: item => {
    const v = pictureValue(item.visual)
    return item.answer.kind === 'choice' ? choiceWithValue(item, v) : fracText(v)
  },
}

const meaningSymbolic: ItemTemplate = {
  id: `${MEANING}.symbolic`, skillId: MEANING, format: 'symbolic',
  make(rng, { choices }) {
    const d = rng.pick(DENS)
    const n = rng.int(1, d - 1)
    const kind = rng.pick(['pick', 'pieces', 'whole'] as const)
    // "How many 1/8 pieces make 1/8?" is no question, so a single piece asks about the whole instead.
    switch (kind === 'pieces' && n === 1 ? 'whole' : kind) {
      case 'pick':
        return fracChoiceMade({ skillId: MEANING, format: 'symbolic', prompt: `Which fraction means ${n} of ${d} equal parts?` }, rng, F(n, d),
          [{ value: F(d, n), error: 'concept' }, { value: F(n, d - n), error: 'wholeNumberThinking' }, { value: F(d - n, d), error: 'concept' }], choices)
      case 'pieces': {
        const prompt = `How many 1/${d} pieces make ${n}/${d}?`
        return typedMade(MEANING, 'symbolic', prompt, speakMath(prompt), n)
      }
      case 'whole': {
        const prompt = `How many 1/${d} pieces make 1 whole?`
        return typedMade(MEANING, 'symbolic', prompt, speakMath(prompt), d)
      }
    }
  },
  solve: item => {
    const p = item.prompt
    let m = /^Which fraction means (\d+) of (\d+) equal parts\?$/.exec(p)
    if (m) return choiceWithValue(item, F(Number(m[1]), Number(m[2])))
    m = /^How many 1\/(\d+) pieces make (\d+)\/(\d+)\?$/.exec(p)
    if (m) return String(Number(m[2]) * (Number(m[1]) / Number(m[3])))
    m = /^How many 1\/(\d+) pieces make 1 whole\?$/.exec(p)
    if (m) return m[1]
    throw new Error(`unknown prompt: ${p}`)
  },
}

// ---------- frac-of-amount ----------

const AMOUNT = 'frac-of-amount'

const AMOUNT_UNITS = [
  { unit: 'hours', show: (x: number) => `${x} hours` },
  { unit: 'dollars', show: (x: number) => `$${x}` },
  { unit: 'miles', show: (x: number) => `${x} miles` },
  { unit: 'pounds', show: (x: number) => `${x} pounds` },
  { unit: 'minutes', show: (x: number) => `${x} minutes` },
  { unit: 'gallons', show: (x: number) => `${x} gallons` },
]

const amountVisual: ItemTemplate = {
  id: `${AMOUNT}.visual`, skillId: AMOUNT, format: 'visual',
  make(rng) {
    const d = rng.pick(DENS)
    const n = rng.int(1, d - 1)
    const q = rng.int(2, 12)
    const u = rng.pick(AMOUNT_UNITS)
    const prompt = `The whole bar stands for ${u.show(d * q)}. How many ${u.unit} does the shaded part stand for?`
    return typedMade(AMOUNT, 'visual', prompt, speakMath(prompt), n * q, { visual: { kind: 'fractionBar', parts: d, shaded: n } })
  },
  solve: item => {
    const total = Number(/stands for \$?(\d+)/.exec(item.prompt)![1])
    const v = pictureValue(item.visual)
    return String((total / v.den) * v.num)
  },
}

const amountSymbolic: ItemTemplate = {
  id: `${AMOUNT}.symbolic`, skillId: AMOUNT, format: 'symbolic',
  make(rng, { choices }) {
    const d = rng.pick(DENS)
    const n = rng.int(1, d - 1)
    const q = rng.int(2, 12)
    const total = d * q
    const prompt = `What is ${n}/${d} of ${total}?`
    if (rng.next() < 0.5) return typedMade(AMOUNT, 'symbolic', prompt, speakMath(prompt), n * q)
    const wrongs = [
      { value: q, error: 'concept' as const }, // found one part only
      { value: q * (d - n), error: 'concept' as const }, // found the part that is left
      ...(total % n === 0 ? [{ value: total / n, error: 'concept' as const }] : []), // divided by the top number
    ]
    return choiceMade({ skillId: AMOUNT, format: 'symbolic', prompt, speak: speakMath(prompt) }, rng, n * q, wrongs, choices)
  },
  solve: item => {
    const m = /^What is (\d+)\/(\d+) of (\d+)\?$/.exec(item.prompt)!
    const v = (Number(m[3]) / Number(m[2])) * Number(m[1])
    return item.answer.kind === 'choice' ? choiceIdFor(v) : String(v)
  },
}

// ---------- frac-equivalent ----------

const EQUIV = 'frac-equivalent'

const equivalentVisual: ItemTemplate = {
  id: `${EQUIV}.visual`, skillId: EQUIV, format: 'visual',
  make(rng, { choices }) {
    let d: number, k: number
    do { d = rng.int(2, 6); k = rng.int(2, 4) } while (d * k > 16)
    const n = coprimeNum(rng, d)
    const pic = rng.pick(['bar', 'circle'] as const)
    return fracChoiceMade({
      skillId: EQUIV, format: 'visual',
      prompt: `Which fraction is equal to the shaded part of the ${pic}?`,
      visual: shadedPicture(pic, d * k, n * k),
    }, rng, F(n, d), [
      numOnlyScaled(F(n, d), k),
      { value: F(n, d * k), error: 'wholeNumberThinking' }, // scaled only the bottom
      { value: F(d - n, d), error: 'concept' }, // named the unshaded part
    ], choices)
  },
  solve: item => choiceWithValue(item, pictureValue(item.visual)),
}

const equivalentSymbolic: ItemTemplate = {
  id: `${EQUIV}.symbolic`, skillId: EQUIV, format: 'symbolic',
  make(rng) {
    let d: number, k: number
    do { d = rng.int(2, 12); k = rng.int(2, 6) } while (d * k > 72)
    const n = coprimeNum(rng, d)
    const small = F(n, d), big = F(n * k, d * k)
    const down = rng.next() < 0.5
    const [from, to] = down ? [big, small] : [small, big]
    const missingTop = rng.next() < 0.5
    const right = missingTop ? `?/${to.den}` : `${to.num}/?`
    const prompt = `Find the missing number: ${fracText(from)} = ${right}`
    const speak = missingTop
      ? `Find the missing number: ${speakFrac(from)} equals how many ${speakDen(to.den, true)}?`
      : `Find the missing number: ${speakFrac(from)} equals ${toWords(to.num)} over what number?`
    return typedMade(EQUIV, 'symbolic', prompt, speak, missingTop ? to.num : to.den)
  },
  solve: item => {
    const m = /^Find the missing number: (\d+)\/(\d+) = (\?|\d+)\/(\?|\d+)$/.exec(item.prompt)!
    const [a, b] = [Number(m[1]), Number(m[2])]
    return String(m[3] === '?' ? (a * Number(m[4])) / b : (b * Number(m[3])) / a)
  },
}

// ---------- frac-simplify ----------

const SIMPLIFY = 'frac-simplify'

const simplifySymbolic: ItemTemplate = {
  id: `${SIMPLIFY}.symbolic`, skillId: SIMPLIFY, format: 'symbolic',
  make(rng) {
    let d: number, k: number
    do { d = rng.int(2, 12); k = rng.int(2, 8) } while (d * k > 100)
    const n = coprimeNum(rng, d)
    return typedFracMade({ skillId: SIMPLIFY, format: 'symbolic', prompt: `Write ${n * k}/${d * k} in simplest form.` }, F(n, d), true)
  },
  solve: item => fracText(simplify(fractionsIn(item.prompt)[0])),
}

const STEP_RE = /^(\d+)\. Divide top and bottom by (\d+): (\d+)\/(\d+)$/

/** First step line whose fraction is not the previous line's top and bottom divided by the stated number. */
function firstBadDivision(lines: string[]): string {
  let prev = fractionsIn(lines[0])[0]
  for (const line of lines.slice(1)) {
    const m = STEP_RE.exec(line)!
    const [p, num, den] = [Number(m[2]), Number(m[3]), Number(m[4])]
    if (num * p !== prev.num || den * p !== prev.den) return `line${m[1]}`
    prev = F(num, den)
  }
  throw new Error('no mistake found')
}

const simplifySpot: ItemTemplate = {
  id: `${SIMPLIFY}.spotMistake`, skillId: SIMPLIFY, format: 'spotMistake',
  make(rng, { choices }) {
    for (;;) {
      const ps = [rng.pick([2, 3]), rng.pick([2, 3]), rng.pick([2, 3, 5])]
      const k = ps[0] * ps[1] * ps[2]
      const d = rng.int(2, 9)
      if (d * k > 120) continue
      const n = coprimeNum(rng, d)
      const bad = rng.int(0, 2)
      let cur = F(n * k, d * k)
      const start = fracText(cur)
      const lines = [`1. Start: ${start}`]
      let ok = true
      for (let i = 0; i < 3; i++) {
        const next = F(cur.num / ps[i], cur.den / ps[i])
        if (i === bad) {
          // Off by a multiple of the divisors still to come, so the later steps divide evenly.
          const slip = rng.pick([1, -1]) * ps.slice(i + 1).reduce((x, y) => x * y, 1)
          if (rng.next() < 0.5) next.num += slip
          else next.den += slip
        }
        // Every line stays a proper fraction, so a slip never shows up as an odd-looking 6/6 or 0/4.
        if (next.num <= 0 || next.num >= next.den) { ok = false; break }
        lines.push(`${i + 2}. Divide top and bottom by ${ps[i]}: ${fracText(next)}`)
        cur = next
      }
      // The work ends on a fraction in lowest terms, as finished work would.
      if (!ok || gcd(cur.num, cur.den) !== 1) continue
      const prompt = `A coworker simplified ${start} one step at a time. Which line has a mistake?`
      const spokenLines = lines.map(l => { const m = /^(\d+)\. (.*)$/.exec(l)!; return `Line ${toWords(Number(m[1]))}. ${speakMath(m[2])}.` })
      return {
        skillId: SIMPLIFY, format: 'spotMistake', prompt,
        speak: `${speakMath(prompt)} ${spokenLines.join(' ')}`,
        answer: { kind: 'choice', choiceId: `line${bad + 2}` },
        choices: lineChoices(rng, 4, bad + 2, [2, 3, 4], choices),
        visual: { kind: 'worked', lines },
      }
    }
  },
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    return firstBadDivision(item.visual.lines)
  },
}

// ---------- frac-compare ----------

const COMPARE = 'frac-compare'
const EQUAL_ID = 'equal'
const SHADED_ID = 'shaded'

/** Two different-looking fractions: same top, same bottom, unrelated, or equal in value. */
function comparePair(rng: Rng): [Frac, Frac] {
  for (;;) {
    const kind = rng.pick(['sameTop', 'sameBottom', 'unlike', 'equal'] as const)
    let a: Frac, b: Frac
    if (kind === 'equal') {
      const d = rng.int(2, 6), k = rng.int(2, 3), n = coprimeNum(rng, d)
      a = F(n, d); b = F(n * k, d * k)
    } else if (kind === 'sameBottom') {
      const d = rng.pick(DENS)
      a = F(rng.int(1, d - 1), d); b = F(rng.int(1, d - 1), d)
    } else {
      const d1 = rng.pick(DENS), d2 = rng.pick(DENS)
      if (d1 === d2) continue
      if (kind === 'sameTop') { const n = rng.int(1, Math.min(d1, d2) - 1); a = F(n, d1); b = F(n, d2) }
      else { a = F(rng.int(1, d1 - 1), d1); b = F(rng.int(1, d2 - 1), d2); if (cmp(a, b) === 0) continue }
    }
    if (a.num === b.num && a.den === b.den) continue
    return rng.next() < 0.5 ? [a, b] : [b, a]
  }
}

/**
 * "Which is greater?" choices: a (shown as aLabel), b and "They are equal" — at most three, so n = 4 gives three.
 * Picking the larger-denominator fraction when it is not larger is whole-number thinking; other wrong picks are concept errors.
 */
function compareChoices(rng: Rng, a: Frac, aId: string, aLabel: string, b: Frac, n: ChoiceCount): { choices: Choice[]; correctId: string } {
  const c = cmp(a, b)
  const correctId = c > 0 ? aId : c < 0 ? fracChoiceId(b) : EQUAL_ID
  const trap = a.den !== b.den ? biggerDenBigger(a, b).value : null
  const options: Choice[] = [{ id: aId, label: aLabel, ...(trap === a ? { error: 'wholeNumberThinking' as const } : {}) },
    { id: fracChoiceId(b), label: fracText(b), ...(trap === b ? { error: 'wholeNumberThinking' as const } : {}) },
    { id: EQUAL_ID, label: 'They are equal' }]
  const right = options.find(o => o.id === correctId)!
  const { error: _drop, ...rightClean } = right
  const wrongs = options.filter(o => o !== right).map(o => ({ ...o, error: o.error ?? ('concept' as const) }))
  // With room for only one wrong choice, keep the diagnostic one.
  const ordered = rng.shuffle(wrongs).sort((x, y) => Number(y.error === 'wholeNumberThinking') - Number(x.error === 'wholeNumberThinking'))
  return { choices: rng.shuffle([rightClean, ...ordered.slice(0, Math.min(n, 3) - 1)]), correctId }
}

const compareVisual: ItemTemplate = {
  id: `${COMPARE}.visual`, skillId: COMPARE, format: 'visual',
  make(rng, { choices }) {
    const [a, b] = comparePair(rng)
    const pic = rng.pick(['bar', 'circle'] as const)
    const prompt = `Which is greater: the shaded part of the ${pic} or ${fracText(b)}?`
    const built = compareChoices(rng, a, SHADED_ID, 'The shaded part', b, choices)
    return { skillId: COMPARE, format: 'visual', prompt, speak: speakMath(prompt), answer: { kind: 'choice', choiceId: built.correctId }, choices: built.choices, visual: shadedPicture(pic, a.den, a.num) }
  },
  solve: item => {
    const a = pictureValue(item.visual), b = fractionsIn(item.prompt)[0]
    const c = cmp(a, b)
    return c > 0 ? SHADED_ID : c < 0 ? fracChoiceId(b) : EQUAL_ID
  },
}

const compareSymbolic: ItemTemplate = {
  id: `${COMPARE}.symbolic`, skillId: COMPARE, format: 'symbolic',
  make(rng, { choices }) {
    const [a, b] = comparePair(rng)
    const prompt = `Which is greater: ${fracText(a)} or ${fracText(b)}?`
    const built = compareChoices(rng, a, fracChoiceId(a), fracText(a), b, choices)
    return { skillId: COMPARE, format: 'symbolic', prompt, speak: speakMath(prompt), answer: { kind: 'choice', choiceId: built.correctId }, choices: built.choices }
  },
  solve: item => {
    const [a, b] = fractionsIn(item.prompt)
    const c = cmp(a, b)
    return c > 0 ? fracChoiceId(a) : c < 0 ? fracChoiceId(b) : EQUAL_ID
  },
}

/** frac-meaning, frac-of-amount, frac-equivalent, frac-simplify and frac-compare (non-word formats). */
export const FRACTION_BASIC_TEMPLATES: ItemTemplate[] = [
  meaningVisual, meaningSymbolic,
  amountVisual, amountSymbolic,
  equivalentVisual, equivalentSymbolic,
  simplifySymbolic, simplifySpot,
  compareVisual, compareSymbolic,
]
