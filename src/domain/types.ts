import type { SDec } from './signedDec'

export type Format = 'visual' | 'symbolic' | 'word' | 'spotMistake' | 'spokenToTyped' | 'writtenToSpoken'
export type ErrorType = 'fact' | 'regrouping' | 'placeValue' | 'lostTrack' | 'concept' | 'wholeNumberThinking' | 'unitConversion' | 'sign' | 'formula' | 'misread' | 'unknown'
/** Every ErrorType value, in teacher display order; the check below fails to compile if ErrorType gains a member missing here. */
export const ERROR_TYPES = ['fact', 'regrouping', 'placeValue', 'lostTrack', 'concept', 'wholeNumberThinking', 'unitConversion', 'sign', 'formula', 'misread', 'unknown'] as const satisfies readonly ErrorType[]
const allErrorTypesListed: [Exclude<ErrorType, (typeof ERROR_TYPES)[number]>] extends [never] ? true : false = true
void allErrorTypesListed
export type Op = '+' | '-' | '×' | '÷'
export type StrandId = 'numberSense' | 'wholeOps' | 'fractions' | 'measurement' | 'decimals' | 'ratiosPercent' | 'negatives' | 'exponents' | 'geometry' | 'data'

/** Non-negative; den >= 1. A whole number n is { whole: n, num: 0, den: 1 }. */
export interface Frac { whole: number; num: number; den: number }

/** A decimal: the value is units / 10^places. units is a non-negative safe integer; places is 0–6. */
export interface Dec { units: number; places: number }

export interface LadderRung { id: string; label: string; digitsA: number; digitsB: number }

export interface Skill {
  id: string
  strand: StrandId
  name: string
  prereqs: string[]
  formats: Format[]
  calculator: boolean
  ladder?: LadderRung[]
  factOp?: '+' | '-' | '×' | '÷'
  /** Ruling R1: skill is checked by the teacher, not measured (formats is empty). */
  teacherCheckOnly?: boolean
  /** Stage 5: items of this skill offer the GED formula sheet. */
  formulaSheet?: true
  /**
   * Ruling F10 (U5-1): the student calculator has a key that does this skill's whole operation (sqrt: √). A mastered
   * calculator-on skill then shows nothing about this prerequisite, so it does not make it assumed (analysis.ts).
   * Skill-map data only: it never reaches the profile or backups.
   */
  calculatorKey?: '√'
}

export interface Choice { id: string; label: string; error?: ErrorType }

export type Answer =
  /** value may be negative (Stage 4 signed items only). */
  | { kind: 'number'; value: number; keepLeadingZeros?: false }
  | { kind: 'digits'; value: string }
  | { kind: 'choice'; choiceId: string }
  | { kind: 'fraction'; value: Frac; mustSimplify?: true; form?: 'mixed' | 'improper' }
  /** cents stays non-negative; negative marks a value below zero (Stage 4 signed items only). */
  | { kind: 'money'; cents: number; negative?: true }
  | { kind: 'time'; hours: number; minutes: number; mode: 'clock' | 'duration' }
  /**
   * The value is units / 10^places (a Dec, inline). percent: the answer is the percent number (12.5 for 12.5%).
   * negative: the value is below zero (Stage 4 signed items only; units stays non-negative).
   * alsoAccept: Stage 5 (spec §11): other exact values also graded correct (additive; grading lives in answers.ts).
   */
  | { kind: 'decimal'; units: number; places: number; percent?: true; negative?: true; alsoAccept?: Dec[] }

