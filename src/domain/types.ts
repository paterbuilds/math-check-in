export type Format = 'visual' | 'symbolic' | 'word' | 'spotMistake' | 'spokenToTyped' | 'writtenToSpoken'
export type ErrorType = 'fact' | 'regrouping' | 'placeValue' | 'lostTrack' | 'concept' | 'wholeNumberThinking' | 'unitConversion' | 'unknown'
/** Every ErrorType value, in teacher display order; the check below fails to compile if ErrorType gains a member missing here. */
export const ERROR_TYPES = ['fact', 'regrouping', 'placeValue', 'lostTrack', 'concept', 'wholeNumberThinking', 'unitConversion', 'unknown'] as const satisfies readonly ErrorType[]
const allErrorTypesListed: [Exclude<ErrorType, (typeof ERROR_TYPES)[number]>] extends [never] ? true : false = true
void allErrorTypesListed
export type Op = '+' | '-' | '×' | '÷'
export type StrandId = 'numberSense' | 'wholeOps' | 'fractions' | 'measurement'

/** Non-negative; den >= 1. A whole number n is { whole: n, num: 0, den: 1 }. */
export interface Frac { whole: number; num: number; den: number }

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
}

export interface Choice { id: string; label: string; error?: ErrorType }

export type Answer =
  | { kind: 'number'; value: number; keepLeadingZeros?: false }
  | { kind: 'digits'; value: string }
  | { kind: 'choice'; choiceId: string }
  | { kind: 'fraction'; value: Frac; mustSimplify?: true; form?: 'mixed' | 'improper' }
  | { kind: 'money'; cents: number }
  | { kind: 'time'; hours: number; minutes: number; mode: 'clock' | 'duration' }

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
