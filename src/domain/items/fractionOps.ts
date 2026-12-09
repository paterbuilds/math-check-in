import type { Rng } from '../rng'
import type { Format, Frac, Item, Op, VisualSpec } from '../types'
import { parseFraction } from '../answers'
import { addF, divF, fracText, fracValueEq, mulF, simplify, subF, toMixed } from '../fractions'
import { speakMath } from '../speakMath'
import type { ChoiceCount, ItemTemplate } from './generator'
import { toWords } from './numberSense'
import { addAcross, choiceWithValue, coprimeNum, flipWrong, fracChoiceMade, numOnlyTimesWhole, shadedPicture } from './fractionCommon'
import type { FracWrong } from './fractionCommon'
import { SYMBOL, lineChoices } from './wholeOpsCommon'
import type { Made } from './wholeOpsCommon'

const DENS = [2, 3, 4, 5, 6, 8, 10, 12]
const PIC_DENS = [2, 3, 4, 5, 6, 8]
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
const lcm = (a: number, b: number): number => (a / gcd(a, b)) * b
const F = (num: number, den: number): Frac => ({ whole: 0, num, den })
const M = (whole: number, num: number, den: number): Frac => ({ whole, num, den })
const W = (n: number): Frac => ({ whole: n, num: 0, den: 1 })
const top = (f: Frac): number => f.whole * f.den + f.num
const fracPart = (f: Frac): Frac => F(f.num, f.den)
/** Sign of a - b. */
const cmp = (a: Frac, b: Frac): number => Math.sign(top(a) * b.den - top(b) * a.den)
/** Lowest terms, whole part pulled out. */
const simplest = (f: Frac): Frac => simplify(toMixed(f))

type AddSub = '+' | '-'
const pickAddSub = (rng: Rng): AddSub => (rng.next() < 0.5 ? '+' : '-')

function apply(a: Frac, b: Frac, op: Op): Frac {
  switch (op) {
    case '+': return addF(a, b)
    case '-': return subF(a, b)
    case '×': return mulF(a, b)
    case '÷': return divF(a, b)
  }
}

const exprText = (a: Frac, op: Op, b: Frac): string => `${fracText(a)} ${SYMBOL[op]} ${fracText(b)}`

// ---------- independent arithmetic for solve() ----------

type Ratio = [number, number]
const SIGN: Record<string, Op> = { '+': '+', '−': '-', '×': '×', '÷': '÷' }
const OPERAND = String.raw`\d+(?: \d+\/\d+|\/\d+)?`
const EXPR_IN = new RegExp(`(${OPERAND}) ([+−×÷]) (${OPERAND})`)
const EXPR_ONLY = new RegExp(`^(${OPERAND})(?: ([+−×÷]) (${OPERAND}))?$`)

const ratio = (text: string): Ratio => { const f = parseFraction(text)!; return [top(f), f.den] }
const sameRatio = (x: Ratio, y: Ratio): boolean => x[0] * y[1] === y[0] * x[1]

function combine([an, ad]: Ratio, [bn, bd]: Ratio, op: Op): Ratio {
  switch (op) {
    case '+': return [an * bd + bn * ad, ad * bd]
    case '-': return [an * bd - bn * ad, ad * bd]
    case '×': return [an * bn, ad * bd]
    case '÷': return [an * bd, ad * bn]
  }
}

/** "3/4", "2 5/4", "6" or "a op b" to a ratio. */
function exprValue(text: string): Ratio {
  const m = EXPR_ONLY.exec(text)
  if (!m) throw new Error(`cannot read "${text}"`)
  return m[2] === undefined ? ratio(m[1]) : combine(ratio(m[1]), ratio(m[3]), SIGN[m[2]])
}

/** A ratio in lowest terms, as a mixed number. */
function ratioText([n0, d0]: Ratio): string {
  const g = gcd(n0, d0), n = n0 / g, d = d0 / g
  const w = Math.floor(n / d), r = n % d
  if (r === 0) return String(w)
  return w > 0 ? `${w} ${r}/${d}` : `${r}/${d}`
}

const answerFor = (item: Item, v: Ratio): string =>
  (item.answer.kind === 'choice' ? choiceWithValue(item, F(v[0], v[1])) : ratioText(v))

