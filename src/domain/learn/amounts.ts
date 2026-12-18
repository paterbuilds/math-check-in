/**
 * Amounts for the ratio and percent lessons, kept as whole hundredths (cents, or hundredths of a mile) so the
 * arithmetic is exact: 1350 is $13.50 or 13.5.
 */

const commas = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, ',')

/** Hundredths as money: 1350 -> "$13.50", 200000 -> "$2,000.00". */
export const money = (h: number): string => `$${commas(Math.floor(h / 100))}.${String(h % 100).padStart(2, '0')}`

/** Hundredths as a plain number, spare 0s off: 1350 -> "13.5", 8400 -> "84". */
export const num = (h: number): string => {
  const part = String(h % 100).padStart(2, '0').replace(/0+$/, '')
  return commas(Math.floor(h / 100)) + (part ? `.${part}` : '')
}

/** Money or a plain number. */
export const show = (h: number, isMoney: boolean): string => (isMoney ? money(h) : num(h))

/** A whole-number percent as a decimal: 35 -> "0.35", 6 -> "0.06", 20 -> "0.2", 150 -> "1.5". */
export const pctDec = (p: number): string => num(p)
