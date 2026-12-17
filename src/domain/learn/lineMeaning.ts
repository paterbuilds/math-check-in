import { unitHops } from './numberline'
import type { NumberLineLesson } from './types'

/** An everyday amount below zero: how the lesson names it, asks for it and explains going left. */
const CONTEXTS = {
  temperature: {
    title: (n: number) => `${n} degrees below zero`,
    ask: (n: number) => `The temperature is ${n} degrees below zero. Write that as a number.`,
    why: 'because it is below zero', note: (n: number) => `${n} below zero = −${n}`,
  },
  money: {
    title: (n: number) => `Owing ${n} dollars`,
    ask: (n: number) => `You have no money and you owe a friend ${n} dollars. Write what you have as a number.`,
    why: 'because owing is less than nothing', note: (n: number) => `owing ${n} = −${n}`,
  },
  floors: {
    title: (n: number) => `${n} floors below ground`,
    ask: (n: number) => `A parking level is ${n} floors below ground. Write that as a number.`,
    why: 'because it is below ground', note: (n: number) => `${n} below ground = −${n}`,
  },
}

/**
 * What a negative number means: an amount below zero is counted to the left of 0 on the line and written with a
 * minus sign in front. n is the size (2 to 9), counted one hop at a time.
 */
export function negMeaningLesson(context: keyof typeof CONTEXTS, n: number): NumberLineLesson {
  if (!Number.isInteger(n) || n < 2 || n > 9) throw new Error('needs a whole number from 2 to 9')
  const c = CONTEXTS[context]
  const title = c.title(n)
  return {
    board: 'numberline', skillId: 'neg-meaning', title, min: -10, max: 10, tick: 1, labelEvery: 2,
    steps: [
      { say: c.ask(n) },
      { say: 'On a number line, 0 is in the middle. Numbers above zero are to the right. Numbers below zero are to the left.', points: [{ at: 0 }] },
      { say: `Start at 0 and count ${n} marks to the left, ${c.why}.`, hops: unitHops(0, -n), points: [{ at: -n }] },
      {
        say: `Numbers left of 0 are negative. They are written with a minus sign in front: −${n}.`,
        points: [{ at: -n, label: `−${n}`, answer: true }], note: c.note(n),
      },
      { say: `${title} is −${n}.` },
    ],
  }
}