/** Answer to "What is a op b?" read from the prompt. */
function solveExprPrompt(item: Item): string {
  const m = EXPR_IN.exec(item.prompt)!
  return answerFor(item, combine(ratio(m[1]), ratio(m[3]), SIGN[m[2]]))
}

/** Shaded amount of a bar or circle picture. */
function pictureRatio(v: VisualSpec | undefined): Ratio {
  if (v?.kind === 'fractionBar' || v?.kind === 'fractionCircle') return [v.shaded, v.parts]
  throw new Error('no shaded picture')
}

// ---------- item builders ----------

interface OpSpec { skillId: string; format: Format; prompt: string; visual?: VisualSpec; a: Frac; b: Frac; op: Op }

const usable = (w: FracWrong): boolean => w.value.den >= 1 && w.value.whole >= 0 && w.value.num >= 0 && top(w.value) > 0

/** The lead wrong is always offered; the others fill the remaining n-2 places. */
function leadFirst(rng: Rng, lead: FracWrong | null, others: FracWrong[], n: ChoiceCount): FracWrong[] {
  if (!lead || !usable(lead)) return others
  return [lead, ...rng.shuffle(others.filter(o => !fracValueEq(o.value, lead.value))).slice(0, n - 2)]
}

/** Half typed (with fracOperands), half multiple choice. */
function opMade(rng: Rng, spec: OpSpec, wrongs: FracWrong[], n: ChoiceCount, lead: FracWrong | null = null): Made {
  const { a, b, op, ...base } = spec
  const value = apply(a, b, op)
  if (rng.next() < 0.5) return { ...base, speak: speakMath(base.prompt), answer: { kind: 'fraction', value }, fracOperands: { a, b, op } }
  return { ...fracChoiceMade(base, rng, value, leadFirst(rng, lead, wrongs.filter(usable), n), n), fracOperands: { a, b, op } }
}

/** "1. Start: …" then one line per step; each step must keep the value of the line before it. */
function workedMade(rng: Rng, skillId: string, a: Frac, op: Op, b: Frac, steps: [string, string][], bad: number, n: ChoiceCount): Made {
  const start = exprText(a, op, b)
  const lines = [`1. Start: ${start}`, ...steps.map(([label, text], i) => `${i + 2}. ${label}: ${text}`)]
  const prompt = `A coworker worked out ${start} one step at a time. Which line has a mistake?`
  const spoken = lines.map(l => { const m = /^(\d+)\. (.*)$/.exec(l)!; return `Line ${toWords(Number(m[1]))}. ${speakMath(m[2])}.` })
  return {
    skillId, format: 'spotMistake', prompt,
    speak: `${speakMath(prompt)} ${spoken.join(' ')}`,
    answer: { kind: 'choice', choiceId: `line${bad}` },
    choices: lineChoices(rng, lines.length, bad, lines.slice(1).map((_, i) => i + 2), n),
    visual: { kind: 'worked', lines },
  }
}

const LINE_RE = /^(\d+)\. [^:]+: (.+)$/

/** First line whose value differs from the line before it. */
function firstChainBreak(lines: string[]): string {
  let prev = exprValue(LINE_RE.exec(lines[0])![2])
  for (const line of lines.slice(1)) {
    const m = LINE_RE.exec(line)!
    const v = exprValue(m[2])
    if (!sameRatio(v, prev)) return `line${m[1]}`
    prev = v
  }
  throw new Error('no mistake found')
}

const solveWorked = (item: Item): string => {
  if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
  return firstChainBreak(item.visual.lines)
}

/** A slightly wrong final answer that still looks finished (lowest terms where possible). */
function nudge(rng: Rng, f: Frac): Frac {
  const opts = f.num === 0 ? [] : [f.num + 1, f.num - 1].filter(n => n > 0 && n < f.den && gcd(n, f.den) === 1).map(n => M(f.whole, n, f.den))
  return opts.length ? rng.pick(opts) : M(f.whole + 1, f.num, f.den)
}

const alreadySimplest = (f: Frac): boolean => fracText(simplest(f)) === fracText(f)

/** The closing "Simplest form" step, left out when the line before it is already in simplest form. */
const simplestStep = (prev: Frac, final: Frac): [string, string][] =>
  (alreadySimplest(prev) ? [] : [['Simplest form', fracText(final)]])

