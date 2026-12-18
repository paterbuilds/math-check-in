import { lineText } from '../../../src/domain/learn/lines'
import type { FigureLesson } from '../../../src/domain/learn/types'

export const says = (l: FigureLesson): string[] => l.steps.map(s => s.say)
/** Every line written, as plain text. */
export const lines = (l: FigureLesson): string[] => l.steps.filter(s => s.line).map(s => lineText(s.line!))
/** The last span written fresh, as plain text. */
export const lastFresh = (l: FigureLesson): string => lineText(l.steps.flatMap(s => s.line ?? []).filter(p => p.fresh).slice(-1))
/** Every step is short and plain, and the last step only talks. */
export const shortSteps = (l: FigureLesson): void => {
  for (const s of l.steps) {
    expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40)
    expect(s.say).not.toContain('!')
  }
  expect(l.steps[l.steps.length - 1]).toEqual({ say: l.steps[l.steps.length - 1].say })
}
