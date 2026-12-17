/**
 * Learn: a worked example written out on a whiteboard, one step at a time (teacher mode only).
 * A lesson is plain data, so it works offline and every step can be tested.
 */

/** Rows of a stacked sum, top to bottom: carried or regrouped digits (small), the two numbers, the answer. */
export type BoardRow = 'carry' | 'top' | 'bottom' | 'sum'

/**
 * One thing written on the board. col counts from the right: 0 = ones, 1 = tens.
 * strike: a line through what is already written at this row and col (text is then ''), for crossing out a digit.
 * A second 'carry' mark in the same col is written in front of the first: a small 2 becomes 12.
 * text '.': a decimal point after the digit in col (between col and col - 1), taking no column of its own.
 */
export interface Mark { row: BoardRow; col: number; text: string; strike?: true }

export interface LessonStep {
  /** What the step says, shown under the board and read aloud. Plain words, 40 words at most. */
  say: string
  /** What this step writes. Earlier steps' marks stay on the board. */
  marks: Mark[]
  /** The column being worked on, if any. */
  focusCol?: number
}

export interface Lesson {
  skillId: string
  /** The example as a heading: "478 + 256". */
  title: string
  /** The operation sign drawn left of the bottom number. */
  sign: string
  /** Digit columns the board needs. */
  cols: number
  /** Digits after the decimal point, for a decimal or money lesson. Its steps are read aloud through speakMath. */
  decimals?: number
  steps: LessonStep[]
}
