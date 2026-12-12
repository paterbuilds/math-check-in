import type { Format, Skill } from '../types'

const VSW: Format[] = ['visual', 'symbolic', 'word']
const SWM: Format[] = ['symbolic', 'word', 'spotMistake']

const ng = (id: string, name: string, prereqs: string[], formats: Format[]): Skill =>
  ({ id, strand: 'negatives', name, prereqs, formats, calculator: false })

/** Stage 4 design §7.1. Cross-strand prerequisites only make a skill wait until they are known. */
export const NEGATIVE_SKILLS: Skill[] = [
  ng('neg-meaning', 'What a negative number means', ['number-line'], VSW),
  ng('neg-compare', 'Compare and order negative numbers', ['neg-meaning', 'compare-order'], VSW),
  ng('abs-value', 'Absolute value and distance', ['neg-meaning'], VSW),
  ng('neg-add', 'Add with negative numbers', ['neg-meaning', 'add-multidigit', 'sub-multidigit'], SWM),
  ng('neg-subtract', 'Subtract with negative numbers', ['neg-add'], SWM),
  ng('neg-dec-add-sub', 'Add and subtract signed decimals and money', ['neg-subtract', 'dec-add-sub'], SWM),
  ng('neg-mul-div', 'Multiply and divide with negative numbers', ['neg-meaning', 'mul-facts', 'div-facts'], SWM),
]
