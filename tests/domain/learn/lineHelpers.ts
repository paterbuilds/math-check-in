import type { NumberLineLesson } from '../../../src/domain/learn/types'

export const says = (l: NumberLineLesson): string[] => l.steps.map(s => s.say)
/** The number the lesson found: the point marked as the answer. */
export const answerPoint = (l: NumberLineLesson) => l.steps.flatMap(s => s.points ?? []).filter(p => p.answer).pop()
/** The last note written above the line. */
export const lastNote = (l: NumberLineLesson): string | undefined => l.steps.filter(s => s.note !== undefined).pop()?.note
/** Every step is short, everything drawn is on the line, and the last step only talks. */
export const shortSteps = (l: NumberLineLesson): void => {
  for (const s of l.steps) {
    expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40)
    expect(s.say).not.toContain('!')
    for (const p of s.points ?? []) { expect(p.at).toBeGreaterThanOrEqual(l.min); expect(p.at).toBeLessThanOrEqual(l.max) }
    for (const h of s.hops ?? []) for (const v of [h.from, h.to]) { expect(v).toBeGreaterThanOrEqual(l.min); expect(v).toBeLessThanOrEqual(l.max) }
  }
  expect(l.steps[l.steps.length - 1]).toEqual({ say: l.steps[l.steps.length - 1].say })
}