// ---------- frac-add-sub-like ----------

const LIKE = 'frac-add-sub-like'

/** Same bottom number; a sum stays within one whole when oneWhole; a difference is never 0. */
function likePair(rng: Rng, oneWhole: boolean): { a: Frac; b: Frac; op: AddSub } {
  const op = pickAddSub(rng)
  const d = rng.pick(DENS.filter(x => x >= 3))
  if (op === '+') {
    const n1 = rng.int(1, d - 1)
    return { a: F(n1, d), b: F(rng.int(1, oneWhole ? d - n1 : d - 1), d), op }
  }
  const n1 = rng.int(2, d - 1)
  return { a: F(n1, d), b: F(rng.int(1, n1 - 1), d), op }
}

function likeWrongs(a: Frac, b: Frac, op: AddSub): { lead: FracWrong | null; others: FracWrong[] } {
  if (op === '+') return { lead: addAcross(a, b), others: [{ value: F(Math.abs(a.num - b.num), a.den), error: 'concept' }] }
  return { lead: null, others: [{ value: addF(a, b), error: 'concept' }] }
}

const likeVisual: ItemTemplate = {
  id: `${LIKE}.visual`, skillId: LIKE, format: 'visual',
  make(rng, { choices }) {
    const { a, b, op } = likePair(rng, true)
    const pic = rng.pick(['bar', 'circle'] as const)
    const prompt = `What is the shaded part of the ${pic} ${SYMBOL[op]} ${fracText(b)}?`
    const w = likeWrongs(a, b, op)
    return opMade(rng, { skillId: LIKE, format: 'visual', prompt, visual: shadedPicture(pic, a.den, a.num), a, b, op }, w.others, choices, w.lead)
  },
  solve: item => {
    const m = /([+−]) (\d+\/\d+)\?$/.exec(item.prompt)!
    return answerFor(item, combine(pictureRatio(item.visual), ratio(m[2]), SIGN[m[1]]))
  },
}

const likeSymbolic: ItemTemplate = {
  id: `${LIKE}.symbolic`, skillId: LIKE, format: 'symbolic',
  make(rng, { choices }) {
    const { a, b, op } = likePair(rng, false)
    const w = likeWrongs(a, b, op)
    return opMade(rng, { skillId: LIKE, format: 'symbolic', prompt: `What is ${exprText(a, op, b)}?`, a, b, op }, w.others, choices, w.lead)
  },
  solve: solveExprPrompt,
}

// ---------- frac-mixed-improper ----------

const MIXED_IMPROPER = 'frac-mixed-improper'
type Form = 'mixed' | 'improper'
const formWords = (form: Form): string => (form === 'mixed' ? 'a mixed number' : 'an improper fraction')

/** The asked form is required, so every item is typed. Tops share no factor with bottoms, so lowest terms never come up. */
function formMade(base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'visual'>>, w: number, n: number, d: number, form: Form): Made {
  const value = form === 'mixed' ? M(w, n, d) : F(w * d + n, d)
  return { ...base, speak: speakMath(base.prompt), answer: { kind: 'fraction', value, form } }
}

const formText = ([n, d]: Ratio, prompt: string): string =>
  (/mixed number/.test(prompt) ? `${Math.floor(n / d)} ${n % d}/${d}` : `${n}/${d}`)

const mixedImproperVisual: ItemTemplate = {
  id: `${MIXED_IMPROPER}.visual`, skillId: MIXED_IMPROPER, format: 'visual',
  make(rng) {
    const d = rng.pick(PIC_DENS), w = rng.int(1, 3), n = coprimeNum(rng, d)
    const pic = rng.pick(['bar', 'circle'] as const)
    const form = rng.pick(['mixed', 'improper'] as const)
    const prompt = `Each ${pic} is 1 whole. Write the shaded amount as ${formWords(form)}.`
    return formMade({ skillId: MIXED_IMPROPER, format: 'visual', prompt, visual: shadedPicture(pic, d, w * d + n) }, w, n, d, form)
  },
  solve: item => formText(pictureRatio(item.visual), item.prompt),
}

