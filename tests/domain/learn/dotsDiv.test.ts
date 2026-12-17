import fc from 'fast-check'
import { rowsDivisionLesson, shareLesson } from '../../../src/domain/learn/dotsDiv'
import { lessonFor } from '../../../src/domain/learn'
import { speakMath } from '../../../src/domain/speakMath'
import { lastDots, lastNote, says, shortSteps } from './chartHelpers'

test('24 ÷ 6 by thinking of multiplication: rows of 6 until 24', () => {
  const l = rowsDivisionLesson(24, 6)
  expect(l).toMatchObject({ board: 'chart', skillId: 'div-facts', title: '24 ÷ 6' })
  expect(says(l)).toEqual([
    'Find 24 ÷ 6. Ask it as a multiplication question: how many rows of 6 make 24?',
    'Lay down a row of 6 and write the total so far: 6.',
    'Row 2. 6 and 6 more is 12.',
    'Row 3. 12 and 6 more is 18.',
    'Row 4. 18 and 6 more is 24. That is 24, so stop.',
    'Count the rows: 4. 4 rows of 6 make 24, so 24 ÷ 6 = 4.',
    '24 ÷ 6 is 4. To divide, think of the multiplication fact that fits.',
  ])
  expect(l.steps[0].note).toBe('? × 6 = 24')
  expect(lastDots(l).blocks[0]).toMatchObject({ cols: 6, rowNumbers: true, rowEnds: ['6', '12', '18', '24'] })
  expect(lastNote(l)).toBe('4 × 6 = 24, so 24 ÷ 6 = 4')
  expect(speakMath(says(l)[6])).toContain('twenty-four divided by six is four')
  expect(() => rowsDivisionLesson(25, 6)).toThrow()
  expect(() => rowsDivisionLesson(6, 6)).toThrow()
})

test('15 ÷ 3 by sharing out, one to each group at a time', () => {
  const l = shareLesson(15, 3)
  expect(says(l)).toEqual([
    'Find 15 ÷ 3. Share 15 dots between 3 groups, so that every group gets the same number.',
    'Give each group 1 dot. That uses 3 dots, so 12 are left to share.',
    'Give each group 1 more. 6 dots are used, so 9 are left.',
    'Give each group 1 more. 9 dots are used, so 6 are left.',
    'Give each group 1 more. 12 dots are used, so 3 are left.',
    'Give each group 1 more. All 15 dots are used.',
    'Count the dots in one group: 5. Every group has the same.',
    '15 ÷ 3 is 5.',
  ])
  expect(l.steps[0].dots!.blocks).toEqual([1, 2, 3].map(g => ({ cols: 1, outline: true, cells: [], caption: `group ${g}` })))
  expect(lastDots(l).blocks.map(b => b.cells.length)).toEqual([5, 5, 5])
  expect(lastNote(l)).toBe('15 ÷ 3 = 5')
  expect(() => shareLesson(56, 7)).toThrow()
})

test('property: the rows laid, or the dots in each group, are the quotient', () => {
  const f = fc.integer({ min: 2, max: 9 })
  fc.assert(fc.property(f, f, (q, size) => {
    const l = rowsDivisionLesson(q * size, size)
    const b = lastDots(l).blocks[0]
    expect(b.cells.length / b.cols).toBe(q)
    expect(b.rowEnds!.pop()).toBe(String(q * size))
    expect(lastNote(l)).toMatch(new RegExp(`= ${q}$`))
    shortSteps(l)
  }))
  fc.assert(fc.property(f, fc.integer({ min: 2, max: 6 }), (q, groups) => {
    const l = shareLesson(q * groups, groups)
    expect(lastDots(l).blocks.length).toBe(groups)
    for (const b of lastDots(l).blocks) expect(b.cells.length).toBe(q)
    expect(lastNote(l)).toBe(`${q * groups} ÷ ${groups} = ${q}`)
    shortSteps(l)
  }))
})

test('div-facts has three registered examples: sharing, then rows twice', () => {
  expect([0, 1, 2].map(k => [lessonFor('div-facts', k)?.title, lessonFor('div-facts', k)?.steps.length])).toEqual([['15 ÷ 3', 8], ['24 ÷ 6', 7], ['42 ÷ 7', 9]])
})
