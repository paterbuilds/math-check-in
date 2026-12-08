import type { Rng } from '../rng'
import type { Item } from '../types'
import { buildChoices, choiceIdFor, formatNumber, placeValueWrongs } from './distractors'
import type { Wrong } from './distractors'
import { registerTemplates } from './generator'
import type { ChoiceCount, ItemTemplate } from './generator'

type Made = Omit<Item, 'id' | 'seed' | 'templateId'>

// ---------- words ----------

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

function below1000(n: number): string {
  const parts: string[] = []
  const h = Math.floor(n / 100), r = n % 100
  if (h) parts.push(`${ONES[h]} hundred`)
  if (r) parts.push(r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? `-${ONES[r % 10]}` : ''))
  return parts.join(' ')
}

/** English words for 0..999,999,999, e.g. 40006 -> "forty thousand six". */
export function toWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999_999) throw new RangeError(`toWords supports whole numbers 0..999,999,999, got ${n}`)
  if (n === 0) return 'zero'
  const parts: string[] = []
  const millions = Math.floor(n / 1_000_000), thousands = Math.floor(n / 1000) % 1000, rest = n % 1000
  if (millions) parts.push(`${below1000(millions)} million`)
  if (thousands) parts.push(`${below1000(thousands)} thousand`)
  if (rest) parts.push(below1000(rest))
  return parts.join(' ')
}

/** Inverse of toWords (used to check items independently). Returns NaN for unknown words. */
export function fromWords(words: string): number {
  let total = 0, current = 0
  for (const w of words.toLowerCase().split(/[\s-]+/).filter(Boolean)) {
    const o = ONES.indexOf(w), t = TENS.indexOf(w)
    if (o >= 0) current += o
    else if (t >= 2) current += t * 10
    else if (w === 'hundred') current *= 100
    else if (w === 'thousand') { total += current * 1000; current = 0 }
    else if (w === 'million') { total += current * 1_000_000; current = 0 }
    else return NaN
  }
  return total + current
}

/** Prompt text as it should be read aloud: numbers become words. */
function toSpeech(text: string): string {
  const num = (s: string) => { const n = Number(s.replace(/,/g, '')); return n <= 999_999_999 ? toWords(n) : s }
  return text
    .replace(/\$(\d{1,3}(?:,\d{3})+|\d+)/g, (_, d: string) => `${num(d)} dollars`)
    .replace(/\d{1,3}(?:,\d{3})+|\d+/g, d => num(d))
    .replace(/\s*=\s*/g, ' equals ')
}

/** Worked lines read aloud: "Line one. ..." with each line closed by a full stop. */
const speakLines = (lines: string[]): string => lines.map(l => `Line ${toSpeech(l).replace(/\.$/, '')}.`).join(' ')

const parseNum = (s: string): number => Number(s.replace(/,/g, ''))
export const money = (v: number): string => `$${formatNumber(v)}`

/** Whole number with `len` digits (len >= 2); often has internal zeros (e.g. 40,006; 3,050; 207). */
export function zeroyNumber(rng: Rng, len: number): number {
  const d: number[] = []
  for (let i = 0; i < len; i++) {
    if (i === 0) d.push(rng.int(1, 9))
    else if (i === len - 1) d.push(rng.next() < 0.2 ? 0 : rng.int(1, 9))
    else d.push(rng.next() < 0.4 ? 0 : rng.int(1, 9))
  }
  if (len >= 3 && !d.slice(1, -1).includes(0) && rng.next() < 0.75) d[rng.int(1, len - 2)] = 0
  // Keep at least two non-zero digits so every number has plenty of look-alike wrong answers (not 6,000).
  if (d.filter(x => x !== 0).length < 2) d[len - 1] = rng.int(1, 9)
  return Number(d.join(''))
}

export function choiceMade(
  base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'speak' | 'visual'>>,
  rng: Rng, correct: number, wrongs: Wrong[], n: ChoiceCount, label?: (v: number) => string,
): Made {
  const { speak, ...rest } = base
  return { ...rest, speak: speak ?? toSpeech(base.prompt), answer: { kind: 'choice', choiceId: choiceIdFor(correct) }, choices: buildChoices(rng, correct, wrongs, n, label) }
}

const labelValue = (item: Item, id: string): number => parseNum(item.choices!.find(c => c.id === id)!.label.replace('$', ''))
const idOfValue = (v: number): string => choiceIdFor(v)

