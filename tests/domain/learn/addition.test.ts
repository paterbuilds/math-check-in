import fc from 'fast-check'
import { additionLesson } from '../../../src/domain/learn/addition'
import { lessonFor, LESSON_SKILLS } from '../../../src/domain/learn'
import type { Lesson } from '../../../src/domain/learn/types'
import { SKILLS } from '../../../src/domain/skillmap'

/** The digits written in a row by the end of the lesson, read left to right. */
const rowText = (l: Lesson, row: string): string =>
  l.steps.flatMap(s => s.marks).filter(m => m.row === row).sort((x, y) => y.col - x.col).map(m => m.text).join('')

test('478 + 256 is written out column by column with both carries', () => {
  const l = additionLesson(478, 256)
  expect(l.cols).toBe(3)
  expect(l.steps.map(s => s.say)).toEqual([
    'Write 478 on top and 256 under it. Line up the ones, the tens and the hundreds.',
    'Start with the ones. 8 plus 6 is 14. Write 4 and carry the 1 to the tens.',
    'Now the tens. The carried 1 plus 7 plus 5 is 13. Write 3 and carry the 1 to the hundreds.',
    'Now the hundreds. The carried 1 plus 4 plus 2 is 7. Write 7.',
    '478 plus 256 is 734.',
  ])
  expect(rowText(l, 'top')).toBe('478')
  expect(rowText(l, 'bottom')).toBe('256')
  expect(rowText(l, 'sum')).toBe('734')
  expect(l.steps[1].marks).toContainEqual({ row: 'carry', col: 1, text: '1' })
  expect(l.steps[1].focusCol).toBe(0)
  expect(l.steps[4].focusCol).toBeUndefined()
})

test('a carry out of the last column is written as a new digit', () => {
  const l = additionLesson(85, 47)
  expect(l.steps[2].say).toBe('Now the tens. The carried 1 plus 8 plus 4 is 13. There are no more columns, so write 13.')
  expect(rowText(l, 'sum')).toBe('132')
  expect(l.cols).toBe(3)
})

test('a column with one digit brings it down', () => {
  const l = additionLesson(412, 36)
  expect(l.steps[3].say).toBe('Now the hundreds. Only 4 is here. Write 4.')
  expect(rowText(l, 'sum')).toBe('448')
})

test('every lesson writes the right total and keeps each step short', () => {
  fc.assert(fc.property(fc.integer({ min: 10, max: 99_999 }), fc.integer({ min: 10, max: 99_999 }), (a, b) => {
    const l = additionLesson(a, b)
    expect(rowText(l, 'sum')).toBe(String(a + b))
    expect(rowText(l, 'top')).toBe(String(a))
    expect(rowText(l, 'bottom')).toBe(String(b))
    for (const s of l.steps) {
      expect(s.say.split(' ').length).toBeLessThanOrEqual(40)
      expect(s.say).not.toContain('!')
      for (const m of s.marks) expect(m.col).toBeLessThan(l.cols)
    }
  }))
})

test('lessonFor gives the skills with a lesson one, and other skills none yet', () => {
  expect(LESSON_SKILLS).toEqual(['add-multidigit', 'sub-multidigit', 'sub-across-zeros', 'dec-add-sub', 'money-change', 'mul-multidigit', 'div-long', 'dec-multiply', 'dec-divide', 'order-of-ops', 'exp-order-of-ops', 'exp-meaning', 'exp-evaluate', 'neg-mul-div', 'sci-notation', 'number-line', 'compare-order', 'rounding', 'dec-round', 'dec-compare', 'neg-meaning', 'neg-compare', 'abs-value', 'neg-add', 'neg-subtract', 'neg-dec-add-sub', 'read-numbers', 'type-spoken-numbers', 'place-value', 'dec-meaning', 'add-facts', 'sub-facts', 'mul-facts', 'div-facts', 'frac-meaning', 'frac-of-amount', 'frac-equivalent', 'frac-simplify', 'frac-compare', 'frac-add-sub-like', 'frac-mixed-improper', 'frac-add-sub-unlike', 'frac-add-sub-mixed', 'frac-multiply', 'frac-divide', 'dec-frac-convert', 'ratio-meaning', 'unit-rate', 'proportion', 'pct-meaning', 'pct-convert', 'pct-of-number', 'pct-find', 'pct-applications', 'pct-change', 'time-read', 'time-elapsed', 'money-count', 'units-choose', 'units-customary', 'units-metric', 'read-ruler', 'read-scale-gauge', 'perimeter', 'area-rect', 'area-triangle', 'area-composite', 'circumference', 'circle-area', 'volume-box', 'formula-sheet', 'pythagorean', 'read-table', 'read-bar-graph', 'read-line-graph', 'read-pie-chart', 'mode-range', 'median', 'mean', 'probability', 'sqrt'])
  expect(lessonFor('add-multidigit', 0)?.steps.length).toBeGreaterThan(3)
  expect(lessonFor('add-multidigit', 0)).toEqual(lessonFor('add-multidigit', 0))
  expect(lessonFor('add-multidigit', 1)?.title).not.toBe(lessonFor('add-multidigit', 0)?.title)
  for (const s of SKILLS) if (!LESSON_SKILLS.includes(s.id)) expect(lessonFor(s.id, 0)).toBeNull()
})