const mixedImproperSymbolic: ItemTemplate = {
  id: `${MIXED_IMPROPER}.symbolic`, skillId: MIXED_IMPROPER, format: 'symbolic',
  make(rng) {
    const d = rng.pick(DENS), w = rng.int(1, 9), n = coprimeNum(rng, d)
    const form = rng.pick(['mixed', 'improper'] as const)
    const shown = form === 'mixed' ? F(w * d + n, d) : M(w, n, d)
    return formMade({ skillId: MIXED_IMPROPER, format: 'symbolic', prompt: `Write ${fracText(shown)} as ${formWords(form)}.` }, w, n, d, form)
  },
  solve: item => formText(ratio(/^Write (.+) as /.exec(item.prompt)![1]), item.prompt),
}

// ---------- frac-add-sub-unlike ----------

const UNLIKE = 'frac-add-sub-unlike'
const DEN_PAIRS: [number, number][] = DENS.flatMap(x => DENS.filter(y => y > x).map(y => [x, y] as [number, number]))
/** One bottom number divides the other (4 and 8). */
const RELATED = DEN_PAIRS.filter(([x, y]) => y % x === 0)
/** Neither divides the other (4 and 6); common bottom number at most 24. */
const UNRELATED = DEN_PAIRS.filter(([x, y]) => y % x !== 0 && lcm(x, y) <= 24)

function unlikeOperands(rng: Rng): { a: Frac; b: Frac; op: AddSub } {
  for (;;) {
    const [x, y] = rng.pick(rng.next() < 0.5 ? RELATED : UNRELATED)
    const [d1, d2] = rng.next() < 0.5 ? [x, y] : [y, x]
    let a = F(coprimeNum(rng, d1), d1), b = F(coprimeNum(rng, d2), d2)
    const op = pickAddSub(rng)
    if (op === '-') {
      const c = cmp(a, b)
      if (c === 0) continue
      if (c < 0) [a, b] = [b, a]
    }
    return { a, b, op }
  }
}

function unlikeWrongs(a: Frac, b: Frac, op: AddSub): { lead: FracWrong | null; others: FracWrong[] } {
  const big = Math.max(a.den, b.den)
  if (op === '+') {
    return {
      lead: addAcross(a, b),
      others: [
        { value: F(a.num + b.num, big), error: 'concept' }, // changed the bottoms but not the tops
        ...(cmp(a, b) !== 0 ? [{ value: cmp(a, b) > 0 ? subF(a, b) : subF(b, a), error: 'concept' as const }] : []),
      ],
    }
  }
  return {
    // Tops subtracted and bottoms subtracted: 3/4 - 1/2 -> 2/2.
    lead: a.num > b.num && a.den > b.den ? { value: F(a.num - b.num, a.den - b.den), error: 'wholeNumberThinking' } : null,
    others: [
      ...(a.num > b.num ? [{ value: F(a.num - b.num, big), error: 'concept' as const }] : []),
      { value: addF(a, b), error: 'concept' },
    ],
  }
}

const unlikeSymbolic: ItemTemplate = {
  id: `${UNLIKE}.symbolic`, skillId: UNLIKE, format: 'symbolic',
  make(rng, { choices }) {
    const { a, b, op } = unlikeOperands(rng)
    const w = unlikeWrongs(a, b, op)
    return opMade(rng, { skillId: UNLIKE, format: 'symbolic', prompt: `What is ${exprText(a, op, b)}?`, a, b, op }, w.others, choices, w.lead)
  },
  solve: solveExprPrompt,
}

const unlikeSpot: ItemTemplate = {
  id: `${UNLIKE}.spotMistake`, skillId: UNLIKE, format: 'spotMistake',
  make(rng, { choices }) {
    for (;;) {
      const { a, b, op } = unlikeOperands(rng)
      const L = lcm(a.den, b.den)
      let r1 = F((a.num * L) / a.den, L), r2 = F((b.num * L) / b.den, L)
      const bad = rng.int(2, 4)
      if (bad === 2) {
        // Changed a bottom number but not its top.
        if (a.den < L && (b.den === L || rng.next() < 0.5)) r1 = F(a.num, L)
        else r2 = F(b.num, L)
      }
      let combined = F(op === '+' ? r1.num + r2.num : r1.num - r2.num, L)
      if (bad === 3) combined = op === '+' && rng.next() < 0.5 ? F(combined.num, 2 * L) : F(combined.num + rng.pick([1, -1]), combined.den)
      if (combined.num <= 0) continue
      // With nothing to simplify there is no line 4 to get wrong.
      if (bad === 4 && alreadySimplest(combined)) continue
      const final = bad === 4 ? nudge(rng, simplest(combined)) : simplest(combined)
      return workedMade(rng, UNLIKE, a, op, b, [
        [`Rewrite with bottom number ${L}`, exprText(r1, op, r2)],
        [`${op === '+' ? 'Add' : 'Subtract'} the tops`, fracText(combined)],
        ...simplestStep(combined, final),
      ], bad, choices)
    }
  },
  solve: solveWorked,
}

