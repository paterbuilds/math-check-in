/**
 * Learn: a worked example written out on a whiteboard, one step at a time (teacher mode only).
 * A lesson is plain data, so it works offline and every step can be tested.
 */

import type { VisualSpec } from '../types'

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

/**
 * One piece of a line of working: a number, a sign, a parenthesis or a space. A line is its spans written one after
 * the other, so the writer puts the spaces in.
 * sup: a power, written small and raised (text '3', sup '4' is 3 to the power 4; sup '-4' is a negative power).
 * fresh: just worked out. Drawn bold as well as coloured, so colour is never the only cue.
 * num and den: a fraction, num written over den with a bar between. text is then the whole number in front of it
 * ('' for none), so a mixed number is one span. Both are strings, so a top can be a piece of working ("2 × 5").
 */
export interface Span { text: string; sup?: string; fresh?: true; num?: string; den?: string }

/**
 * A bar cut into equal parts, drawn above the lines of working. The first `shaded` parts are filled. striped: that
 * many parts after the shaded ones, drawn with stripes (parts being added). crossed: that many of the last shaded
 * parts, with a cross over each (parts being taken away). Shape and pattern tell them apart, never colour alone.
 * cells: a number written in each part, from the left. over: what the whole bar stands for, written over a bracket.
 * label: a fraction or number written beside the bar. narrow: a short bar; narrow bars sit side by side in one row
 * (the wholes of a mixed number), where the others go one under the other.
 */
export interface FracBar { parts: number; shaded: number; striped?: number; crossed?: number; cells?: string[]; over?: string; label?: Span; narrow?: true }

/**
 * A row of digits with the decimal point moving along it, drawn in place of a line: the old point crossed out, an
 * arrow hopping one place at a time, and the new point. from and to count the digits left of the point (0: in front
 * of the first digit; digits.length: after the last). zeros: the first and last digit (from 0) that are 0s written in
 * to fill empty places; they are drawn bold.
 */
export interface Hops { digits: string; from: number; to: number; zeros?: [number, number] }

export interface LinesStep {
  say: string
  /** The line this step writes under the last one. The board draws "=" in front of every line after the first. */
  line?: Span[]
  /** The spans (first to last, counting from 0) of the line above that this step works on: the board underlines them. */
  under?: [number, number]
  /** A side line of working that is not equal to the line above ("6 × 7 = 42"): drawn with no "=" in front. */
  note?: true
  /** A row of digits with the point hopping, in place of a line. */
  hops?: Hops
  /** The bar picture as it now stands, one bar under the other; it takes the place of the last one. */
  bars?: FracBar[]
}

/** Working written one line per step, each line under the last: order of operations, powers, signs. */
export interface LinesLesson {
  board: 'lines'
  skillId: string
  /** The problem as a heading: "18 − 2 × (4 + 3)". */
  title: string
  steps: LinesStep[]
}

/**
 * A dot on the number line. label: the number written by it. answer: the number the lesson was looking for, drawn
 * larger with a ring as well as coloured. A later point at the same place replaces the earlier one (to give it a label).
 */
export interface LinePoint { at: number; label?: string; answer?: true }

/** An arrow hopping along the line from one number to another, with a count or a size written on it. */
export interface LineHop { from: number; to: number; label?: string }

/**
 * Numbers written one under the other above the line, lined up cell by cell (one character a cell, so the points
 * line up). A fresh cell is a 0 written in. box: the cell column being compared, drawn with a box round it.
 * caption: a few words beside the box.
 */
export interface LineStack { rows: Span[][]; box?: number; caption?: string }

export interface NumberLineStep {
  say: string
  /** Points this step puts on the line. Earlier points stay. */
  points?: LinePoint[]
  /** Hops this step draws. Earlier hops stay. */
  hops?: LineHop[]
  /** A dashed upright mark with a word over it (the halfway mark). */
  mark?: { at: number; label: string }
  /** A bracket under the line from one number to another with its length written under it. */
  bracket?: { from: number; to: number; label: string }
  /** A line of text above the number line; a new note takes the place of the last one. */
  note?: string
  /** Numbers lined up above the line; a new stack takes the place of the last one. */
  stack?: LineStack
}

