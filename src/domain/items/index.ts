import { DECIMAL_BASIC_TEMPLATES } from './decimalBasics'
import { DECIMAL_OP_TEMPLATES } from './decimalOps'
import { DECIMAL_WORD_TEMPLATES } from './decimalWords'
import { registerFacts } from './facts'
import { FRACTION_BASIC_TEMPLATES } from './fractionBasics'
import { FRACTION_OP_TEMPLATES } from './fractionOps'
import { FRACTION_WORD_TEMPLATES } from './fractionWords'
import { registerTemplates } from './generator'
import { INSTRUMENT_TEMPLATES } from './instruments'
import { MEASUREMENT_WORD_TEMPLATES } from './measurementWords'
import { MONEY_TEMPLATES } from './money'
import { registerMultidigit } from './multidigit'
import { registerNumberSense } from './numberSense'
import { registerOrderOfOps } from './orderOfOps'
import { TIME_TEMPLATES } from './time'
import { UNIT_TEMPLATES } from './units'
import { registerWordProblems } from './wordProblems'
import { RATIO_TEMPLATES } from './ratios'
import { PERCENT_TEMPLATES } from './percent'
import { RATIO_PERCENT_WORD_TEMPLATES } from './ratioPercentWords'
import { NEGATIVE_TEMPLATES } from './negatives'
import { NEGATIVE_WORD_TEMPLATES } from './negativeWords'
import { EXPONENT_TEMPLATES } from './exponents'
import { SCI_TEMPLATES } from './sciNotation'
import { EXPONENT_WORD_TEMPLATES } from './exponentWords'
import { registerGeometry } from './geometry'
import { registerData } from './data'

export { generateItem, registerTemplates, templatesFor } from './generator'
export type { ItemTemplate } from './generator'

/** Facts, multi-digit size ladders and order of operations. Idempotent. */
export function registerWholeOps(): void {
  registerFacts()
  registerMultidigit()
  registerOrderOfOps()
}

/** Every fraction template. Lives here, not in fractionCommon, to avoid an import cycle (Stage 2 Ruling R1). Idempotent. */
export function registerFractions(): void {
  registerTemplates(FRACTION_BASIC_TEMPLATES)
  registerTemplates(FRACTION_OP_TEMPLATES)
  registerTemplates(FRACTION_WORD_TEMPLATES)
}

/** Every measurement template (Stage 2 Ruling R1: lives here, like registerFractions). Idempotent. */
export function registerMeasurement(): void {
  registerTemplates(TIME_TEMPLATES)
  registerTemplates(MONEY_TEMPLATES)
  registerTemplates(UNIT_TEMPLATES)
  registerTemplates(INSTRUMENT_TEMPLATES)
  registerTemplates(MEASUREMENT_WORD_TEMPLATES)
}

/** Every decimal template (Stage 2 Ruling R1: lives here, like registerFractions). Idempotent. */
export function registerDecimals(): void {
  registerTemplates(DECIMAL_BASIC_TEMPLATES)
  registerTemplates(DECIMAL_OP_TEMPLATES)
  registerTemplates(DECIMAL_WORD_TEMPLATES)
}

/** Every ratio and percent template (Stage 2 Ruling R1: lives here, like registerFractions). Idempotent. */
export function registerRatiosPercent(): void {
  registerTemplates(RATIO_TEMPLATES)
  registerTemplates(PERCENT_TEMPLATES)
  registerTemplates(RATIO_PERCENT_WORD_TEMPLATES)
}

/** Every negative-number template (Stage 2 Ruling R1: lives here, like registerFractions). Idempotent. */
export function registerNegatives(): void {
  registerTemplates(NEGATIVE_TEMPLATES)
  registerTemplates(NEGATIVE_WORD_TEMPLATES)
}

/** Every exponent and root template (Stage 2 Ruling R1: lives here, like registerFractions). Idempotent. */
export function registerExponents(): void {
  registerTemplates(EXPONENT_TEMPLATES)
  registerTemplates(SCI_TEMPLATES)
  registerTemplates(EXPONENT_WORD_TEMPLATES)
}

/** Registers every template set. Later tasks append their register function here. Idempotent. */
export function registerAllTemplates(): void {
  registerNumberSense()
  registerWordProblems()
  registerWholeOps()
  registerFractions()
  registerMeasurement()
  registerDecimals()
  registerRatiosPercent()
  registerNegatives()
  registerExponents()
  registerGeometry()
  registerData()
}
