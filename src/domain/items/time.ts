import type { Rng } from '../rng'
import type { Choice, ErrorType, Item } from '../types'
import { speakMath } from '../speakMath'
import type { ChoiceCount, ItemTemplate } from './generator'

/**
 * Telling time and elapsed time (non-word formats). Clock answers have no am/pm: when a question needs to know which
 * half of the day a time is in (how long from one time to another), the prompt says "in the morning", "in the
 * afternoon", "in the evening" or "noon". Each solve() re-reads the times from the prompt text and the clock picture.
 */

interface Clock { h: number; m: number }
interface TimeWrong { c: Clock; error: ErrorType }

/** Minutes past 12 on a clock face: 12:05 -> 5, 1:30 -> 90. */
const faceMin = ({ h, m }: Clock): number => (h % 12) * 60 + m
/** The clock face for a number of minutes (any minute of the day, or past 12): 810 -> 1:30. */
export const clockAt = (t: number): Clock => { const x = ((t % 720) + 720) % 720; return { h: Math.floor(x / 60) || 12, m: x % 60 } }
const nextHour = (h: number): number => (h % 12) + 1
const prevHour = (h: number): number => ((h + 10) % 12) + 1

export const clockText = ({ h, m }: Clock): string => `${h}:${String(m).padStart(2, '0')}`
const timeChoiceId = (c: Clock): string => `t${c.h}-${c.m}`

/** "2 hours 30 minutes", "1 hour", "45 minutes". */
export function durationText(min: number): string {
  const h = Math.floor(min / 60), m = min % 60
  const parts = [h > 0 ? `${h} ${h === 1 ? 'hour' : 'hours'}` : '', m > 0 ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : '']
  return parts.filter(Boolean).join(' ')
}

/** Which part of the day a minute of the day (0 = midnight) is in. */
function partOfDay(t: number): string {
  if (t === 720) return 'noon'
  if (t < 720) return 'in the morning'
  return t < 18 * 60 ? 'in the afternoon' : 'in the evening'
}
/** "9:45 in the morning", "12:00 noon". */
export const dayTimeText = (t: number): string => `${clockText(clockAt(t))} ${partOfDay(t)}`

/** "quarter to 4", "half past 3", "20 minutes past 7", "5 o'clock". */
export function timeWords({ h, m }: Clock): string {
  if (m === 0) return `${h} o'clock`
  if (m === 15) return `quarter past ${h}`
  if (m === 30) return `half past ${h}`
  if (m === 45) return `quarter to ${nextHour(h)}`
  return m < 30 ? `${m} minutes past ${h}` : `${60 - m} minutes to ${nextHour(h)}`
}

/**
 * n choices: the correct time plus n-1 wrong ones (duplicates dropped); near misses 5, 10, 15 … minutes away, tagged
 * 'unknown', fill the rest. Order is shuffled.
 */
function buildTimeChoices(rng: Rng, correct: Clock, wrongs: TimeWrong[], n: ChoiceCount, label: (c: Clock) => string): Choice[] {
  const used = new Set([faceMin(correct)])
  const picked: TimeWrong[] = []
  for (const w of rng.shuffle(wrongs)) {
    if (picked.length >= n - 1 || used.has(faceMin(w.c))) continue
    used.add(faceMin(w.c))
    picked.push(w)
  }
  for (let step = 5; picked.length < n - 1; step += 5) {
    for (const t of [faceMin(correct) + step, faceMin(correct) - step]) {
      const c = clockAt(t)
      if (picked.length >= n - 1 || used.has(faceMin(c))) continue
      used.add(faceMin(c))
      picked.push({ c, error: 'unknown' })
    }
  }
  const all: Choice[] = [
    { id: timeChoiceId(correct), label: label(correct) },
    ...picked.map(w => ({ id: timeChoiceId(w.c), label: label(w.c), error: w.error })),
  ]
  return rng.shuffle(all)
}

const clockAnswer = (c: Clock) => ({ kind: 'time', hours: c.h, minutes: c.m, mode: 'clock' }) as const
const durationAnswer = (min: number) => ({ kind: 'time', hours: Math.floor(min / 60), minutes: min % 60, mode: 'duration' }) as const

// ---------- independent reading for solve() ----------

const CLOCK_RE = /(\d{1,2}):(\d{2})(?: (in the morning|in the afternoon|in the evening|noon))?/g

/** Every clock time in a text: minutes of the day when it names its part of the day, else minutes past 12 on the face. */
function timesIn(text: string): { t: number; dayKnown: boolean }[] {
  return [...text.matchAll(CLOCK_RE)].map(m => {
    const face = (Number(m[1]) % 12) * 60 + Number(m[2])
    if (m[3] === undefined) return { t: face, dayKnown: false }
    return { t: m[3] === 'in the morning' ? face : face + 720, dayKnown: true }
  })
}

