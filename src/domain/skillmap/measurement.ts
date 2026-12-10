import type { Format, Skill } from '../types'

const VSW: Format[] = ['visual', 'symbolic', 'word']
const SWM: Format[] = ['symbolic', 'word', 'spotMistake']
const VWM: Format[] = ['visual', 'word', 'spotMistake']

const ms = (id: string, name: string, prereqs: string[], formats: Format[]): Skill =>
  ({ id, strand: 'measurement', name, prereqs, formats, calculator: false })

/** Spec §7.2. Cross-strand prerequisites only make a skill wait until they are known (spec §7.3). */
export const MEASUREMENT_SKILLS: Skill[] = [
  ms('time-read', 'Tell time', ['number-line'], VSW),
  ms('time-elapsed', 'Elapsed time', ['time-read', 'add-multidigit', 'sub-multidigit'], VSW),
  ms('money-count', 'Count money', ['add-multidigit', 'place-value'], VSW),
  ms('money-change', 'Make change', ['money-count', 'sub-across-zeros'], VWM),
  ms('units-choose', 'Pick a sensible unit', ['compare-order'], VSW),
  ms('units-customary', 'Customary conversions', ['units-choose', 'mul-facts', 'div-facts'], SWM),
  ms('units-metric', 'Metric conversions', ['units-choose', 'place-value'], SWM),
  ms('read-ruler', 'Read a ruler', ['frac-meaning', 'frac-simplify', 'number-line'], VWM),
  ms('read-scale-gauge', 'Read scales and gauges', ['frac-meaning', 'number-line'], ['visual', 'word', 'symbolic']),
]
