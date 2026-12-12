import { normalizeNumber } from '../answers'
import { NUMERIC_ASKS, dataKey, dataWrongs } from '../items/data/dataCommon'
import type { ErrorType, Item } from '../types'

/**
 * Typed wrong answers on data items (spec §10), matched against the same tagged wrongs that make the item's wrong choices
 * (dataWrongs: a neighbouring row, column, bar, point or slice, a gridline either side, gridlines counted as units, the sum
 * for a difference or the difference for a total, a wrong pair, a slice's percent read as its amount, a neighbouring pair
 * of points or the biggest value for the biggest rise or drop). null: not one this file recognises, so classifyError goes on
 * to the generic rules.
 */
export function classifyData(item: Item, given: string): ErrorType | null {
  const ops = item.dataOperands
  if (!ops || item.answer.kind !== 'number' || !NUMERIC_ASKS.includes(ops.ask)) return null
  const g = normalizeNumber(given)
  if (g === null || g === dataKey(ops.ask, ops.values)) return null
  return dataWrongs(item).find(w => w.value === g)?.error ?? null
}
