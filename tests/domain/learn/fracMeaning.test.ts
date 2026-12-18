import fc from 'fast-check'
import { fracMeaningLesson } from '../../../src/domain/learn/fracMeaning'
import { frac, lineText, row, spanText } from '../../../src/domain/learn/lines'
import { lessonFor } from '../../../src/domain/learn'
import { speakMath } from '../../../src/domain/speakMath'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastBars, lastFrac, lines, says, shortSteps } from './fracHelpers'

test('a fraction span is written as text speakMath reads as a fraction, never "slash"', () => {
  expect(spanText(frac(3, 4))).toBe('3/4')
  expect(frac(3, 4, { fresh: true })).toEqual({ text: '', num: '3', den: '4', fresh: true })
  expect(spanText(frac(3, 4, { text: '2' }))).toBe('2 3/4')
  expect(spanText(frac('2 × 5', '3 × 5'))).toBe('2 × 5 over 3 × 5')
  expect(lineText(row(frac(2, 8), '+', frac(3, 8)))).toBe('2/8 + 3/8')
  expect(speakMath(lineText(row(frac(2, 8), '+', frac(3, 8))))).toBe('two eighths plus three eighths')
  expect(speakMath(spanText(frac(3, 4, { text: '2' })))).toBe('two and three fourths')
  // A plain span is as before.
  expect(spanText({ text: '3', sup: '4' })).toBe('3⁴')
})

test('3 of 8 parts shaded: count the parts, count the shaded ones, write 3 over 8', () => {
  const l = fracMeaningLesson(3, 8)
  expect(l).toMatchObject({ board: 'lines', skillId: 'frac-meaning', title: '3 of 8 equal parts' })
  expect(says(l)).toEqual([
    'A fraction names part of a whole. This bar is one whole, cut into 8 equal parts.',
    '3 of the parts are shaded.',
    'Count all the equal parts. There are 8. That is the bottom number.',
    'Count the shaded parts. There are 3. That is the top number.',
    'Write 3 on top and 8 on the bottom, with a line between them.',
    '3/8 of the bar is shaded. It means 3 of 8 equal parts.',
  ])
  expect(l.steps.map(s => s.bars)).toEqual([
    [{ parts: 8, shaded: 0 }],
    [{ parts: 8, shaded: 3 }],
    [{ parts: 8, shaded: 3, cells: ['1', '2', '3', '4', '5', '6', '7', '8'] }],
    [{ parts: 8, shaded: 3, cells: ['1', '2', '3'] }],
    undefined, undefined,
  ])
  expect(l.steps[4].line).toEqual([{ text: '', num: '3', den: '8', fresh: true }])
  expect(lines(l)).toEqual(['3/8'])
})

test('one shaded part and a whole bar shaded are worded for what they are', () => {
  expect(says(fracMeaningLesson(1, 4)).slice(1, 4)).toEqual(['1 of the parts is shaded.', 'Count all the equal parts. There are 4. That is the bottom number.', 'Count the shaded parts. There is 1. That is the top number.'])
  const whole = says(fracMeaningLesson(5, 5))
  expect(whole[1]).toBe('All 5 of the parts are shaded.')
  expect(whole[5]).toBe('5/5 of the bar is shaded. All 5 parts make 1 whole.')
})

test('a fraction lesson refuses more shaded parts than the bar has, and bars it cannot draw', () => {
  expect(() => fracMeaningLesson(5, 4)).toThrow()
  expect(() => fracMeaningLesson(0, 4)).toThrow()
  expect(() => fracMeaningLesson(3, 20)).toThrow()
  expect(() => fracMeaningLesson(1.5, 4)).toThrow()
})

test('property: the fraction on the board is the shaded parts over all the parts of the bar', () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 12 }).chain(d => fc.tuple(fc.integer({ min: 1, max: d }), fc.constant(d))), ([n, d]) => {
    const l = fracMeaningLesson(n, d)
    const bar = lastBars(l)![0]
    expect(lastFrac(l)).toEqual([0, bar.shaded, bar.parts])
    expect([bar.shaded, bar.parts]).toEqual([n, d])
    shortSteps(l)
  }))
})

test('frac-meaning has three registered examples', () => {
  expect([0, 1, 2].map(k => lessonFor('frac-meaning', k)?.title)).toEqual(['3 of 8 equal parts', '5 of 6 equal parts', '5 of 5 equal parts'])
  for (const k of [0, 1, 2]) shortSteps(lessonFor('frac-meaning', k) as LinesLesson)
})
