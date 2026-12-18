import { clockAt, clockText, dayTimeText, durationText } from '../items/time'
import { row } from './lines'
import type { FigureLesson, FigureStep, Span } from './types'

/** Times are minutes of the day (0 = midnight); a length is in minutes. */
const at = (t: number): string => clockText(clockAt(t))
const many = (n: number, one: string): string => `${n} ${n === 1 ? one : `${one}s`}`
const clock = (t: number): FigureStep['figure'] => ({ kind: 'clock', hours: clockAt(t).h, minutes: clockAt(t).m })
const part = (t: number): string => dayTimeText(t).slice(at(t).length + 1)
/** A line whose last part is the answer: bold, and with the end clock beside it. */
const answer = (s: FigureStep, figure?: FigureStep['figure']): FigureStep => {
  const line = s.line!.map((p, i, all): Span => (i === all.length - 1 ? { ...p, fresh: true } : p))
  return { ...s, line, ...(figure ? { figure } : {}) }
}
const side = (say: string, ...parts: string[]): FigureStep => ({ say, line: row(...parts), note: true })

/**
 * When a shift ends (`time-elapsed`), from the start on the clock and how long it lasts. count: the whole hours one
 * at a time, then the minutes up to the next hour and on. apart: hours and minutes added on their own, 60 minutes
 * traded for an hour, and 12 taken away past noon (a morning start only).
 */
export function elapsedEndLesson(start: number, d: number, method: 'count' | 'apart'): FigureLesson {
  if (method === 'apart' && start >= 720) throw new Error('hours and minutes apart is for a morning start')
  const end = start + d, H = Math.floor(d / 60), dm = d % 60
  const steps: FigureStep[] = [{ say: `A work shift starts at ${dayTimeText(start)}, the time on the clock. It lasts ${durationText(d)}. When does it end?`, figure: clock(start) }]
  const work: FigureStep[] = []
  if (method === 'count') {
    if (H > 0) {
      const hours = Array.from({ length: H }, (_, k) => start + 60 * (k + 1))
      const turns = hours.some((t, k) => clockAt(t).h < clockAt(k === 0 ? start : hours[k - 1]).h)
      work.push(side(`Count on the ${many(H, 'hour')} first: ${hours.map(at).join(', ')}.${turns ? ' After 12 noon the hours start again at 1.' : ''}`, at(start), '+', many(H, 'hour'), '=', at(start + 60 * H)))
    }
    const t = start + 60 * H, m0 = t % 60
    if (dm > 0 && m0 + dm < 60) work.push(side(`Now the ${many(dm, 'minute')}. ${at(t)} + ${many(dm, 'minute')} = ${at(end)}.`, at(t), '+', many(dm, 'minute'), '=', at(end)))
    else if (dm > 0) {
      const toNext = 60 - m0, rest = dm - toNext
      work.push(side(`Now the ${many(dm, 'minute')}. ${many(toNext, 'minute')} takes ${at(t)} up to the next hour, ${at(t + toNext)}.`, at(t), '+', many(toNext, 'minute'), '=', at(t + toNext)))
      if (rest > 0) work.push(side(`That leaves ${dm} − ${toNext} = ${many(rest, 'minute')}. ${at(t + toNext)} + ${many(rest, 'minute')} = ${at(end)}.`, at(t + toNext), '+', many(rest, 'minute'), '=', at(end)))
    }
  } else {
    const h = clockAt(start).h, m = start % 60, S = h + H, M = m + dm
    work.push(side(`Add the hours and the minutes apart. Hours: ${h} + ${H} = ${S}.`, String(h), '+', String(H), '=', String(S)))
    work.push(side(`Minutes: ${m} + ${dm} = ${M}.`, String(m), '+', String(dm), '=', String(M)))
    let hour = S
    const mm = String(M % 60).padStart(2, '0')
    if (M >= 60) {
      const r = M - 60
      work.push(side(`There are 60 minutes in an hour. ${M} − 60 = ${r}, so ${M} minutes is ${durationText(60 + r)}.`, `${M} minutes`, '=', durationText(60 + r)))
      hour = S + 1
      work.push(side(`Add that 1 hour: ${S} + 1 = ${hour}. ${r === 0 ? 'The minutes are 00.' : `Keep the ${many(r, 'minute')}.`}`, `${hour}:${mm}`))
    } else work.push(side(`Write the hours, a colon, then the minutes: ${hour}:${mm}.`, `${hour}:${mm}`))
    if (hour > 12) work.push(side(`A clock only goes up to 12. ${hour} − 12 = ${hour - 12}, so it is ${dayTimeText(end)}.`, at(end)))
  }
  work[work.length - 1] = answer(work[work.length - 1], clock(end))
  return { board: 'figure', skillId: 'time-elapsed', title: `${dayTimeText(start)} + ${durationText(d)}`, steps: [...steps, ...work, { say: `The shift ends at ${dayTimeText(end)}.` }] }
}