// ---------- type-spoken-numbers ----------

const TSN = 'type-spoken-numbers'

const spokenToTyped: ItemTemplate = {
  id: `${TSN}.spokenToTyped`, skillId: TSN, format: 'spokenToTyped',
  make(rng) {
    const n = zeroyNumber(rng, rng.int(3, 6))
    const prompt = 'Type the number you hear.'
    return { skillId: TSN, format: 'spokenToTyped', prompt, speak: `${prompt} ${toWords(n)}.`, answer: { kind: 'digits', value: String(n) } }
  },
  solve: item => String(fromWords(item.speak.slice(item.prompt.length + 1).replace(/\.$/, ''))),
}

const writtenToSpoken: ItemTemplate = {
  id: `${TSN}.writtenToSpoken`, skillId: TSN, format: 'writtenToSpoken',
  make(rng, { choices }) {
    const n = zeroyNumber(rng, rng.int(3, 6))
    // The spoken prompt must not say the number: the choices are what gets spoken.
    return choiceMade({ skillId: TSN, format: 'writtenToSpoken', prompt: `Which words match ${formatNumber(n)}?`, speak: 'Which words match the number on the screen?' }, rng, n, placeValueWrongs(n), choices, toWords)
  },
  solve: item => idOfValue(parseNum(item.prompt.match(/[\d,]+/)![0])),
}

const tsnSymbolic: ItemTemplate = {
  id: `${TSN}.symbolic`, skillId: TSN, format: 'symbolic',
  make(rng, { choices }) {
    const n = zeroyNumber(rng, rng.int(3, 6))
    return choiceMade({ skillId: TSN, format: 'symbolic', prompt: `Which number is ${toWords(n)}?` }, rng, n, placeValueWrongs(n), choices)
  },
  solve: item => idOfValue(fromWords(item.prompt.replace(/^Which number is /, '').replace(/\?$/, ''))),
}

