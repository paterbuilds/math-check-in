import type { Format, Skill } from '../types'

const VSM: Format[] = ['visual', 'symbolic', 'spotMistake']
const SWM: Format[] = ['symbolic', 'word', 'spotMistake']
const VSW: Format[] = ['visual', 'symbolic', 'word']

const ex = (id: string, name: string, prereqs: string[], formats: Format[]): Skill =>
  ({ id, strand: 'exponents', name, prereqs, formats, calculator: false })

/** Stage 4 design §7.2. Cross-strand prerequisites only make a skill wait until they are known. */
export const EXPONENT_SKILLS: Skill[] = [
  ex('exp-meaning', 'What a power means', ['mul-facts'], VSM),
  ex('exp-evaluate', 'Work out powers', ['exp-meaning', 'mul-multidigit'], SWM),
  // Ruling F10: the calculator's √ key does a square root, so a calculator-on skill (pythagorean) does not make sqrt assumed.
  { ...ex('sqrt', 'Square roots', ['exp-evaluate'], VSW), calculatorKey: '√' },
  ex('exp-order-of-ops', 'Order of operations with powers', ['exp-evaluate', 'order-of-ops'], SWM),
  ex('sci-notation', 'Scientific notation', ['exp-evaluate', 'dec-multiply', 'neg-meaning'], SWM),
]