/** "2 hours 30 minutes" / "1 hour" / "45 minutes" in a text, in minutes. */
function durationIn(text: string): number {
  const m = /(\d+) hours?(?: (\d+) minutes?)?|(\d+) minutes?/.exec(text)
  if (!m) throw new Error(`no duration in "${text}"`)
  return Number(m[1] ?? 0) * 60 + Number(m[2] ?? m[3] ?? 0)
}

const clockFrom = (item: Item): Clock | null => (item.visual?.kind === 'clock' ? { h: item.visual.hours, m: item.visual.minutes } : null)

/** Reads "quarter to 4", "20 minutes past 3", "5 o'clock" back into a time. */
function readTimeWords(text: string): Clock | null {
  let m = /(\d+) o'clock/.exec(text)
  if (m) return { h: Number(m[1]), m: 0 }
  m = /(quarter|half|\d+ minutes) (past|to) (\d+)/.exec(text)
  if (!m) return null
  const n = m[1] === 'quarter' ? 15 : m[1] === 'half' ? 30 : Number(m[1].split(' ')[0])
  const hour = Number(m[3])
  return m[2] === 'past' ? { h: hour, m: n } : clockAt((hour % 12) * 60 - n)
}

// ---------- time-read ----------

const READ = 'time-read'

const readVisual: ItemTemplate = {
  id: `${READ}.visual`, skillId: READ, format: 'visual',
  make(rng, { choices }) {
    const c: Clock = { h: rng.int(1, 12), m: rng.next() < 0.7 ? 5 * rng.int(0, 11) : rng.int(0, 59) }
    const base = { skillId: READ, format: 'visual' as const, visual: { kind: 'clock' as const, hours: c.h, minutes: c.m } }
    if (rng.next() < 0.6) {
      const prompt = 'What time does the clock show?'
      return { ...base, prompt, speak: speakMath(prompt), answer: clockAnswer(c) }
    }
    const prompt = 'Which time does the clock show?'
    // The hour hand read as the next number; the hands swapped; the minute hand's number read as the minutes.
    const wrongs: TimeWrong[] = [{ c: { h: nextHour(c.h), m: c.m }, error: 'concept' }]
    if (c.m % 5 === 0) wrongs.push({ c: { h: c.m / 5 || 12, m: (c.h % 12) * 5 }, error: 'concept' })
    if (c.m % 5 === 0 && c.m > 0) wrongs.push({ c: { h: c.h, m: c.m / 5 }, error: 'concept' })
    return { ...base, prompt, speak: speakMath(prompt), answer: { kind: 'choice', choiceId: timeChoiceId(c) }, choices: buildTimeChoices(rng, c, wrongs, choices, clockText) }
  },
  solve: item => {
    const c = clockFrom(item)!
    return item.answer.kind === 'choice' ? item.choices!.find(x => x.label === clockText(c))!.id : clockText(c)
  },
}

const readSymbolic: ItemTemplate = {
  id: `${READ}.symbolic`, skillId: READ, format: 'symbolic',
  make(rng, { choices }) {
    const c: Clock = { h: rng.int(1, 12), m: 5 * rng.int(1, 11) }
    // "Past" and "to" mixed up, and the hour named in the words taken as the hour on the clock.
    const wrongs: TimeWrong[] = c.m > 30
      ? [{ c: { h: nextHour(c.h), m: 60 - c.m }, error: 'concept' }, { c: { h: nextHour(c.h), m: c.m }, error: 'concept' }, { c: { h: c.h, m: 60 - c.m }, error: 'concept' }]
      : [{ c: { h: prevHour(c.h), m: 60 - c.m }, error: 'concept' }, { c: { h: nextHour(c.h), m: c.m }, error: 'concept' }, { c: { h: prevHour(c.h), m: c.m }, error: 'concept' }]
    const toDigits = rng.next() < 0.5
    const prompt = toDigits ? `Which clock time is the same as ${timeWords(c)}?` : `Which words mean the same time as ${clockText(c)}?`
    return {
      skillId: READ, format: 'symbolic', prompt, speak: speakMath(prompt),
      answer: { kind: 'choice', choiceId: timeChoiceId(c) },
      choices: buildTimeChoices(rng, c, wrongs, choices, toDigits ? clockText : timeWords),
    }
  },
  solve: item => {
    const fromWords = readTimeWords(item.prompt)
    if (fromWords) return item.choices!.find(x => x.label === clockText(fromWords))!.id
    const shown = timesIn(item.prompt)[0].t
    return item.choices!.find(x => { const w = readTimeWords(x.label); return w !== null && faceMin(w) === shown })!.id
  },
}

// ---------- time-elapsed ----------