const tsnWord: ItemTemplate = {
  id: `${TSN}.word`, skillId: TSN, format: 'word',
  make(rng) {
    const n = zeroyNumber(rng, rng.int(3, 4))
    const prompt = rng.next() < 0.5
      ? `A check says "${toWords(n)} dollars." Type the amount in numbers.`
      : `A receipt says the total is ${toWords(n)} dollars. Type the amount in numbers.`
    return { skillId: TSN, format: 'word', prompt, speak: prompt, answer: { kind: 'digits', value: String(n) } }
  },
  solve: item => String(fromWords(item.prompt.match(/(?:says "|total is )([a-z -]+?) dollars/)![1])),
}

// ---------- place-value ----------

const PV = 'place-value'
const PLACES = ['ones', 'tens', 'hundreds', 'thousands', 'ten-thousands']

const pvVisual: ItemTemplate = {
  id: `${PV}.visual`, skillId: PV, format: 'visual',
  make(rng, { choices }) {
    const h = rng.int(1, 9), t = rng.next() < 0.35 ? 0 : rng.int(1, 9), o = rng.next() < 0.3 ? 0 : rng.int(1, 9)
    const n = h * 100 + t * 10 + o
    return choiceMade({ skillId: PV, format: 'visual', prompt: 'The blocks show hundreds, tens and ones. What number is shown?', visual: { kind: 'baseTen', hundreds: h, tens: t, ones: o } },
      rng, n, [...placeValueWrongs(n), { value: h + t + o, error: 'concept' }], choices)
  },
  solve: item => { const v = item.visual; if (v?.kind !== 'baseTen') throw new Error('no blocks'); return idOfValue(v.hundreds * 100 + v.tens * 10 + v.ones) },
}

const pvSymbolic: ItemTemplate = {
  id: `${PV}.symbolic`, skillId: PV, format: 'symbolic',
  make(rng, { choices }) {
    const len = rng.int(3, 5)
    const digits = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, len)
    if (digits[0] === 0) { const j = digits.findIndex(d => d !== 0); [digits[0], digits[j]] = [digits[j], digits[0]] }
    const nonzero = digits.map((d, i) => (d !== 0 ? i : -1)).filter(i => i >= 0)
    const pos = rng.pick(nonzero), d = digits[pos]
    const correct = d * 10 ** (len - 1 - pos)
    const wrongs: Wrong[] = []
    for (let k = 0; k < len; k++) if (k !== len - 1 - pos) wrongs.push({ value: d * 10 ** k, error: 'placeValue' })
    return choiceMade({ skillId: PV, format: 'symbolic', prompt: `What is the value of the ${d} in ${formatNumber(Number(digits.join('')))}?` }, rng, correct, wrongs, choices)
  },
  solve: item => {
    const m = item.prompt.match(/the (\d) in ([\d,]+)\?/)!
    const s = m[2].replace(/,/g, '')
    return idOfValue(Number(m[1]) * 10 ** (s.length - 1 - s.indexOf(m[1])))
  },
}

const pvWord: ItemTemplate = {
  id: `${PV}.word`, skillId: PV, format: 'word',
  make(rng, { choices }) {
    const h = rng.int(1, 9), t = rng.next() < 0.4 ? 0 : rng.int(1, 9), o = rng.next() < 0.3 ? 0 : rng.int(0, 9)
    const total = h * 100 + t * 10 + o
    const group = (c: number, name: string) => `${c} ${name}-dollar bill${c === 1 ? '' : 's'}`
    const groups = [group(h, 'hundred'), ...(t ? [group(t, 'ten')] : []), ...(o ? [group(o, 'one')] : [])]
    const list = groups.length === 1 ? groups[0] : `${groups.slice(0, -1).join(', ')} and ${groups[groups.length - 1]}`
    return choiceMade({ skillId: PV, format: 'word', prompt: `A cash drawer has ${list}. How much money is that?` },
      rng, total, [...placeValueWrongs(total), { value: h + t + o, error: 'concept' }], choices, money)
  },
  solve: item => {
    const unit: Record<string, number> = { hundred: 100, ten: 10, one: 1 }
    let sum = 0
    for (const m of item.prompt.matchAll(/(\d) (hundred|ten|one)-dollar bills?/g)) sum += Number(m[1]) * unit[m[2]]
    return idOfValue(sum)
  },
}

const pvSpot: ItemTemplate = {
  id: `${PV}.spotMistake`, skillId: PV, format: 'spotMistake',
  make(rng, { choices }) {
    const len = rng.int(4, 5)
    const num = zeroyNumber(rng, len)
    const s = String(num)
    const lines = [...s].map((ch, i) => { const k = len - 1 - i; return { d: Number(ch), k, value: Number(ch) * 10 ** k } })
    const bad = rng.pick(lines.map((l, i) => (l.d !== 0 ? i : -1)).filter(i => i >= 0))
    const otherK = rng.pick([...Array(len).keys()].filter(k => k !== lines[bad].k))
    const text = lines.map((l, i) => `${i + 1}. ${l.d} in the ${PLACES[l.k]} place = ${formatNumber(i === bad ? l.d * 10 ** otherK : l.value)}`)
    const others = rng.shuffle(lines.map((_, i) => i).filter(i => i !== bad)).slice(0, choices - 1)
    const idx = [bad, ...others].sort((a, b) => a - b)
    const prompt = `Each line gives the value of one digit in ${formatNumber(num)}. One line has a mistake. Which line is it?`
    return {
      skillId: PV, format: 'spotMistake', prompt,
      speak: `${toSpeech(prompt)} ${speakLines(text)}`,
      answer: { kind: 'choice', choiceId: `line${bad + 1}` },
      choices: idx.map(i => ({ id: `line${i + 1}`, label: `Line ${i + 1}`, ...(i === bad ? {} : { error: 'unknown' as const }) })),
      visual: { kind: 'worked', lines: text },
    }
  },
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    for (const line of item.visual.lines) {
      const m = line.match(/^(\d+)\. (\d) in the ([a-z-]+) place = ([\d,]+)$/)!
      if (Number(m[2]) * 10 ** PLACES.indexOf(m[3]) !== parseNum(m[4])) return `line${m[1]}`
    }
    throw new Error('no mistake found')
  },
}

// ---------- compare-order ----------

const CO = 'compare-order'

/** Up to four distinct numbers that look alike (same digits, zeros moved, dropped or added). */
function lookAlikes(rng: Rng, len: number): number[] {
  const base = zeroyNumber(rng, len)
  const pool = rng.shuffle(placeValueWrongs(base).map(w => w.value))
  return [base, ...pool.slice(0, 3)]
}

const COMPARE_CONTEXTS = [
  { prompt: 'You are comparing job offers. Which monthly pay is the {w}?', high: 'highest', low: 'lowest', two: ['higher', 'lower'], lo: 1200, hi: 6000, fallback: [2050, 2005, 2500, 5020] },
  { prompt: 'You are comparing apartments. Which monthly rent is the {w}?', high: 'highest', low: 'lowest', two: ['higher', 'lower'], lo: 500, hi: 2500, fallback: [1050, 1005, 1500, 1150] },
]

/** Look-alike dollar amounts that all fit the context's realistic range. */
export function lookAlikesIn(rng: Rng, lo: number, hi: number, fallback: number[]): number[] {
  for (let i = 0; i < 200; i++) {
    const base = zeroyNumber(rng, rng.int(String(lo).length, String(hi).length))
    if (base < lo || base > hi) continue
    const pool = rng.shuffle(placeValueWrongs(base).map(w => w.value).filter(v => v >= lo && v <= hi))
    if (pool.length >= 3) return [base, ...pool.slice(0, 3)]
  }
  return fallback
}

function compareTemplate(format: 'symbolic' | 'word'): ItemTemplate {
  return {
    id: `${CO}.${format}`, skillId: CO, format,
    make(rng, { choices }) {
      const ctx = rng.pick(COMPARE_CONTEXTS)
      const values = format === 'word' ? lookAlikesIn(rng, ctx.lo, ctx.hi, ctx.fallback) : lookAlikes(rng, rng.int(3, 5))
      const high = rng.next() < 0.5
      const correct = high ? Math.max(...values) : Math.min(...values)
      const wrongs = values.filter(v => v !== correct).map(value => ({ value, error: 'placeValue' as const }))
      const two = choices === 2
      const prompt = format === 'word'
        ? ctx.prompt.replace('{w}', two ? ctx.two[high ? 0 : 1] : high ? ctx.high : ctx.low)
        : `Which number is ${two ? (high ? 'greater' : 'smaller') : `the ${high ? 'greatest' : 'smallest'}`}?`
      return choiceMade({ skillId: CO, format, prompt }, rng, correct, wrongs, choices, format === 'word' ? money : formatNumber)
    },
    solve: item => {
      const vals = item.choices!.map(c => labelValue(item, c.id))
      const wantHigh = /highest|higher|greater|greatest/.test(item.prompt)
      return idOfValue(wantHigh ? Math.max(...vals) : Math.min(...vals))
    },
  }
}

const coVisual: ItemTemplate = {
  id: `${CO}.visual`, skillId: CO, format: 'visual',
  make(rng, { choices }) {
    const N = rng.int(120, 880)
    const greater = rng.next() < 0.5
    const near = [1, 10, 100]
    const correct = N + (greater ? 1 : -1) * rng.pick(near)
    const wrongs = near.map(d => ({ value: N + (greater ? -1 : 1) * d, error: 'unknown' as const }))
    return choiceMade({
      skillId: CO, format: 'visual', prompt: `Which number is ${greater ? 'greater' : 'less'} than the number shown by the blocks?`,
      visual: { kind: 'baseTen', hundreds: Math.floor(N / 100), tens: Math.floor(N / 10) % 10, ones: N % 10 },
    }, rng, correct, wrongs, choices)
  },
  solve: item => {
    const v = item.visual
    if (v?.kind !== 'baseTen') throw new Error('no blocks')
    const N = v.hundreds * 100 + v.tens * 10 + v.ones
    const greater = /is greater/.test(item.prompt)
    return item.choices!.find(c => (greater ? labelValue(item, c.id) > N : labelValue(item, c.id) < N))!.id
  },
}

// ---------- rounding ----------

const RD = 'rounding'
export const roundTo = (x: number, p: number): number => Math.floor((x + p / 2) / p) * p
export const PNAME: Record<number, string> = { 10: 'ten', 100: 'hundred', 1000: 'thousand' }

export function roundCase(rng: Rng, range?: { lo: number; hi: number }): { x: number; p: number } {
  const len = range ? rng.int(String(range.lo).length, String(range.hi).length) : rng.int(3, 5)
  const p = 10 ** rng.int(1, Math.min(3, len - 1))
  let x = zeroyNumber(rng, len)
  if (range) {
    for (let i = 0; i < 100 && (x < range.lo || x > range.hi); i++) x = zeroyNumber(rng, len)
    if (x < range.lo || x > range.hi) x = range.lo + 5
  }
  if (x % p === 0) x += range && x + 1 > range.hi ? -1 : 1
  return { x, p }
}

const ROUND_CONTEXTS = [
  { thing: 'paycheck', lo: 800, hi: 4000 },
  { thing: 'rent bill', lo: 500, hi: 2500 },
  { thing: 'car repair bill', lo: 150, hi: 3500 },
]

export function roundWrongs(x: number, p: number): Wrong[] {
  const w: Wrong[] = [
    { value: Math.floor(x / p) * p, error: 'concept' },
    { value: Math.floor(x / p) * p + p, error: 'concept' },
  ]
  for (const q of [10, 100, 1000]) if (q !== p && q < x) w.push({ value: roundTo(x, q), error: 'placeValue' })
  return w
}

function roundingTemplate(format: 'symbolic' | 'word'): ItemTemplate {
  return {
    id: `${RD}.${format}`, skillId: RD, format,
    make(rng, { choices }) {
      const ctx = rng.pick(ROUND_CONTEXTS)
      const thing = ctx.thing
      const { x, p } = format === 'word' ? roundCase(rng, ctx) : roundCase(rng)
      const prompt = format === 'symbolic'
        ? `Round ${formatNumber(x)} to the nearest ${PNAME[p]}.`
        : `Your ${thing} is ${money(x)}. Round it to the nearest ${PNAME[p]} dollars.`
      return choiceMade({ skillId: RD, format, prompt }, rng, roundTo(x, p), roundWrongs(x, p), choices, format === 'word' ? money : formatNumber)
    },
    solve: item => {
      const x = parseNum(item.prompt.match(/\$?(\d[\d,]*)/)![1])
      const p = { ten: 10, hundred: 100, thousand: 1000 }[item.prompt.match(/nearest (ten|hundred|thousand)/)![1] as 'ten']
      return idOfValue(roundTo(x, p))
    },
  }
}

const rdSpot: ItemTemplate = {
  id: `${RD}.spotMistake`, skillId: RD, format: 'spotMistake',
  make(rng, { choices }) {
    const { x, p } = roundCase(rng)
    const H = Math.floor(x / p) % 10, R = Math.floor(x / (p / 10)) % 10
    const floor = Math.floor(x / p) * p
    const kind = rng.int(1, 4)
    // kind 1: wrong digit looked at (line 2); 2: wrong decision (line 3); 3: answer ignores the decision (line 4); 4: wrong place digit (line 1)
    const shownH = kind === 4 ? (H + rng.int(1, 9)) % 10 : H
    const shownR = kind === 1 ? (R + rng.int(1, 9)) % 10 : R
    const up = kind === 2 ? !(R >= 5) : shownR >= 5
    const result = kind === 3 ? (R >= 5 ? floor : floor + p) : up ? floor + p : floor
    const name = `${PNAME[p]}s`
    const text = [
      `1. The ${name} digit is ${shownH}.`,
      `2. The digit to its right is ${shownR}.`,
      `3. ${shownR} is ${shownR >= 5 ? '5 or more' : 'less than 5'}, so round ${up ? 'up' : 'down'}.`,
      `4. The answer is ${formatNumber(result)}.`,
    ]
    const bad = [0, 2, 3, 4, 1][kind]
    const others = rng.shuffle([1, 2, 3, 4].filter(i => i !== bad)).slice(0, choices - 1)
    const prompt = `A coworker rounded ${formatNumber(x)} to the nearest ${PNAME[p]}. Each line is one step. Which line has a mistake?`
    return {
      skillId: RD, format: 'spotMistake', prompt,
      speak: `${toSpeech(prompt)} ${speakLines(text)}`,
      answer: { kind: 'choice', choiceId: `line${bad}` },
      choices: [bad, ...others].sort((a, b) => a - b).map(i => ({ id: `line${i}`, label: `Line ${i}`, ...(i === bad ? {} : { error: 'unknown' as const }) })),
      visual: { kind: 'worked', lines: text },
    }
  },
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    const x = parseNum(item.prompt.match(/rounded ([\d,]+)/)![1])
    const p = { ten: 10, hundred: 100, thousand: 1000 }[item.prompt.match(/nearest (ten|hundred|thousand)/)![1] as 'ten']
    const H = Math.floor(x / p) % 10, R = Math.floor(x / (p / 10)) % 10
    const l = item.visual.lines
    const claimedH = Number(l[0].match(/digit is (\d)\./)![1])
    if (claimedH !== H) return 'line1'
    const claimedR = Number(l[1].match(/right is (\d)\./)![1])
    if (claimedR !== R) return 'line2'
    const claimedUp = /round up\./.test(l[2])
    if (claimedUp !== claimedR >= 5) return 'line3'
    const floor = Math.floor(x / p) * p
    if (parseNum(l[3].match(/answer is ([\d,]+)\./)![1]) !== (claimedUp ? floor + p : floor)) return 'line4'
    throw new Error('no mistake found')
  },
}

// ---------- number-line ----------

const NL = 'number-line'

const nlVisual: ItemTemplate = {
  id: `${NL}.visual`, skillId: NL, format: 'visual',
  make(rng, { choices }) {
    const step = rng.pick([1, 2, 5, 10, 20, 25, 50, 100])
    const min = step * 10 * rng.int(0, 5), max = min + step * 10
    const i = rng.int(1, 9)
    const value = min + i * step
    const wrongs: Wrong[] = [
      { value: value + step, error: 'lostTrack' }, { value: value - step, error: 'lostTrack' },
      { value: min + i, error: 'concept' }, { value: max - i * step, error: 'concept' },
    ]
    return choiceMade({
      skillId: NL, format: 'visual',
      prompt: `The number line has 10 equal steps from ${formatNumber(min)} to ${formatNumber(max)}. What number is the arrow pointing to?`,
      visual: { kind: 'numberLine', min, max, marks: [value] },
    }, rng, value, wrongs, choices)
  },
  solve: item => { const v = item.visual; if (v?.kind !== 'numberLine') throw new Error('no line'); return idOfValue(v.marks[0]) },
}

const nlSymbolic: ItemTemplate = {
  id: `${NL}.symbolic`, skillId: NL, format: 'symbolic',
  make(rng, { choices }) {
    const h = rng.pick([10, 25, 50, 100, 250])
    const a = h * rng.int(2, 20), b = a + 2 * h
    const wrongs: Wrong[] = [
      { value: h, error: 'concept' }, { value: a, error: 'concept' }, { value: b, error: 'concept' }, { value: a + b, error: 'concept' },
    ]
    return choiceMade({ skillId: NL, format: 'symbolic', prompt: `What number is halfway between ${formatNumber(a)} and ${formatNumber(b)}?` }, rng, a + h, wrongs, choices)
  },
  solve: item => { const m = item.prompt.match(/between ([\d,]+) and ([\d,]+)\?/)!; return idOfValue((parseNum(m[1]) + parseNum(m[2])) / 2) },
}

const nlWord: ItemTemplate = {
  id: `${NL}.word`, skillId: NL, format: 'word',
  make(rng, { choices }) {
    const s = rng.pick([5, 10, 20, 25])
    const start = s * rng.int(2, 12), k = rng.int(2, 5)
    const wrongs: Wrong[] = [
      { value: start + k, error: 'concept' }, { value: start + (k - 1) * s, error: 'lostTrack' }, { value: start + (k + 1) * s, error: 'lostTrack' },
    ]
    return choiceMade({ skillId: NL, format: 'word', prompt: `Exit numbers on a highway go up by ${s}. You just passed exit ${formatNumber(start)}. What is the number of the exit ${k} exits ahead?` }, rng, start + k * s, wrongs, choices)
  },
  solve: item => {
    const m = item.prompt.match(/go up by (\d+)\. You just passed exit ([\d,]+)\. .*the exit (\d+) exits ahead/)!
    return idOfValue(parseNum(m[2]) + Number(m[1]) * Number(m[3]))
  },
}

export const NUMBER_SENSE_TEMPLATES: ItemTemplate[] = [
  spokenToTyped, writtenToSpoken, tsnSymbolic, tsnWord,
  pvVisual, pvSymbolic, pvWord, pvSpot,
  compareTemplate('symbolic'), coVisual, compareTemplate('word'),
  roundingTemplate('symbolic'), roundingTemplate('word'), rdSpot,
  nlVisual, nlSymbolic, nlWord,
]

/** Idempotent: re-registering replaces templates with the same id. */
export function registerNumberSense(): void {
  registerTemplates(NUMBER_SENSE_TEMPLATES)
}
