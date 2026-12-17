import fc from 'fast-check'
import { takeAwayLesson, thinkAdditionLesson, throughTenLesson } from '../../../src/domain/learn/dotsSub'
import { lessonFor } from '../../../src/domain/learn'
import { speakMath } from '../../../src/domain/speakMath'
import { lastDots, lastNote, says, shortSteps, tally } from './chartHelpers'

test('13 − 5 back through ten: the loose dots first, then the rest from the ten frame', () => {
  const l = throughTenLesson(13, 5)
  expect(l).toMatchObject({ board: 'chart', skillId: 'sub-facts', title: '13 − 5' })
  expect(says(l)).toEqual([
    'Find 13 − 5. Draw 13 dots: a full ten frame and 3 more.',
    'Take away 5 in two parts. First take the 3 loose dots. That gets you down to 10.',
    '5 is 3 and 2, so 2 more have to go. Cross them out in the ten frame.',
    '10 take away 2 is 8. Count the dots that are left to check: 8.',
    '13 − 5 is 8. Go down to 10 first, then take the rest.',
  ])
  expect(l.steps[1].dots!.blocks[1]).toEqual({ cols: 5, frame: true, cells: ['cross', 'cross', 'cross'] })
  expect(lastDots(l).blocks[0]).toEqual({ cols: 5, frame: true, cells: ['dot', 'dot', 'dot', 'dot', 'dot', 'dot', 'dot', 'dot', 'cross', 'cross'], caption: '8 left' })
  expect(lastNote(l)).toBe('13 − 3 − 2 = 8')
  expect(speakMath(says(l)[4])).toContain('thirteen minus five is eight')
  expect(says(throughTenLesson(11, 2)).slice(1, 3)).toEqual(['Take away 2 in two parts. First take the loose dot. That gets you down to 10.', '2 is 1 and 1, so 1 more has to go. Cross it out in the ten frame.'])
  expect(() => throughTenLesson(13, 3)).toThrow()
  expect(() => throughTenLesson(9, 5)).toThrow()
})

test('9 − 4 by taking away', () => {
  const l = takeAwayLesson(9, 4)
  expect(says(l)).toEqual(['Find 9 − 4. Draw 9 dots in a ten frame.', 'Take away 4. Cross out 4 dots, starting from the end.', 'Count the dots that are not crossed out: 5.', '9 − 4 is 5.'])
  expect(lastDots(l).blocks).toEqual([{ cols: 5, frame: true, cells: ['dot', 'dot', 'dot', 'dot', 'dot', 'cross', 'cross', 'cross', 'cross'], caption: '5 left' }])
  expect(says(takeAwayLesson(7, 1))[1]).toBe('Take away 1. Cross out 1 dot, starting from the end.')
  expect(() => takeAwayLesson(12, 4)).toThrow()
})

test('15 − 8 by thinking of the addition fact', () => {
  const l = thinkAdditionLesson(15, 8)
  expect(says(l)).toEqual([
    'Find 15 − 8. Turn it into an addition question: 8 plus what makes 15?',
    'Start at 8. Add rings and count up until you reach 15: 9, 10, 11, 12, 13, 14, 15.',
    'Count the rings you added: 7. So 8 + 7 = 15.',
    'If 8 + 7 = 15, then 15 − 8 = 7. The two facts go together.',
    '15 − 8 is 7.',
  ])
  expect(l.steps[0].note).toBe('8 + ? = 15')
  expect(lastDots(l).blocks[1]).toEqual({ cols: 7, cells: ['ring', 'ring', 'ring', 'ring', 'ring', 'ring', 'ring'], counts: ['9', '10', '11', '12', '13', '14', '15'], caption: '7 rings' })
  expect(() => thinkAdditionLesson(15, 4)).toThrow()
})

test('property: the dots left, or the rings added, are the difference', () => {
  fc.assert(fc.property(fc.integer({ min: 11, max: 18 }), fc.integer({ min: 2, max: 9 }), (a, b) => {
    fc.pre(b > a - 10)
    const l = throughTenLesson(a, b)
    expect(tally(lastDots(l), 'dot')).toBe(a - b)
    expect(tally(lastDots(l), 'cross')).toBe(b)
    expect(lastNote(l)).toMatch(new RegExp(`= ${a - b}$`))
    shortSteps(l)
  }))
  fc.assert(fc.property(fc.integer({ min: 2, max: 10 }), fc.integer({ min: 1, max: 9 }), (a, b) => {
    fc.pre(b < a)
    const l = takeAwayLesson(a, b)
    expect(tally(lastDots(l), 'dot')).toBe(a - b)
    expect(lastNote(l)).toBe(`${a} − ${b} = ${a - b}`)
    shortSteps(l)
  }))
  fc.assert(fc.property(fc.integer({ min: 1, max: 10 }), fc.integer({ min: 1, max: 9 }), (b, d) => {
    const l = thinkAdditionLesson(b + d, b)
    expect(tally(lastDots(l), 'ring')).toBe(d)
    expect(lastDots(l).blocks[1].counts!.pop()).toBe(String(b + d))
    expect(lastNote(l)).toBe(`${b + d} − ${b} = ${d}`)
    shortSteps(l)
  }))
})

test('sub-facts has three registered examples, one for each way', () => {
  expect([0, 1, 2].map(k => [lessonFor('sub-facts', k)?.title, lessonFor('sub-facts', k)?.steps.length])).toEqual([['9 − 4', 4], ['13 − 5', 5], ['15 − 8', 5]])
})
