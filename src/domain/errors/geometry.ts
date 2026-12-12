import type { ErrorType, Item } from '../types'

/**
 * Typed wrong answers on geometry items (spec §10), matched against the item's geoOperands. null: not one this file
 * recognises, so classifyError goes on to the generic rules. A stub until the Geometry part fills it.
 */
export function classifyGeometry(_item: Item, _given: string): ErrorType | null {
  return null
}