// ---------- frac-add-sub-mixed ----------

const MIXED = 'frac-add-sub-mixed'
/** Same bottom, or two bottoms with a common bottom of at most 12. */
const MIXED_DENS: [number, number][] = DEN_PAIRS.filter(([x, y]) => lcm(x, y) <= 12)

/**
 * Two mixed numbers. Subtraction keeps the result positive; regroup asks for a first fraction part smaller than
 * the second (3 1/4 − 1 3/4), otherwise larger. unlikeOnly forces different bottom numbers.
 */
function mixedOperands(rng: Rng, op: AddSub, regroup: boolean, unlikeOnly: boolean): { a: Frac; b: Frac } {
  for (;;) {
    let d1: number, d2: number
    if (!unlikeOnly && rng.next() < 0.5) d1 = d2 = rng.pick(DENS)
    else { const p = rng.pick(MIXED_DENS); [d1, d2] = rng.next() < 0.5 ? p : [p[1], p[0]] }
    const fa = F(coprimeNum(rng, d1), d1), fb = F(coprimeNum(rng, d2), d2)
    if (op === '-' && (regroup ? cmp(fa, fb) >= 0 : cmp(fa, fb) <= 0)) continue
    const w1 = rng.int(op === '-' ? 2 : 1, 9)
    const w2 = op === '-' ? rng.int(1, w1 - 1) : rng.int(1, 9)
    return { a: M(w1, fa.num, d1), b: M(w2, fb.num, d2) }
  }
}

function mixedWrongs(a: Frac, b: Frac, op: AddSub): FracWrong[] {
  const fa = fracPart(a), fb = fracPart(b)
  const right = apply(a, b, op)
  if (op === '-') {
    if (cmp(fa, fb) < 0) {
      return [
        { value: addF(W(a.whole - b.whole), subF(fb, fa)), error: 'regrouping' }, // took the smaller fraction from the larger
        { value: addF(right, W(1)), error: 'regrouping' }, // regrouped but kept the whole
        { value: addF(a, b), error: 'concept' },
      ]
    }
    return [
      ...(fa.num > fb.num && fa.den > fb.den ? [{ value: addF(W(a.whole - b.whole), F(fa.num - fb.num, fa.den - fb.den)), error: 'wholeNumberThinking' as const }] : []),
      { value: addF(a, b), error: 'concept' },
    ]
  }
  return [
    ...(cmp(addF(fa, fb), W(1)) >= 0 ? [{ value: subF(right, W(1)), error: 'regrouping' as const }] : []), // dropped the carried whole
    { value: addF(W(a.whole + b.whole), addAcross(fa, fb).value), error: 'wholeNumberThinking' },
    ...(cmp(a, b) > 0 ? [{ value: subF(a, b), error: 'concept' as const }] : []),
  ]
}

const mixedSymbolic: ItemTemplate = {
  id: `${MIXED}.symbolic`, skillId: MIXED, format: 'symbolic',
  make(rng, { choices }) {
    const op = pickAddSub(rng)
    const { a, b } = mixedOperands(rng, op, op === '-' && rng.next() < 0.5, false)
    return opMade(rng, { skillId: MIXED, format: 'symbolic', prompt: `What is ${exprText(a, op, b)}?`, a, b, op }, mixedWrongs(a, b, op), choices)
  },
  solve: solveExprPrompt,
}