export type VisualSpec =
  | { kind: 'baseTen'; hundreds: number; tens: number; ones: number }
  | { kind: 'numberLine'; min: number; max: number; marks: number[] }
  | { kind: 'worked'; lines: string[] }
  | { kind: 'array'; rows: number; cols: number }
  | { kind: 'dots'; groups: number[]; crossed?: number }
  | { kind: 'fractionBar'; parts: number; shaded: number; bars?: number }
  | { kind: 'fractionCircle'; parts: number; shaded: number; circles?: number }
  /** mark = tick index from 0. */
  | { kind: 'fractionLine'; max: 1 | 2 | 3; parts: number; mark: number }
  | { kind: 'clock'; hours: number; minutes: number }
  /** mark = tick index from 0 (0 < mark < units × ticksPerUnit). */
  | { kind: 'ruler'; unit: 'in' | 'cm'; units: number; ticksPerUnit: 2 | 4 | 8 | 10; mark: number }
  /**
   * value is on a tick: (value − min) / step is whole. unit '' = an unlabelled dial (units-choose asks for the unit).
   * unit 'tank' = a gas gauge from 0 (E) to 1 (F) in steps of 1/4 or 1/8 (exact in floating point), labelled E, 1/2, F.
   */
  | { kind: 'gauge'; label: string; min: number; max: number; step: number; labelEvery: number; value: number; unit: string }
  /** level = tick index from the bottom (0 < level < cups × ticksPerCup); the water is level / ticksPerCup cups. */
  | { kind: 'measuringCup'; cups: number; ticksPerCup: 2 | 3 | 4; level: number }
  /** Values in cents. */
  | { kind: 'money'; bills: number[]; coins: number[] }
  /** A 10×10 grid with `shaded` cells; grids > 1 for values over 1 (shaded counts across all the grids). */
  | { kind: 'grid100'; shaded: number; grids?: number }
  /** A number line from min to max in `ticks` equal steps; mark = tick index from 0. */
  | { kind: 'decimalLine'; min: Dec; max: Dec; ticks: number; mark: number }
  /** Two labelled rows of numbers; null is the blank cell, shown as ?. */
  | { kind: 'ratioTable'; rows: [{ label: string; values: (number | null)[] }, { label: string; values: (number | null)[] }] }
  /** A 0%–100% bar over a 0-to-total bar, in `parts` equal parts with `shaded` of them shaded; money: the total is dollars. */
  | { kind: 'percentBar'; parts: 2 | 4 | 5 | 10; shaded: number; total: number; money: boolean }
  /** A vertical thermometer scale; value is on a tick ((value − min) / step is whole). Values may be negative. */
  | { kind: 'thermometer'; unit: 'F' | 'C'; min: number; max: number; step: number; labelEvery: number; value: number }
  /** A side × side square of tiles (a cube of side³ when cube). */
  | { kind: 'tileSquare'; side: number; cube?: true }
  // Stage 5 (spec §8.6). Data pictures, drawn by visuals/data.tsx; labels are display text.
  /** A table: a header row (`columns`, including the label column) over up to 6 rows × 5 columns. */
  | { kind: 'dataTable'; title?: string; columns: string[]; rows: string[][] }
  /** Bars from 0 to `max`, gridlines every `step`; vertical unless `horizontal`. */
  | { kind: 'barGraph'; title: string; valueLabel: string; categories: string[]; values: number[]; max: number; step: number; horizontal?: true }
  /** One or two lines over the categories, on a value axis from `min` to `max` with gridlines every `step`. */
  | { kind: 'lineGraph'; title: string; valueLabel: string; categories: string[]; series: { label: string; values: number[] }[]; min: number; max: number; step: number }
  /**
   * Slices whose percents sum to 100; `total` is the whole the percents are of, when shown. show 'fraction' labels each
   * slice with its percent as a simplified fraction (25 -> 1/4) instead of the percent (default 'percent'); a fraction
   * pie's percents must each make an exact simple fraction (25, 50, 12.5, 20, 40 …, never 33).
   */
  | { kind: 'pieChart'; title: string; slices: { label: string; percent: number }[]; total?: { value: number; unit: string }; show?: 'percent' | 'fraction' }
  /** A number line from min to max with a stacked dot for each value (≤ 20 values, whole numbers). */
  | { kind: 'dotPlot'; label: string; min: number; max: number; values: number[] }
  // Stage 5 geometry pictures, drawn by visuals/geometry.tsx. Labels are display text: a value with its unit, or "?".
  /** A flat shape with labelled sides; see Shape2d for the label keys each shape uses. */
  | { kind: 'shape2d'; shape: Shape2d; labels: Partial<Record<Shape2dLabel, string>>; notToScale?: true }
  /** A circle with its radius or diameter drawn and labelled; optionally a half or quarter circle. */
  | { kind: 'circle'; show: 'radius' | 'diameter'; label: string; part?: 'half' | 'quarter' }
  /** A solid in oblique view with its dimensions labelled. */
  | { kind: 'solid'; solid: 'box' | 'cylinder' | 'cone' | 'pyramid' | 'sphere'; labels: Partial<Record<'length' | 'width' | 'height' | 'radius' | 'diameter' | 'slant', string>>; notToScale?: true }
  /** cols × rows unit squares, or unit cubes stacked `layers` high when layers is set. */
  | { kind: 'unitGrid'; cols: number; rows: number; layers?: number }

