/**
 * Learn: a worked example written out on a whiteboard, one step at a time (teacher mode only).
 * A lesson is plain data, so it works offline and every step can be tested.
 */

/**
 * Rows of a stacked sum, top to bottom: carried or regrouped digits (small), the two numbers, the answer.
 * A lesson with partials also has carry2 (small, above carry: the second row's carries), the two partial-product rows
 * part1 and part2 under the first line, and sumCarry (small, above part1: carries made adding the two rows).
 */
export type BoardRow = 'carry2' | 'carry' | 'top' | 'bottom' | 'sumCarry' | 'part1' | 'part2' | 'sum'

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
  /** The stacked board is the default; another kind of board has its own lesson type. */
  board?: undefined
  skillId: string
  /** The example as a heading: "478 + 256". */
  title: string
  /** The operation sign drawn left of the bottom number. */
  sign: string
  /** Digit columns the board needs. */
  cols: number
  /** Digits after the decimal point, for a decimal or money lesson. Its steps are read aloud through speakMath. */
  decimals?: number
  /** Multiplying by two digits: two partial-product rows, a + and a second line before the answer. */
  partials?: true
  steps: LessonStep[]
}

/**
 * Rows of a long division: the divisor left of the bracket, the quotient above it, the dividend under it, then the
 * working going down, numbered from 1 (a subtracted number, what is left, the next subtracted number, …).
 */
export type DivisionRow = 'divisor' | 'quotient' | 'dividend' | number

/**
 * One thing written on the division board. col counts from the right of the dividend (0 = its last digit); the
 * divisor's cols count from its own last digit. The quotient shares the dividend's cols, so each answer digit sits
 * above the digit it came from.
 * sub: part of a number being subtracted; the board draws the minus sign in front of the row and a line under it.
 * text '.': a decimal point after the digit in col. With strike, a line through the point already there (it has moved);
 * to is then the col of the digit the point now follows, and the board draws an arrow hopping there.
 */
export interface DivisionMark { row: DivisionRow; col: number; text: string; sub?: true; strike?: true; to?: number }

export interface DivisionStep {
  say: string
  marks: DivisionMark[]
  focusCol?: number
}

/** Long division by bring-down, written under a bracket. */
export interface DivisionLesson {
  board: 'division'
  skillId: string
  /** "824 ÷ 4" */
  title: string
  /** Digit columns under the bracket. */
  cols: number
  /** Digit columns left of the bracket. */
  divisorCols: number
  /** Set for a decimal lesson: its steps are read aloud through speakMath. */
  decimals?: number
  steps: DivisionStep[]
}

export type AnyLesson = Lesson | DivisionLesson