const ELAPSED = 'time-elapsed'

/** A start time (minute of the day, 5:00 in the morning to 3:55 in the afternoon), mostly on a 5-minute mark. */
const startMinute = (rng: Rng): number => 5 * 60 + (rng.next() < 0.8 ? 5 * rng.int(0, 131) : rng.int(0, 659))
/** A shift length (2 h to 9 h 45 min, quarter hours) or a trip length (20 min to 2 h 30 min, 5-minute steps). */
const shiftLength = (rng: Rng): number => 60 * rng.int(2, 9) + 15 * rng.int(0, 3)
const tripLength = (rng: Rng): number => 5 * rng.int(4, 30)

/** A start (minute of the day) and a length that ends by 11:55 in the evening, so both times are on the same day. */
function startAndLength(rng: Rng, length: (rng: Rng) => number): { start: number; d: number } {
  for (;;) {
    const start = startMinute(rng), d = length(rng)
    if (start + d <= 23 * 60 + 55) return { start, d }
  }
}

/** Elapsed-time answer worked out from the text: a duration between two times, or a clock time before/after one. */
function solveElapsed(item: Item): string {
  const times = timesIn(item.prompt)
  const shown = clockFrom(item)
  if (/How long|How much time/.test(item.prompt)) {
    // Every time in a how-long question names its part of the day; a clock picture is the start, named in the text.
    if (times.some(x => !x.dayKnown)) throw new Error(`no part of the day in "${item.prompt}"`)
    const start = shown ? faceMin(shown) + (/leaves in the morning/.test(item.prompt) ? 0 : 720) : times[0].t
    const d = times[shown ? 0 : 1].t - start
    return `${Math.floor(d / 60)}h ${d % 60}m`
  }
  const d = durationIn(item.prompt)
  const t = shown ? faceMin(shown) : times[0].t
  return clockText(clockAt(/ before /.test(item.prompt) ? t - d : t + d))
}

const elapsedVisual: ItemTemplate = {
  id: `${ELAPSED}.visual`, skillId: ELAPSED, format: 'visual',
  make(rng) {
    const kind = rng.pick(['shift', 'trip', 'length'] as const)
    const { start, d } = startAndLength(rng, kind === 'shift' ? shiftLength : tripLength)
    const base = { skillId: ELAPSED, format: 'visual' as const, visual: { kind: 'clock' as const, hours: clockAt(start).h, minutes: clockAt(start).m } }
    if (kind === 'length') {
      // The clock alone cannot say morning or afternoon, so the text names it.
      const prompt = `A bus leaves ${start < 720 ? 'in the morning' : 'in the afternoon'} at the time on the clock. It arrives at ${dayTimeText(start + d)}. How long is the trip?`
      return { ...base, prompt, speak: speakMath(prompt), answer: durationAnswer(d), operands: { a: start + d, b: start, op: '-' } }
    }
    const prompt = kind === 'shift'
      ? `The clock shows when a work shift starts. The shift lasts ${durationText(d)}. What time does it end?`
      : `The clock shows when a bus leaves. The ride takes ${durationText(d)}. What time does the bus arrive?`
    return { ...base, prompt, speak: speakMath(prompt), answer: clockAnswer(clockAt(start + d)), operands: { a: start, b: d, op: '+' } }
  },
  solve: solveElapsed,
}

const elapsedSymbolic: ItemTemplate = {
  id: `${ELAPSED}.symbolic`, skillId: ELAPSED, format: 'symbolic',
  make(rng) {
    const { start, d } = startAndLength(rng, rng.next() < 0.5 ? shiftLength : tripLength)
    const end = start + d
    const kind = rng.pick(['after', 'before', 'between'] as const)
    const prompt = kind === 'after' ? `What time is it ${durationText(d)} after ${clockText(clockAt(start))}?`
      : kind === 'before' ? `What time was it ${durationText(d)} before ${clockText(clockAt(end))}?`
      : `How much time passes from ${dayTimeText(start)} to ${dayTimeText(end)}?`
    const answer = kind === 'between' ? durationAnswer(d) : clockAnswer(clockAt(kind === 'after' ? end : start))
    // Operands (minutes) for classifying typed slips: { start, duration, '+' }, { end, duration, '-' } or { end, start, '-' }.
    const operands = kind === 'after' ? { a: start, b: d, op: '+' as const } : kind === 'before' ? { a: end, b: d, op: '-' as const } : { a: end, b: start, op: '-' as const }
    return { skillId: ELAPSED, format: 'symbolic', prompt, speak: speakMath(prompt), answer, operands }
  },
  solve: solveElapsed,
}

export const TIME_TEMPLATES: ItemTemplate[] = [readVisual, readSymbolic, elapsedVisual, elapsedSymbolic]