const mixedSpot: ItemTemplate = {
  id: `${MIXED}.spotMistake`, skillId: MIXED, format: 'spotMistake',
  make(rng, { choices }) {
    for (;;) {
      // Every item has real rewriting to do: subtraction always regroups, addition always has different bottoms.
      const op = pickAddSub(rng)
      const { a, b } = mixedOperands(rng, op, op === '-', op === '+')
      const L = lcm(a.den, b.den)
      const n1 = (a.num * L) / a.den, n2 = (b.num * L) / b.den
      let a2 = op === '-' ? M(a.whole - 1, n1 + L, L) : M(a.whole, n1, L)
      let b2 = M(b.whole, n2, L)
      const bad = rng.int(2, 4)
      if (bad === 2) {
        if (op === '-') a2 = L === 10 || rng.next() < 0.5 ? M(a.whole, n1 + L, L) : M(a.whole - 1, n1 + 10, L) // kept the whole, or borrowed 10
        else if (a.den < L && (b.den === L || rng.next() < 0.5)) a2 = M(a.whole, a.num, L)
        else b2 = M(b.whole, b.num, L)
      }
      let combined = op === '+' ? M(a2.whole + b2.whole, a2.num + b2.num, L) : M(a2.whole - b2.whole, a2.num - b2.num, L)
      if (bad === 3) {
        combined = rng.next() < 0.5
          ? M(combined.whole + rng.pick([1, -1]), combined.num, L)
          : M(combined.whole, combined.num + rng.pick([1, -1]), L)
      }
      if (combined.whole < 0 || combined.num <= 0) continue
      if (bad === 4 && alreadySimplest(combined)) continue
      let final = simplest(combined)
      if (bad === 4) final = op === '+' && combined.num >= L && rng.next() < 0.5 ? simplest(M(combined.whole, combined.num - L, L)) : nudge(rng, final)
      const rewrite = op === '+' ? 'Rewrite' : a.den === b.den ? 'Regroup' : 'Rewrite and regroup'
      return workedMade(rng, MIXED, a, op, b, [
        [rewrite, exprText(a2, op, b2)],
        [`${op === '+' ? 'Add' : 'Subtract'} wholes and fractions`, fracText(combined)],
        ...simplestStep(combined, final),
      ], bad, choices)
    }
  },
  solve: solveWorked,
}

// ---------- frac-multiply ----------

const MULTIPLY = 'frac-multiply'

const multiplyVisual: ItemTemplate = {
  id: `${MULTIPLY}.visual`, skillId: MULTIPLY, format: 'visual',
  make(rng, { choices }) {
    const d = rng.pick(PIC_DENS), n = rng.int(1, d - 1)
    const pic = rng.pick(['bar', 'circle'] as const)
    const shaded = F(n, d)
    const byWhole = rng.next() < 0.5
    let m: Frac
    if (byWhole) m = W(rng.int(2, 5))
    else { const q = rng.pick([2, 3, 4, 5]); m = F(coprimeNum(rng, q), q) }
    const prompt = byWhole
      ? `The whole ${pic} is 1. What is ${m.whole} × the shaded part?`
      : `The whole ${pic} is 1. What is ${fracText(m)} of the shaded part?`
    const wrongs: FracWrong[] = byWhole
      ? [numOnlyTimesWhole(shaded, m.whole), { value: addF(m, shaded), error: 'concept' }]
      : [{ value: addF(m, shaded), error: 'concept' }, { value: divF(shaded, m), error: 'concept' },
        ...(m.den === d ? [{ value: F(m.num * n, d), error: 'wholeNumberThinking' as const }] : [])]
    return opMade(rng, { skillId: MULTIPLY, format: 'visual', prompt, visual: shadedPicture(pic, d, n), a: m, b: shaded, op: '×' }, wrongs, choices)
  },
  solve: item => {
    const m = /What is (\d+(?:\/\d+)?) (?:×|of) the shaded part\?$/.exec(item.prompt)!
    return answerFor(item, combine(ratio(m[1]), pictureRatio(item.visual), '×'))
  },
}

