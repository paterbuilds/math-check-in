import { normalizeNumber, parseDecimal, parseFraction, parseMoney } from '../answers'
import { fracValueEq } from '../fractions'
import { NUMERIC_ASKS, dataKey, dataWrongs } from '../items/data/dataCommon'
import { isMeasureAsk, measureKey, measureWrongs } from '../items/data/measuresCommon'
import { probWrongs } from '../items/data/probability'
import type { ErrorType, Item } from '../types'

/** A typed answer on a measure item's pad, in whole hundredths; null when not readable. */
function typedHundredths(item: Item, given: string): number | null {
  switch (item.answer.kind) {
    case 'number': { const n = normalizeNumber(given); return n === null ? null : n * 100 }
    case 'money': return parseMoney(given)
    case 'decimal': {
      const d = parseDecimal(given)
      return d === null || d.places > 2 ? null : d.units * 10 ** (2 - d.places)
    }
    default: return null
  }
}

/**
 * Typed wrong answers on data items (spec §10), matched against the same tagged wrongs that make the item's wrong choices
 * (dataWrongs: a neighbouring row, column, bar, point or slice, a gridline either side, gridlines counted as units, the sum
 * for a difference or the difference for a total, a wrong pair, a slice's percent read as its amount, a neighbouring pair
 * of points or the biggest value for the biggest rise or drop; measureWrongs (Task D4): the middle of an unsorted list,
 * another measure, the sum not divided, a wrong count, the largest value for the range, and the rest listed there;
 * probWrongs (Task D5), by value on the fraction pad, so an unsimplified wrong keeps its tag: the odds or the fraction
 * upside down, a wrong row or slice, the chance it does not happen, the point one place off). null:
 * not one this file recognises, so classifyError goes on to the generic rules.
 */
export function classifyData(item: Item, given: string): ErrorType | null {
  const ops = item.dataOperands
  if (!ops) return null
  if (ops.ask === 'probability') {
    const g = item.answer.kind === 'fraction' ? parseFraction(given) : null
    if (g === null || item.answer.kind !== 'fraction' || fracValueEq(g, item.answer.value)) return null
    return probWrongs(item).find(w => fracValueEq(w.value, g))?.error ?? null
  }
  if (isMeasureAsk(ops.ask)) {
    const g = typedHundredths(item, given)
    if (g === null || g === Math.round(measureKey(ops.ask, ops.values) * 100)) return null
    return measureWrongs(item).find(w => Math.round(w.value * 100) === g)?.error ?? null
  }
  if (item.answer.kind !== 'number' || !NUMERIC_ASKS.includes(ops.ask)) return null
  const g = normalizeNumber(given)
  if (g === null || g === dataKey(ops.ask, ops.values)) return null
  return dataWrongs(item).find(w => w.value === g)?.error ?? null
}
