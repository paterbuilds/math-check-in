import fc from 'fast-check'
import { countOnLesson, makeTenLesson } from '../../../src/domain/learn/dotsAdd'
import { lessonFor } from '../../../src/domain/learn'
import { speakMath } from '../../../src/domain/speakMath'
import { lastDots, lastNote, says, shortSteps, tally } from './chartHelpers'

test('8 + 5 by making ten: fill the ten frame, then 10 and what is left', () => {
  const l = makeTenLesson(8, 5)
  expect(l).toMatchObject({ board: 'chart', skillId: 'add-facts', title: '8 + 5' })
  expect(says(l)).toEqual([
    'Find 8 + 5. Draw 8 dots in a ten frame, a box with 10 places. Draw 5 rings beside it.',
    'The ten frame has 2 empty places. 8 needs 2 more to make 10.',
    'Move 2 rings over to fill the frame. Now it holds 10.',
    'The 5 rings gave 2 away, so 3 are left.',
    '10 and 3 more is 13.',
    '8 + 5 is 13. Make a ten first, then add what is left.',
  ])
  expect(l.steps[0].dots!.blocks.map(b => [b.frame, b.cells.join(' ')])).toEqual([[true, 'dot dot dot dot dot dot dot dot'], [true, 'ring ring ring ring ring']])
  expect(l.steps[2].dots).toEqual({
    blocks: [{ cols: 5, frame: true, cells: ['dot', 'dot', 'dot', 'dot', 'dot', 'dot', 'dot', 'dot', 'ring', 'ring'], caption: '10' }, { cols: 5, frame: true, cells: ['gap', 'gap', 'ring', 'ring', 'ring'] }],
    arrow: { from: 1, to: 0, label: '2' },
  })
  expect(lastDots(l).blocks[1].caption).toBe('3')
  expect(lastNote(l)).toBe('8 + 5 = 10 + 3 = 13')
  expect(speakMath(says(l)[5])).toContain('eight plus five is thirteen')
})

test('the smaller number first is turned round, and 1 is not plural', () => {
  const l = makeTenLesson(7, 9)
  expect(says(l)[0]).toBe('Find 7 + 9. Start with the bigger number, 9. Draw 9 dots in a ten frame, a box with 10 places. Draw 7 rings beside it.')
  expect(says(l).slice(1, 4)).toEqual(['The ten frame has 1 empty place. 9 needs 1 more to make 10.', 'Move 1 ring over to fill the frame. Now it holds 10.', 'The 7 rings gave 1 away, so 6 are left.'])
  expect(lastNote(l)).toBe('7 + 9 = 10 + 6 = 16')
  expect(says(makeTenLesson(9, 2))[3]).toBe('The 2 rings gave 1 away, so 1 is left.')
  expect(() => makeTenLesson(6, 4)).toThrow()
  expect(() => makeTenLesson(12, 3)).toThrow()
})

test('6 + 3 by counting on from the bigger number', () => {
  const l = countOnLesson(6, 3)
  expect(says(l)).toEqual([
    'Find 6 + 3. Draw 6 dots and 3 rings.',
    'Do not count the dots again. You already know there are 6, so start at 6.',
    'Count on, one number for each ring: 7, 8, 9.',
    'The last number you said is the answer: 9.',
    '6 + 3 is 9.',
  ])
  expect(lastDots(l).blocks).toEqual([{ cols: 6, cells: ['dot', 'dot', 'dot', 'dot', 'dot', 'dot'], caption: '6' }, { cols: 3, cells: ['ring', 'ring', 'ring'], counts: ['7', '8', '9'] }])
  expect(says(countOnLesson(1, 8)).slice(0, 3)).toEqual(['Find 1 + 8. Start with the bigger number, 8. Draw 8 dots and 1 ring.', 'Do not count the dots again. You already know there are 8, so start at 8.', 'Count on one number for the ring: 9.'])
  expect(() => countOnLesson(6, 5)).toThrow()
})

test('property: the counters on the board add up to the sum, and the note ends with it', () => {
  const digit = fc.integer({ min: 1, max: 9 })
  fc.assert(fc.property(digit, digit, (a, b) => {
    fc.pre(a + b >= 11)
    const l = makeTenLesson(a, b)
    const d = lastDots(l)
    expect(tally(d, 'dot') + tally(d, 'ring')).toBe(a + b)
    expect(d.blocks[0].cells.length).toBe(10)
    expect(lastNote(l)).toMatch(new RegExp(`= ${a + b}$`))
    shortSteps(l)
  }))
  fc.assert(fc.property(digit, fc.integer({ min: 1, max: 4 }), fc.boolean(), (a, b, turn) => {
    const l = turn ? countOnLesson(b, a) : countOnLesson(a, b)
    const d = lastDots(l)
    expect(tally(d, 'dot') + tally(d, 'ring')).toBe(a + b)
    expect(d.blocks[1].counts!.pop()).toBe(String(a + b))
    expect(lastNote(l)).toMatch(new RegExp(`= ${a + b}$`))
    shortSteps(l)
  }))
})

test('add-facts has three registered examples: count on, then make ten twice', () => {
  expect([0, 1, 2].map(k => lessonFor('add-facts', k)?.title)).toEqual(['6 + 3', '8 + 5', '7 + 9'])
})
