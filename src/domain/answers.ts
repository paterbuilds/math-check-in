import type { Item } from './types'

/** Parse a typed number: ignores one leading dollar sign, commas, spaces and one trailing period. Returns null if not a whole number. */
export function normalizeNumber(raw: string): number | null {
  const s = raw.trim().replace(/^\$/, '').replace(/[,\s]/g, '').replace(/\.$/, '')
  if (!/^-?\d+$/.test(s)) return null
  return Number(s)
}

export function isCorrect(item: Item, given: string): boolean {
  const a = item.answer
  switch (a.kind) {
    case 'number':
      return normalizeNumber(given) === a.value
    case 'digits':
      // Ruling R31: one leading $ and one trailing period are allowed; leading zeros still count ("04006" ≠ "4006").
      return given.trim().replace(/^\$/, '').replace(/[,\s]/g, '').replace(/\.$/, '') === a.value
    case 'choice':
      return given === a.choiceId
  }
}
