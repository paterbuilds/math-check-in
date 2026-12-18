import { clockText, timeWords } from '../items/time'
import { row } from './lines'
import type { FigureLesson, FigureStep } from './types'

const next = (h: number): number => (h % 12) + 1

/**
 * Reading a clock (`time-read`): the hour from the short hand (the number it has passed), then the minutes from the
 * long hand, counted by 5s from the 12 and on by ones, then the time written with a colon. words: also says how many
 * minutes are left to the next hour ("quarter to 3"); only for times after half past.
 */
export function readClockLesson(h: number, m: number, words = false): FigureLesson {
  if (words && m <= 30) throw new Error('the words step is for times after half past')
  const n = Math.floor(m / 5), extra = m % 5
  const fives = Array.from({ length: n }, (_, i) => (i + 1) * 5).join(', ')
  const time = clockText({ h, m })
  const hour: FigureStep = m === 0
    ? { say: `The short hand points at the ${h}. So the hour is ${h}.`, line: row('Hour:', String(h)), note: true }
    : { say: `The short hand is past the ${h} but not yet at the ${next(h)}. So the hour is still ${h}.`, line: row('Hour:', String(h)), note: true }
  const minutes: FigureStep = m === 0
    ? { say: 'The long hand points at the 12. That means 0 minutes past the hour.', line: row('Minutes:', '0'), note: true }
    : n === 0
      ? { say: `The long hand is ${extra} small ${extra === 1 ? 'mark' : 'marks'} past the 12. So it is ${m} ${m === 1 ? 'minute' : 'minutes'} past the hour.`, line: row('Minutes:', String(m)), note: true }
      : extra === 0
        ? { say: `The long hand points at the ${n}. Count by 5s from the 12 to the ${n}: ${fives}.`, line: row('Minutes:', String(n), '×', '5', '=', String(m)), note: true }
        : {
          say: `The long hand is ${extra} small ${extra === 1 ? 'mark' : 'marks'} past the ${n}. Count by 5s to the ${n}: ${fives}. Then count on ${extra} more: ${Array.from({ length: extra }, (_, i) => n * 5 + i + 1).join(', ')}.`,
          line: row('Minutes:', String(n * 5), '+', String(extra), '=', String(m)), note: true,
        }
  const write: FigureStep = {
    say: m < 10 ? `Write the hour, then a colon, then the minutes as 2 digits: ${String(m).padStart(2, '0')}.` : 'Write the hour, then a colon, then the minutes.',
    line: [{ text: time, fresh: true }], note: true,
  }
  const togo = 60 - m
  const wordSteps: FigureStep[] = words
    ? [
      { say: `There are 60 minutes in an hour. 60 − ${m} = ${togo}, so there are ${togo} minutes to go before ${next(h)}.`, line: row('60', '−', String(m), '=', String(togo)), note: true },
      { say: `${togo === 15 ? '15 minutes is a quarter of an hour. ' : ''}So ${time} is ${timeWords({ h, m })}.`, line: [{ text: timeWords({ h, m }), fresh: true }], note: true },
    ]
    : []
  return {
    board: 'figure', skillId: 'time-read', title: 'What time does the clock show?',
    steps: [
      { say: 'What time does the clock show? The short hand shows the hour. The long hand shows the minutes.', figure: { kind: 'clock', hours: h, minutes: m } },
      hour, minutes, write,
      ...wordSteps,
      { say: words ? `The clock shows ${time}, or ${timeWords({ h, m })}.` : `The clock shows ${time}. You can also say ${timeWords({ h, m })}.` },
    ],
  }
}
