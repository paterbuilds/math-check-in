import type { Skill } from '../types'
import { NUMBER_SENSE_SKILLS } from './numberSense'
import { WHOLE_OPS_SKILLS } from './wholeOps'
import { FRACTION_SKILLS } from './fractions'
import { MEASUREMENT_SKILLS } from './measurement'
import { DECIMAL_SKILLS } from './decimals'
import { RATIO_PERCENT_SKILLS } from './ratiosPercent'
import { NEGATIVE_SKILLS } from './negatives'
import { EXPONENT_SKILLS } from './exponents'
import { GEOMETRY_SKILLS } from './geometry'
import { DATA_SKILLS } from './data'

export { buildGraph } from './graph'
export type { SkillGraph } from './graph'
export { STRANDS } from './strands'
export type { Strand } from './strands'

export const SKILLS: Skill[] = [...NUMBER_SENSE_SKILLS, ...WHOLE_OPS_SKILLS, ...FRACTION_SKILLS, ...MEASUREMENT_SKILLS, ...DECIMAL_SKILLS, ...RATIO_PERCENT_SKILLS, ...NEGATIVE_SKILLS, ...EXPONENT_SKILLS, ...GEOMETRY_SKILLS, ...DATA_SKILLS]
