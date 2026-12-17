import type { ChartDots, ChartLesson, Counter } from '../../../src/domain/learn/types'

export const says = (l: ChartLesson): string[] => l.steps.map(s => s.say)
/** The last line written under the chart or picture. */
export const lastNote = (l: ChartLesson): string | undefined => l.steps.filter(s => s.note !== undefined).pop()?.note
/** The dot picture as the lesson leaves it. */
export const lastDots = (l: ChartLesson): ChartDots => l.steps.filter(s => s.dots).pop()!.dots!
/** The digits in the chart at the end, read left to right (an empty column is a space). */
export const chartDigits = (l: ChartLesson): string => {
  const at = new Map<number, string>()
  for (const s of l.steps) for (const d of s.digits ?? []) at.set(d.col, d.text)
  return (l.columns ?? []).map((_c, i) => at.get(i) ?? ' ').join('')
}
/** How many counters of one kind a picture holds. */
export const tally = (d: ChartDots, kind: Counter): number => d.blocks.flatMap(b => b.cells).filter(c => c === kind).length
/** Every step is short, everything written is inside the chart, and the last step only talks. */
export const shortSteps = (l: ChartLesson): void => {
  const n = l.columns?.length ?? 0
  for (const s of l.steps) {
    expect(s.say.split(/\s+/).length).toBeLessThanOrEqual(40)
    expect(s.say).not.toContain('!')
    for (const c of [...(s.digits ?? []).map(d => d.col), ...(s.box ?? []), ...(s.words ?? []).flatMap(w => w.cols)]) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThan(n) }
    for (const b of s.dots?.blocks ?? []) expect(b.cols * 34).toBeLessThan(400)
  }
  expect(l.steps[l.steps.length - 1]).toEqual({ say: l.steps[l.steps.length - 1].say })
}