const multiplySymbolic: ItemTemplate = {
  id: `${MULTIPLY}.symbolic`, skillId: MULTIPLY, format: 'symbolic',
  make(rng, { choices }) {
    let a: Frac, b: Frac, wrongs: FracWrong[]
    if (rng.next() < 0.5) {
      const d1 = rng.pick(DENS), d2 = rng.pick(DENS)
      a = F(coprimeNum(rng, d1), d1); b = F(coprimeNum(rng, d2), d2)
      wrongs = [{ value: addF(a, b), error: 'concept' }, { value: divF(a, b), error: 'concept' },
        ...(d1 === d2 ? [{ value: F(a.num * b.num, d1), error: 'wholeNumberThinking' as const }] : [])] // multiplied only the tops
    } else {
      const k = rng.int(2, 9), d = rng.pick(DENS), f = F(coprimeNum(rng, d), d)
      ;[a, b] = rng.next() < 0.5 ? [W(k), f] : [f, W(k)]
      wrongs = [numOnlyTimesWhole(f, k), { value: addF(W(k), f), error: 'concept' }, { value: F(f.num, f.den * k), error: 'concept' }]
    }
    return opMade(rng, { skillId: MULTIPLY, format: 'symbolic', prompt: `What is ${exprText(a, '×', b)}?`, a, b, op: '×' }, wrongs, choices)
  },
  solve: solveExprPrompt,
}

// ---------- frac-divide ----------

const DIVIDE = 'frac-divide'

/** Fraction ÷ fraction, whole ÷ fraction (6 ÷ 3/4) or, unless fractionDivisor, fraction ÷ whole. Never a zero dividend. */
function divideOperands(rng: Rng, fractionDivisor: boolean): { a: Frac; b: Frac } {
  const proper = (): Frac => { const d = rng.pick(DENS); return F(coprimeNum(rng, d), d) }
  const kind = rng.pick(fractionDivisor ? ['frac', 'wholeByFrac'] as const : ['frac', 'wholeByFrac', 'fracByWhole'] as const)
  if (kind === 'wholeByFrac') return { a: W(rng.int(2, 9)), b: proper() }
  if (kind === 'fracByWhole') return { a: proper(), b: W(rng.int(2, 6)) }
  return { a: proper(), b: proper() }
}

const divideSymbolic: ItemTemplate = {
  id: `${DIVIDE}.symbolic`, skillId: DIVIDE, format: 'symbolic',
  make(rng, { choices }) {
    const { a, b } = divideOperands(rng, false)
    // flipWrong needs a non-zero dividend, which divideOperands guarantees.
    const wrongs: FracWrong[] = [flipWrong(a, b), { value: mulF(a, b), error: 'concept' }]
    return opMade(rng, { skillId: DIVIDE, format: 'symbolic', prompt: `What is ${exprText(a, '÷', b)}?`, a, b, op: '÷' }, wrongs, choices)
  },
  solve: solveExprPrompt,
}

const divideSpot: ItemTemplate = {
  id: `${DIVIDE}.spotMistake`, skillId: DIVIDE, format: 'spotMistake',
  make(rng, { choices }) {
    for (;;) {
      const { a, b } = divideOperands(rng, true)
      const bad = rng.int(2, 4)
      let [x, y] = [a, F(b.den, b.num)]
      // Flipped the first number instead, or forgot to flip.
      if (bad === 2) [x, y] = rng.next() < 0.5 ? [F(a.den, top(a)), b] : [a, b]
      // Flipping the first of two equal fractions gives the right value, so that would be no mistake.
      if (bad === 2 && fracValueEq(mulF(x, y), divF(a, b))) continue
      let product = F(top(x) * top(y), x.den * y.den)
      if (bad === 3) product = F(product.num + rng.pick([1, -1]), product.den)
      if (product.num <= 0) continue
      if (bad === 4 && alreadySimplest(product)) continue
      const final = bad === 4 ? nudge(rng, simplest(product)) : simplest(product)
      return workedMade(rng, DIVIDE, a, '÷', b, [
        ['Flip the second fraction and multiply', exprText(x, '×', y)],
        ['Multiply', fracText(product)],
        ...simplestStep(product, final),
      ], bad, choices)
    }
  },
  solve: solveWorked,
}

/** frac-add-sub-like, frac-mixed-improper, frac-add-sub-unlike, frac-add-sub-mixed, frac-multiply, frac-divide (non-word formats). */
export const FRACTION_OP_TEMPLATES: ItemTemplate[] = [
  likeVisual, likeSymbolic,
  mixedImproperVisual, mixedImproperSymbolic,
  unlikeSymbolic, unlikeSpot,
  mixedSymbolic, mixedSpot,
  multiplyVisual, multiplySymbolic,
  divideSymbolic, divideSpot,
]
