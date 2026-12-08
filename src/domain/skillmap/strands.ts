import type { StrandId } from '../types'

export interface Strand { id: StrandId; name: string; color: string; order: number; entrySkillId: string }

export const STRANDS: Strand[] = [
  { id: 'numberSense', name: 'Number sense', color: '#378ADD', order: 1, entrySkillId: 'place-value' },
  { id: 'wholeOps', name: 'Whole-number operations', color: '#7F77DD', order: 2, entrySkillId: 'mul-facts' },
]