/** A number line with ticks and labels, on which the steps put points, hops, a halfway mark or a bracket. */
export interface NumberLineLesson {
  board: 'numberline'
  skillId: string
  title: string
  min: number
  max: number
  /** The gap between two marks next to each other. */
  tick: number
  /** Every nth mark, counting from min, is longer and has its number under it. */
  labelEvery: number
  /** Decimal places the labels are written with; left out, a label is written as short as it can be. */
  decimals?: number
  /**
   * An open line, the kind drawn for counting up: no marks or numbers of its own, and the places the steps use are
   * spread evenly in order, not to scale, so a jump of 2 and a jump of 500 can both be seen. min, max and tick are
   * then only the two ends.
   */
  open?: true
  steps: NumberLineStep[]
}

/**
 * A counter in a dot picture. dot: filled (the first number). ring: hollow (the second number), so the two are told
 * apart by shape as well as colour. gap: the dashed place a counter moved away from. cross: a counter crossed out.
 */
export type Counter = 'dot' | 'ring' | 'gap' | 'cross'

/** One block of counters, filled row by row. */
export interface DotBlock {
  /** Counters in a row. */
  cols: number
  cells: Counter[]
  /** A ten frame: a box of 2 rows of 5 places drawn round the counters (cols is then 5). */
  frame?: true
  /** A plain box round the block (a group being shared into). */
  outline?: true
  /** A word or number under the block. */
  caption?: string
  /** A number written at the end of each row: the count so far. */
  rowEnds?: string[]
  /** Number the rows in front: 1, 2, 3. */
  rowNumbers?: true
  /** A number under each counter of a one-row block (counting on). */
  counts?: string[]
  /** A gap after this many columns: the rows are split in two parts. */
  split?: number
}

/** The dot picture at one step. arrow: counters moving from one block to another (block numbers from 0), with a count. */
export interface ChartDots { blocks: DotBlock[]; arrow?: { from: number; to: number; label: string } }

export interface ChartStep {
  say: string
  /** Digits this step writes into chart columns (col counts from the left, from 0). zero: a 0 written in to hold a place, drawn underlined. Earlier digits stay. */
  digits?: { col: number; text: string; zero?: true }[]
  /** From this step on the group headings are shown over the chart. */
  groups?: true
  /** A box round these chart columns (first to last), on this step only. */
  box?: [number, number]
  /** Words written under a group of columns. Earlier words stay. */
  words?: { cols: [number, number]; text: string }[]
  /** The dot picture as it now stands; it takes the place of the last one. */
  dots?: ChartDots
  /** A square cut into 100 small squares with this many shaded, column by column. */
  grid?: number
  /** One line under the chart or the picture; a new note takes the place of the last one. */
  note?: string
}

/**
 * A place value chart (columns, with the digits written in) or a picture of counters (ten frames, rows, groups) or a
 * hundred grid. A lesson with columns draws the chart; one without draws its steps' dots or grid.
 */
export interface ChartLesson {
  board: 'chart'
  skillId: string
  title: string
  /** Column names of the place value chart, left to right. */
  columns?: string[]
  /** Group headings over the columns: "Thousands" over cols 0 to 1. */
  groups?: { name: string; cols: [number, number] }[]
  /** The decimal point sits in front of this column. */
  point?: number
  steps: ChartStep[]
}

/** A line of working, as on the lines board, that may also put up the question's own picture. */
export interface FigureStep extends LinesStep {
  /** The question's picture (a clock, money, a ruler, a gauge) as it now stands; it takes the place of the last one. */
  figure?: VisualSpec
}

/** The question's own picture beside lines of working: reading a clock, counting money, reading a ruler or a dial. */
export interface FigureLesson {
  board: 'figure'
  skillId: string
  title: string
  steps: FigureStep[]
}

export type AnyLesson = Lesson | DivisionLesson | LinesLesson | NumberLineLesson | ChartLesson | FigureLesson
