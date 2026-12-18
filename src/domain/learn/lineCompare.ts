import { num } from './numberline'
import type { NumberLineLesson, NumberLineStep } from './types'

/** The line a lesson is drawn on. */
export interface LineSpec { min: number; max: number; tick: number; labelEvery: number; decimals?: number }

/**
 * Comparing two whole numbers, or putting three in order, on a number line: put each one on the line, then read
 * them left to right. Further left is smaller. With negatives it adds the step students trip on: −7 is less than −3.
 */
export function orderOnLineLesson(nums: number[], line: LineSpec, skillId = 'compare-order'): NumberLineLesson {
  if ((nums.length !== 2 && nums.length !== 3) || new Set(nums).size !== nums.length || nums.some(n => !Number.isInteger(n) || n <= line.min || n >= line.max)) {
    throw new Error('needs two or three different whole numbers inside the line')
  }
  const two = nums.length === 2
  const sorted = [...nums].sort((a, b) => a - b)
  const list = (xs: number[]): string => (two ? `${num(xs[0])} and ${num(xs[1])}` : `${num(xs[0])}, ${num(xs[1])} and ${num(xs[2])}`)
  const gap = line.tick * line.labelEvery
  const where = (n: number): string => {
    const before = line.min + Math.floor((n - line.min) / gap) * gap
    return before === n ? `It is on the mark labelled ${num(n)}.` : `It is between ${num(before)} and ${num(before + gap)}.`
  }
  const [lo, next] = sorted
  const hi = sorted[sorted.length - 1]
  const careful: NumberLineStep[] = lo >= 0 ? [] : [{
    say: next < 0
      ? `Careful: ${num(-lo)} is more than ${num(-next)}, but ${num(lo)} is less than ${num(next)}. Further below zero means smaller.`
      : next === 0 ? 'Any negative number is less than 0.' : 'Any negative number is less than any positive number.',
  }]
  return {
    board: 'numberline', skillId, title: two ? `Compare ${list(nums)}` : `Order ${list(nums)}`, ...line,
    steps: [
      { say: `${two ? `Compare ${list(nums)}.` : `Put ${list(nums)} in order, least to greatest.`} On a number line, numbers get bigger as you go right.` },
      ...nums.map((n, i): NumberLineStep => ({ say: `${i === 0 ? 'Put' : 'Now put'} ${num(n)} on the line. ${where(n)}`, points: [{ at: n, label: num(n) }] })),
      two
        ? { say: `${num(lo)} is further left, so it is the smaller number. ${num(hi)} is further right, so it is greater.`, note: `${num(lo)} < ${num(hi)}` }
        : { say: `Read the points from left to right: ${sorted.map(n => num(n)).join(', ')}. That is least to greatest.`, note: sorted.map(n => num(n)).join(' < ') },
      ...careful,
      { say: two ? `${num(lo)} is less than ${num(hi)}.` : `From least to greatest: ${sorted.map(n => num(n)).join(', ')}.` },
    ],
  }
}