/**
 * Label keys per shape (SHAPE2D_LABEL_KEYS lists them):
 * - rectangle and square: `width`, `height`;
 * - triangle: `base`, `height`, optional `side`/`slant` (the two other sides);
 * - rightTriangle: `legA`, `legB`, `hyp`;
 * - parallelogram: `base`, `height`, `slant`;
 * - trapezoid: `top`, `bottom`, `height`, optional `side` (left leg) and `slant` (right leg);
 * - lShape: `a`…`f`, clockwise from the top edge;
 * - houseShape (a rectangle with a triangle on top): `width`, `height`, plus `slant` for the roof's height;
 * - rectangleWithHole (a yard with a patio cut out): outer `width`, `height`; the hole's width `a` and height `b`.
 */
export type Shape2d = 'rectangle' | 'square' | 'triangle' | 'rightTriangle' | 'parallelogram' | 'trapezoid' | 'lShape' | 'houseShape' | 'rectangleWithHole'
export type Shape2dLabel = 'width' | 'height' | 'base' | 'side' | 'slant' | 'top' | 'bottom' | 'legA' | 'legB' | 'hyp' | 'a' | 'b' | 'c' | 'd' | 'e' | 'f'

/** The label keys each shape may use (see Shape2d). Templates are tested against it. */
export const SHAPE2D_LABEL_KEYS: Record<Shape2d, readonly Shape2dLabel[]> = {
  rectangle: ['width', 'height'],
  square: ['width', 'height'],
  triangle: ['base', 'height', 'side', 'slant'],
  rightTriangle: ['legA', 'legB', 'hyp'],
  parallelogram: ['base', 'height', 'slant'],
  trapezoid: ['top', 'bottom', 'height', 'side', 'slant'],
  lShape: ['a', 'b', 'c', 'd', 'e', 'f'],
  houseShape: ['width', 'height', 'slant'],
  rectangleWithHole: ['width', 'height', 'a', 'b'],
}

/** Ruling P3: the pictures drawn by visuals/data.tsx and by visuals/geometry.tsx. */
export type DataVisual = Extract<VisualSpec, { kind: 'dataTable' | 'barGraph' | 'lineGraph' | 'pieChart' | 'dotPlot' }>
export type GeometryVisual = Extract<VisualSpec, { kind: 'shape2d' | 'circle' | 'solid' | 'unitGrid' }>

/** The kind of percent application in a pct-applications item. */
export type PctAppKind = 'discount' | 'tax' | 'tip' | 'interest'

/** See Item.ratioPctOperands. Percents are the percent number (12.5 for 12.5%); money is dollars as written ($4.50 -> 4.50). */
export type RatioPctOperands =
  /** a : b = c : ? (a proportion, or a ratio table's blank worked from its first column). */
  | { kind: 'proportion'; a: Dec; b: Dec; c: Dec }
  /** Two parts in the ratio part : other; the answer is part ÷ (part + other) as a fraction. */
  | { kind: 'partWhole'; part: number; other: number }
  /** A unit rate: total ÷ amount (decOperands carries the same division). */
  | { kind: 'rate'; total: Dec; amount: Dec }
  /** The percent shaded in a picture of `parts` equal parts (100: a 100-grid). */
  | { kind: 'shaded'; parts: number; shaded: number }
  /** k out of 100 as a percent. */
  | { kind: 'outOf100'; k: number }
  /** The percent for an everyday amount (half = 50). */
  | { kind: 'benchmark'; pct: number }
  /** p% as a decimal; a decimal (p ÷ 100) as the percent p; p% as a fraction. */
  | { kind: 'toDec' | 'toPct' | 'toFrac'; p: Dec }
  /** num/den as a percent. */
  | { kind: 'fracToPct'; num: number; den: number }
  /** p% of whole. */
  | { kind: 'pctOf'; p: Dec; whole: Dec }
  /** What percent of whole is part. */
  | { kind: 'findPct'; part: Dec; whole: Dec }
  /** p% of a number is part; the number. */
  | { kind: 'findWhole'; p: Dec; part: Dec }
  /** A discount, sales tax, tip or simple interest (years: 1 unless interest); total: the price after it is asked. */
  | { kind: 'apply'; app: PctAppKind; rate: Dec; price: Dec; years: number; total: boolean }
  /** The percent change from one amount to another. */
  | { kind: 'changePct'; from: Dec; to: Dec }
  /** An amount after it goes up or down p%. */
  | { kind: 'changeNew'; from: Dec; p: Dec; up: boolean }

