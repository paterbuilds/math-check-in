import type { Format, Skill } from '../types'

const VSW: Format[] = ['visual', 'symbolic', 'word']
const SWM: Format[] = ['symbolic', 'word', 'spotMistake']

const dc = (id: string, name: string, prereqs: string[], formats: Format[]): Skill =>
  ({ id, strand: 'decimals', name, prereqs, formats, calculator: false })

/** Stage 3 design §7.1. Cross-strand prerequisites only make a skill wait until they are known. */
export const DECIMAL_SKILLS: Skill[] = [
  dc('dec-meaning', 'What a decimal means', ['place-value', 'frac-meaning'], VSW),
  dc('dec-compare', 'Compare and order decimals', ['dec-meaning', 'compare-order'], VSW),
  dc('dec-round', 'Round decimals', ['dec-meaning', 'rounding'], SWM),
  dc('dec-add-sub', 'Add and subtract decimals', ['dec-meaning', 'add-multidigit', 'sub-multidigit', 'money-count'], SWM),
  dc('dec-multiply', 'Multiply decimals', ['dec-meaning', 'mul-multidigit'], SWM),
  dc('dec-divide', 'Divide decimals', ['dec-multiply', 'div-long'], SWM),
  dc('dec-frac-convert', 'Fraction and decimal', ['dec-meaning', 'frac-simplify'], VSW),
]
