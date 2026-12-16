import type { ErrorType, Item } from '../types'
import { isCorrect, normalizeNumber, parseDecimal } from '../answers'
import { decEq, decNorm } from '../decimals'
import { exactRoundedAt, geoTypedWrongs, geoWrongs } from '../items/geometry/geoCommon'
import { roundHalfUp } from '../items/geometry/round'

/**
 * A rounded item (spec §8.4) left unrounded: the entry has more places than the item's rounding place
 * (geoOperands.dims.roundPlaces, Ruling G5) and rounds to the key or an alsoAccept value, or is the exact value (π key or
 * 3.14) rounded half-up at its own places (Ruling G23). The student found the value but did not round it as asked: `unknown`, never a formula or concept error.
 */
function leftUnrounded(item: Item, given: string): boolean {
  const a = item.answer
  const places = item.geoOperands?.dims.roundPlaces
  if (a.kind !== 'decimal' || (places !== 0 && places !== 1 && places !== 2) || isCorrect(item, given)) return false
  const d = parseDecimal(given)
  if (d === null) return false
  const e = decNorm(d)
  if (e.places <= places) return false
  // Cut or rounded to more places than asked, it rounds to the key (Ruling G5) …
  if ([{ units: a.units, places: a.places }, ...(a.alsoAccept ?? [])].some(v => decEq(roundHalfUp(d, places), v))) return true
  // … or it is the exact value rounded half-up at its own places, rounded one place too far (Ruling G23: 34.46 asked
  // to the whole number, typed 34.5).
  return item.geoOperands !== undefined && exactRoundedAt(item.geoOperands, e.places).some(v => decEq(v, e))
}

/**
 * Typed wrong answers on geometry items (spec §10), matched against the item's geoOperands. null: not one this file
 * recognises, so classifyError goes on to the generic rules. The unrounded check runs first, so a correct value left
 * unrounded is never tagged with a formula wrong it happens to match (Review Focus #2).
 */
export function classifyGeometry(item: Item, given: string): ErrorType | null {
  if (leftUnrounded(item, given)) return 'unknown'
  // A whole-number answer: the item's own tagged wrongs (the builders that make its wrong choices, Task G4).
  if (item.answer.kind === 'number' && item.geoOperands) {
    const g = normalizeNumber(given)
    if (g !== null && g !== item.answer.value) return geoWrongs(item.geoOperands, item.visual !== undefined).find(w => w.value === g)?.error ?? null
  }
  const a = item.answer
  // A rounded answer (Task G6): the item's tagged wrongs, each rounded as the item asks, with the π key and with
  // π = 3.14 (geoTypedWrongs). A wrong value typed with more places than asked is rounded first, so the wrong formula
  // keeps its tag (the correct value unrounded was caught above as unknown).
  const places = item.geoOperands?.dims.roundPlaces
  if (a.kind === 'decimal' && item.geoOperands && (places === 0 || places === 1 || places === 2)) {
    let d = parseDecimal(given)
    if (d === null) return null
    if (decNorm(d).places > places) d = roundHalfUp(d, places)
    const got = d
    return geoTypedWrongs(item.geoOperands, item.visual !== undefined).find(w => { const v = parseDecimal(String(w.value)); return v !== null && decEq(v, got) })?.error ?? null
  }
  // An exact answer on the decimal pad (Task G5, calculator on): the same wrongs, compared exactly.
  if (a.kind === 'decimal' && item.geoOperands && item.geoOperands.dims.roundPlaces === undefined) {
    let d = parseDecimal(given)
    if (d === null || decEq(d, { units: a.units, places: a.places })) return null
    // Ruling G27: an exact right-triangle item's root wrongs are given to the tenth, so a root typed with more places is
    // read at the tenth (√119 typed 10.91 is the 10.9 of the squares subtracted).
    if (item.geoOperands.figure === 'rightTriangle' && decNorm(d).places > 1) d = roundHalfUp(d, 1)
    const got = d
    return geoWrongs(item.geoOperands, item.visual !== undefined).find(w => { const v = parseDecimal(String(w.value)); return v !== null && decEq(v, got) })?.error ?? null
  }
  return null
}
