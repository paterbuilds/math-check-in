import type { Format, Skill } from '../types'

const VSW: Format[] = ['visual', 'symbolic', 'word']
const SWM: Format[] = ['symbolic', 'word', 'spotMistake']

const fr = (id: string, name: string, prereqs: string[], formats: Format[]): Skill =>
  ({ id, strand: 'fractions', name, prereqs, formats, calculator: false })

export const FRACTION_SKILLS: Skill[] = [
  fr('frac-meaning', 'What a fraction means', ['compare-order', 'div-facts'], VSW),
  fr('frac-of-amount', 'Fraction of an amount', ['frac-meaning', 'div-facts', 'mul-facts'], VSW),
  fr('frac-equivalent', 'Equivalent fractions', ['frac-meaning', 'mul-facts'], VSW),
  fr('frac-simplify', 'Simplify fractions', ['frac-equivalent', 'div-facts'], SWM),
  fr('frac-compare', 'Compare fractions', ['frac-equivalent'], VSW),
  fr('frac-add-sub-like', 'Add and subtract, same denominator', ['frac-meaning', 'add-facts', 'sub-facts'], VSW),
  fr('frac-mixed-improper', 'Mixed numbers and improper fractions', ['frac-meaning', 'mul-facts', 'div-facts'], VSW),
  fr('frac-add-sub-unlike', 'Add and subtract, different denominators', ['frac-add-sub-like', 'frac-equivalent'], SWM),
  fr('frac-add-sub-mixed', 'Add and subtract mixed numbers', ['frac-add-sub-unlike', 'frac-mixed-improper'], SWM),
  fr('frac-multiply', 'Multiply fractions', ['frac-simplify', 'mul-facts'], VSW),
  fr('frac-divide', 'Divide fractions', ['frac-multiply'], SWM),
]
