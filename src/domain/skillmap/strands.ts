import type { StrandId } from '../types'

export interface Strand { id: StrandId; name: string; color: string; order: number; entrySkillIds: string[] }

export const STRANDS: Strand[] = [
  { id: 'numberSense', name: 'Number sense', color: '#378ADD', order: 1, entrySkillIds: ['place-value'] },
  { id: 'wholeOps', name: 'Whole-number operations', color: '#7F77DD', order: 2, entrySkillIds: ['mul-facts'] },
  { id: 'fractions', name: 'Fractions', color: '#1D9E75', order: 3, entrySkillIds: ['frac-equivalent'] },
  { id: 'measurement', name: 'Measurement', color: '#D85A30', order: 4, entrySkillIds: ['time-elapsed', 'money-change', 'units-customary', 'read-scale-gauge'] },
  { id: 'decimals', name: 'Decimals', color: '#C9A227', order: 5, entrySkillIds: ['dec-add-sub'] },
  { id: 'ratiosPercent', name: 'Ratios and percent', color: '#D4537E', order: 6, entrySkillIds: ['proportion', 'pct-of-number'] },
  { id: 'negatives', name: 'Negative numbers', color: '#3CB4C8', order: 7, entrySkillIds: ['neg-add'] },
  { id: 'exponents', name: 'Exponents and roots', color: '#8FAA3C', order: 8, entrySkillIds: ['exp-evaluate'] },
]