export interface Item {
  id: string
  skillId: string
  rungId?: string
  factKey?: string
  format: Format
  prompt: string
  speak: string
  answer: Answer
  choices?: Choice[]
  visual?: VisualSpec
  /**
   * Single-operation computation items: the two operands and the operation (used to classify typed errors). Also making
   * change (paid − price, in cents) and elapsed time (start + duration, end − duration or end − start, in minutes).
   */
  operands?: { a: number; b: number; op: Op }
  /** Single-operation fraction items (used to classify typed errors). Also unit conversions: amount × or ÷ the factor. */
  fracOperands?: { a: Frac; b: Frac; op: Op }
  /** Single-operation decimal items (used to classify typed errors). */
  decOperands?: { a: Dec; b: Dec; op: Op }
  /**
   * Ratio and percent items (Stage 3 Part B): the numbers a typed wrong answer is matched against, through the same
   * tagged builders that make the item's wrong choices (spec §10). Optional: items saved without it classify by the
   * generic decimal, money and fraction rules.
   */
  ratioPctOperands?: RatioPctOperands
  /**
   * Stage 4 (spec §8.1): the answer may be negative. Typed answers take one leading sign ("-" or "−"), are graded with
   * the signed parsers and sent in signed canonical form. Items without it parse and grade exactly as in Stage 3.
   */
  signed?: true
  /** Single-operation signed items (Negatives strand; used to classify typed errors). */
  signedOperands?: { a: SDec; b: SDec; op: Op }
  /**
   * Exponent items (used to classify typed errors): a power base^exp, or scientific notation mantissa × 10^exp. An
   * order-of-operations story (Stage 4 Task 10) also keeps its expression as written ("5 × 6² + 40"), which its prompt
   * does not show; symbolic items are read from the prompt.
   */
  expOperands?: { base: number; exp: number; expr?: string } | { mantissa: Dec; exp: number }
  /**
   * Stage 4 (spec §8.2): decimal places the pad takes, when not the kind's fixed limit. Small-number scientific-notation
   * items set 6 (fixed for the skill, never taken from the answer). Items without it use 3 for decimals as before.
   */
  padPlaces?: 6
  /** Geometry items: the figure, what is asked and its dimensions (numbers as given). Vocabulary owned by errors/geometry.ts. */
  geoOperands?: { figure: string; ask: string; dims: Record<string, number> }
  /** Data items: what is asked and the values it reads (table cells, bar values, the list). Vocabulary owned by errors/data.ts. */
  dataOperands?: { ask: string; values: number[]; labels?: string[] }
  seed: number
  templateId: string
}

export interface Response {
  id: string
  itemId: string
  item: Item
  given: string | null
  idk: boolean
  correct: boolean
  error?: ErrorType
  /** Correct, but the fraction was not in simplest form (or improper where mixed is usual). */
  note?: 'unsimplified'
  ms: number
  at: number
  sessionId: string
  context: 'diagnostic' | 'recheck' | 'spotCheck'
}

/** Ruling R2: defined here (Task 8) so the engine can use it; Task 10 imports it for the settings screen and storage. */
export interface StudentSettings {
  readAloud: 'off' | 'button' | 'auto'
  textSize: 'normal' | 'large' | 'xl'
  font: 'default' | 'dyslexia'
  contrast: 'normal' | 'high'
  choices: 2 | 3 | 4
  sessionMinutes: number
  breakEveryMinutes: number | null
  fluencyMultiplier: number
  reducedMotion: boolean
  speechAvailable: boolean
}
