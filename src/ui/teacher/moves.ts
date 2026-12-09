import type { Zone } from '../../domain/profile/derive'
import type { Profile } from '../../storage/db'

/** 'auto' hands the skill back to the program: no manual zone, not teacher-placed. */
export type MoveTarget = Zone | 'auto'

/**
 * A teacher move. Ready to start next → Learning now is the normal path (spec §9.7): the skill joins learningNow only.
 * Every other move is a manual change and is recorded in manualZones (which wins over everything, Ruling R18).
 */
export function moveSkill(p: Profile, id: string, from: Zone, to: MoveTarget): Profile {
  const { [id]: _old, ...rest } = p.manualZones
  const without = p.learningNow.filter(x => x !== id)
  if (to === 'auto') return { ...p, manualZones: rest, learningNow: without }
  if (to === 'learningNow' && from === 'readyNext' && !(id in p.manualZones)) return { ...p, learningNow: [...without, id] }
  return { ...p, manualZones: { ...rest, [id]: to }, learningNow: to === 'learningNow' ? [...without, id] : without }
}
