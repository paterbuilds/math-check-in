import type { ErrorType, Item } from '../types'

/**
 * Typed wrong answers on data items (spec §10), matched against the item's dataOperands. null: not one this file
 * recognises, so classifyError goes on to the generic rules. A stub until the Data part fills it.
 */
export function classifyData(_item: Item, _given: string): ErrorType | null {
  return null
}
