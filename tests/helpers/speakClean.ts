import { expect } from 'vitest'

/** Superscript digits and the superscript minus (the power encoding, Stage 4 spec §8.3). */
const SUPERSCRIPT = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/

/**
 * Asserts read-aloud text speaks words, not symbols: no "−", "^", "√", "|", no superscript character, and no "-"
 * except a hyphen between letters ("forty-two", "half-gallon"). Stage 4 template tasks call it over their templates
 * (Ruling P1).
 */
export function expectSpeakClean(speak: string): void {
  expect(speak, `"${speak}" has a symbol the voice would read`).not.toMatch(/[−^√|]/)
  expect(speak, `"${speak}" has a superscript`).not.toMatch(SUPERSCRIPT)
  expect(speak, `"${speak}" has a "-" that is not a hyphen between letters`).not.toMatch(/(?<![A-Za-z])-|-(?![A-Za-z])/)
}
