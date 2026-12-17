import { lineText } from '../../../src/domain/learn/lines'
import type { FracBar, LinesLesson, Span } from '../../../src/domain/learn/types'

export const says = (l: LinesLesson): string[] => l.steps.map(s => s.say)
/** Every line written, as plain text. */
export const lines = (l: LinesLesson): string[] => l.steps.filter(s => s.line).map(s => lineText(s.line!))
/** The bar picture on the board at the end of the lesson. */
export const lastBars = (l: LinesLesson): FracBar[] | undefined => l.steps.filter(s => s.bars).pop()?.bars
/** The last fraction (or mixed number) written on the board: [whole, top, bottom]. */
export const lastFrac = (l: LinesLesson): [number, number, number] => {
  const f = l.steps.flatMap(s => s.line ?? []).filter((p: Span) => p.num !== undefined).pop()!
  return [f.text === '' ? 0 : Number(f.text), Number(f.num), Number(f.den)]
}
/** The last plain number written fresh on the board. */
export const lastFresh = (l: LinesLesson): number =>
  Number(l.steps.flatMap(s => s.line ?? []).filter(p => p.fresh && p.num === undefined).pop()!.text.replace(/,/g, ''))
/** Every step is short, every bar is drawable and the last step only talks. */
export const shortSteps = (l: LinesLesson): void => {
  for (const s of l.steps) {
    expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40)
    expect(s.say).not.toContain('!')
    for (const b of s.bars ?? []) {
      expect(b.parts).toBeGreaterThanOrEqual(1)
      expect(b.parts).toBeLessThanOrEqual(12)
      expect(b.shaded + (b.striped ?? 0)).toBeLessThanOrEqual(b.parts)
      expect(b.crossed ?? 0).toBeLessThanOrEqual(b.shaded)
      expect((b.cells ?? []).length).toBeLessThanOrEqual(b.parts)
    }
  }
  expect(l.steps[l.steps.length - 1]).toEqual({ say: l.steps[l.steps.length - 1].say })
}
/** The last line written on the board. */
export const lastLine = (l: LinesLesson): Span[] => l.steps.filter(s => s.line).pop()!.line!
/** What a span is worth: a whole number, a fraction or a mixed number. */
export const worth = (p: Span): number => (p.num === undefined ? Number(p.text.replace(/,/g, '')) : (p.text === '' ? 0 : Number(p.text)) + Number(p.num) / Number(p.den))
