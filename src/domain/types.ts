export type Format = 'visual' | 'symbolic' | 'word' | 'spotMistake' | 'spokenToTyped' | 'writtenToSpoken'
export type ErrorType = 'fact' | 'regrouping' | 'placeValue' | 'lostTrack' | 'concept' | 'unknown'
export type Op = '+' | '-' | '×' | '÷'
export type StrandId = 'numberSense' | 'wholeOps'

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

export type VisualSpec =
  | { kind: 'baseTen'; hundreds: number; tens: number; ones: number }
  | { kind: 'numberLine'; min: number; max: number; marks: number[] }
  | { kind: 'worked'; lines: string[] }
  | { kind: 'array'; rows: number; cols: number }
  | { kind: 'dots'; groups: number[]; crossed?: number }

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
  /** Single-operation computation items: the two operands and the operation (used to classify typed errors). */
  operands?: { a: number; b: number; op: Op }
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
