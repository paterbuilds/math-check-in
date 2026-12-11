import type { Format, Skill } from '../types'

const VSW: Format[] = ['visual', 'symbolic', 'word']
const SWM: Format[] = ['symbolic', 'word', 'spotMistake']
/** Word first: these skills are about setting up a real-life problem (spec §7.2). */
const WSM: Format[] = ['word', 'symbolic', 'spotMistake']

const rp = (id: string, name: string, prereqs: string[], formats: Format[], calculator = false): Skill =>
  ({ id, strand: 'ratiosPercent', name, prereqs, formats, calculator })

/**
 * Stage 3 design §7.2. Cross-strand prerequisites only make a skill wait until they are known. The calculator is on only
 * for pct-applications and pct-change, where the real GED allows one and the skill is setting up the problem.
 */
export const RATIO_PERCENT_SKILLS: Skill[] = [
  rp('ratio-meaning', 'Ratios', ['frac-equivalent'], VSW),
  rp('unit-rate', 'Rates and unit price', ['ratio-meaning', 'dec-divide'], SWM),
  rp('proportion', 'Proportions', ['ratio-meaning', 'mul-multidigit', 'div-facts'], SWM),
  rp('pct-meaning', 'What a percent means', ['dec-meaning'], VSW),
  rp('pct-convert', 'Percent, decimal and fraction', ['pct-meaning', 'dec-frac-convert'], SWM),
  rp('pct-of-number', 'Percent of a number', ['pct-convert', 'dec-multiply'], VSW),
  rp('pct-find', 'Find the percent or the whole', ['pct-of-number', 'dec-divide'], SWM),
  rp('pct-applications', 'Discounts, sales tax, tips and interest', ['pct-of-number', 'dec-add-sub'], WSM, true),
  rp('pct-change', 'Percent increase and decrease', ['pct-find', 'dec-add-sub'], WSM, true),
]