/**
 * How long a bus trip takes (`time-elapsed`), from the start on the clock to the end. count: jumps up to the next
 * hour, whole hours, then the minutes left, and the jumps added. subtract: the start taken from the end, with 12
 * added to an afternoon hour and 1 hour traded for 60 minutes when the minutes are too few.
 */
export function elapsedBetweenLesson(start: number, end: number, method: 'count' | 'subtract'): FigureLesson {
  const d = end - start
  if (d <= 0) throw new Error('the end comes after the start')
  const steps: FigureStep[] = [{ say: `A bus leaves at ${dayTimeText(start)}, the time on the clock. It arrives at ${dayTimeText(end)}. How long is the trip?`, figure: clock(start) }]
  const work: FigureStep[] = []
  if (method === 'count') {
    if (Math.floor(start / 60) === Math.floor(end / 60)) work.push(side(`From ${at(start)} to ${at(end)} is ${many(d, 'minute')}.`, at(start), 'to', at(end), '=', many(d, 'minute')))
    else {
      const a = start % 60 === 0 ? 0 : 60 - (start % 60), t1 = start + a
      const H = Math.floor((end - t1) / 60), t2 = t1 + 60 * H, b = end - t2
      if (a > 0) work.push(side(`Count up to the next hour. From ${at(start)} to ${at(t1)} is ${many(a, 'minute')}.`, at(start), 'to', at(t1), '=', many(a, 'minute')))
      if (H > 0) {
        const list = Array.from({ length: H }, (_, k) => at(t1 + 60 * (k + 1))).join(', ')
        work.push(side(`Count the whole hours: ${list}. From ${at(t1)} to ${at(t2)} is ${many(H, 'hour')}.`, at(t1), 'to', at(t2), '=', many(H, 'hour')))
      }
      if (b > 0) work.push(side(`Count the minutes left. From ${at(t2)} to ${at(end)} is ${many(b, 'minute')}.`, at(t2), 'to', at(end), '=', many(b, 'minute')))
      if (work.length > 1) {
        const hours = H > 0 ? many(H, 'hour') : ''
        if (a > 0 && b > 0) {
          const s = a + b
          const trade = s >= 60 ? ` ${s} minutes is ${durationText(s)}, so the trip takes ${durationText(d)}.` : ''
          work.push(side(`Add the jumps: ${hours ? `${hours}, and ` : ''}${a} + ${b} = ${s} minutes.${trade}`, durationText(d)))
        } else work.push(side(`Add the jumps: ${hours} and ${many(a || b, 'minute')}.`, durationText(d)))
      }
    }
  } else {
    const twelve = end >= 780 && start < 780
    const eh = twelve ? Math.floor(end / 60) : clockAt(end).h, sh = clockAt(start).h, em = end % 60, sm = start % 60
    const pad = (n: number): string => String(n).padStart(2, '0')
    if (twelve) work.push(side(`The bus arrives ${part(end)}. Add 12 to its hour, so both times count from midnight: ${eh - 12} + 12 = ${eh}.`, at(end), '=', `${eh}:${pad(em)}`))
    work.push(side(`Take the start from the end: ${eh}:${pad(em)} − ${at(start)}.`, `${eh}:${pad(em)}`, '−', at(start)))
    let [h2, m2] = [eh, em]
    if (em < sm) {
      ;[h2, m2] = [eh - 1, em + 60]
      work.push(side(`${sm} minutes cannot come out of ${em}. Trade 1 hour for 60 minutes: ${h2} hours, and ${em} + 60 = ${m2} minutes.`, `${h2}:${m2}`, '−', at(start)))
    }
    work.push(side(`Minutes: ${m2} − ${sm} = ${m2 - sm}. Hours: ${h2} − ${sh} = ${h2 - sh}.`, durationText(d)))
  }
  work[work.length - 1] = answer(work[work.length - 1])
  return { board: 'figure', skillId: 'time-elapsed', title: `From ${dayTimeText(start)} to ${dayTimeText(end)}`, steps: [...steps, ...work, { say: `The trip takes ${durationText(d)}.` }] }
}
