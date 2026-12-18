import fc from 'fast-check'
import { arrayLesson, breakApartLesson, equalGroupsLesson } from '../../../src/domain/learn/dotsMul'
import { lessonFor } from '../../../src/domain/learn'
import { speakMath } from '../../../src/domain/speakMath'
import { lastDots, lastNote, says, shortSteps, tally } from './chartHelpers'

test('4 × 6 as an array: a row at a time, counting by 6s', () => {
  const l = arrayLesson(4, 6)
  expect(l).toMatchObject({ board: 'chart', skillId: 'mul-facts', title: '4 × 6' })
  expect(says(l)).toEqual([
    'Find 4 × 6. Think of it as 4 rows with 6 dots in each row.',
    'Draw the first row: 6 dots. Write 6 at the end of the row.',
    'Add row 2. 6 and 6 more is 12.',
    'Add row 3. 12 and 6 more is 18.',
    'Add row 4. 18 and 6 more is 24.',
    'That is all 4 rows. The last number is the total: 24.',
    '4 × 6 is 24. Counting by 6s gets you there: 6, 12, 18, 24.',
  ])
  expect(l.steps[2].dots!.blocks[0]).toMatchObject({ cols: 6, rowEnds: ['6', '12'] })
  expect(l.steps[2].dots!.blocks[0].cells.length).toBe(12)
  expect(lastDots(l).blocks[0].rowEnds).toEqual(['6', '12', '18', '24'])
  expect(lastNote(l)).toBe('4 × 6 = 24')
  expect(speakMath(says(l)[6])).toContain('four times six is twenty-four')
  expect(() => arrayLesson(1, 6)).toThrow()
  expect(() => arrayLesson(4, 10)).toThrow()
})

test('3 × 5 as equal groups: a group at a time, counting by 5s', () => {
  const l = equalGroupsLesson(3, 5)
  expect(says(l)).toEqual([
    'Find 3 × 5. Think of it as 3 groups with 5 dots in each group.',
    'Fill the first group with 5 dots. Write 5 under it.',
    'Fill group 2. 5 and 5 more is 10.',
    'Fill group 3. 10 and 5 more is 15.',
    'That is all 3 groups. The last number is the total: 15.',
    '3 × 5 is 15. Counting by 5s gets you there: 5, 10, 15.',
  ])
  expect(l.steps[0].dots!.blocks).toEqual([0, 1, 2].map(() => ({ cols: 2, outline: true, cells: [] })))
  expect(l.steps[2].dots!.blocks.map(b => [b.cells.length, b.caption])).toEqual([[5, '5'], [5, '10'], [0, undefined]])
  expect(lastNote(l)).toBe('3 × 5 = 15')
  expect(() => equalGroupsLesson(6, 5)).toThrow()
})

test('7 × 8 broken apart: rows of 5 and rows of 3, then add', () => {
  const l = breakApartLesson(7, 8)
  expect(says(l)).toEqual([
    'Find 7 × 8. Think of it as 7 rows with 8 dots in each row.',
    '8 is a hard number to count by. Split every row into 5 and 3.',
    'The left part is 7 rows of 5. Count by 5s: 7 × 5 = 35.',
    'The right part is 7 rows of 3. 7 × 3 = 21.',
    'Add the two parts. 35 + 21 = 56.',
    '7 × 8 is 56. Break a hard fact into two easier ones, then add.',
  ])
  expect(lastDots(l).blocks[0]).toMatchObject({ cols: 8, split: 5 })
  expect(lastDots(l).blocks[0].cells.slice(0, 8)).toEqual(['dot', 'dot', 'dot', 'dot', 'dot', 'ring', 'ring', 'ring'])
  expect(l.steps[3].note).toBe('7 × 5 = 35 and 7 × 3 = 21')
  expect(lastNote(l)).toBe('35 + 21 = 56')
  expect(() => breakApartLesson(7, 5)).toThrow()
})

test('property: the dots on the board, the last count and the note all give the product', () => {
  const f = fc.integer({ min: 2, max: 9 })
  fc.assert(fc.property(f, f, (r, c) => {
    const l = arrayLesson(r, c)
    const b = lastDots(l).blocks[0]
    expect(b.cells.length).toBe(r * c)
    expect(b.cells.length / b.cols).toBe(r)
    expect(b.rowEnds![r - 1]).toBe(String(r * c))
    expect(lastNote(l)).toBe(`${r} × ${c} = ${r * c}`)
    expect(l.steps.length).toBe(r + 3)
    shortSteps(l)
  }))
  fc.assert(fc.property(fc.integer({ min: 2, max: 5 }), f, (r, c) => {
    const l = equalGroupsLesson(r, c)
    expect(lastDots(l).blocks.length).toBe(r)
    for (const b of lastDots(l).blocks) expect(b.cells.length).toBe(c)
    expect(lastDots(l).blocks[r - 1].caption).toBe(String(r * c))
    expect(tally(lastDots(l), 'dot')).toBe(r * c)
    expect(lastNote(l)).toBe(`${r} × ${c} = ${r * c}`)
    shortSteps(l)
  }))
  fc.assert(fc.property(f, fc.integer({ min: 6, max: 9 }), (r, c) => {
    const l = breakApartLesson(r, c)
    expect(tally(lastDots(l), 'dot')).toBe(r * 5)
    expect(tally(lastDots(l), 'dot') + tally(lastDots(l), 'ring')).toBe(r * c)
    expect(lastNote(l)).toMatch(new RegExp(`= ${r * c}$`))
    shortSteps(l)
  }))
})

test('mul-facts has four registered examples: equal groups, two arrays, then break apart', () => {
  expect([0, 1, 2, 3].map(k => [lessonFor('mul-facts', k)?.title, lessonFor('mul-facts', k)?.steps.length])).toEqual([['3 × 5', 6], ['4 × 6', 7], ['6 × 7', 9], ['7 × 8', 6]])
})
