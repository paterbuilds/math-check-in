import fc from 'fast-check'
import { rootBetweenLesson, rootRoundLesson, rootTilesLesson, rootTryLesson } from '../../../src/domain/learn/roots'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

test('tiles: count one side, then check', () => {
  const l = rootTilesLesson(36)
  expect(l.skillId).toBe('sqrt')
  expect(l.steps[0]).toEqual({ say: 'This square is made of 36 tiles. What is √36?', figure: { kind: 'tileSquare', side: 6 } })
  expect(says(l).slice(1)).toEqual([
    'A square has the same number of tiles along each side. The square root is that number. Count the tiles along one side: 6.',
    'Check: 6 × 6 = 36, all the tiles in the square.',
    'So √36 = 6.',
    'The square root of 36 is 6.',
  ])
  expect(lines(l)).toEqual(['One side: 6', '6 × 6 = 36', '√36 = 6'])
  expect(lastFresh(l)).toBe('6')
  shortSteps(l)
})

test('a story: try round numbers, then get closer', () => {
  const l = rootTryLesson('A square patio covers 196 square feet. How many feet long is each side?', 196, {
    why: 'Each side times itself makes the area, 196 square feet. So each side is the square root of 196.',
    answer: k => `Each side is ${k} feet long.`,
  })
  expect(says(l).slice(1)).toEqual([
    'Each side times itself makes the area, 196 square feet. So each side is the square root of 196.',
    'Try a round number first: 10 × 10 = 100. That is too small.',
    'Try 15: 15 × 15 = 225. That is too big, so the side is between 10 and 15.',
    '196 is closer to 225, so go down from 15. Try 14: 14 × 14 = 196. That is it.',
    'So √196 = 14.',
    'Each side is 14 feet long.',
  ])
  expect(lines(l)).toEqual(['√196 = ?', '10 × 10 = 100, too small', '15 × 15 = 225, too big', '14 × 14 = 196', '√196 = 14'])
  shortSteps(l)
})

test('a plain question opens with what a square root is', () => {
  const l = rootTryLesson('What is √144?', 144)
  expect(says(l)[1]).toBe('The square root of 144 is the number that times itself makes 144.')
  expect(says(l)[says(l).length - 1]).toBe('The square root of 144 is 12.')
  expect(lines(l).slice(1, -1)).toEqual(['10 × 10 = 100, too small', '15 × 15 = 225, too big', '11 × 11 = 121, too small', '12 × 12 = 144'])
})

test('round numbers: pairs of 0s', () => {
  const l = rootRoundLesson(2500)
  expect(says(l).slice(1)).toEqual([
    'Take the 0s off two at a time. 2,500 is 25 with one pair of 0s.',
    '√25 = 5, because 5 × 5 = 25.',
    'Each pair of 0s under the root gives one 0 in the answer. Write one 0 after 5: 50.',
    'Check: 50 × 50 = 2,500.',
    'The square root of 2,500 is 50.',
  ])
  expect(lines(l)).toEqual(['2,500: 25 and 00', '√25 = 5', '√2,500 = 50', '50 × 50 = 2,500'])
  expect(lastFresh(l)).toBe('50')
  expect(lines(rootRoundLesson(10000))[0]).toBe('10,000: 1 and 00 00')
  expect(lastFresh(rootRoundLesson(10000))).toBe('100')
  expect(() => rootRoundLesson(144)).toThrow()
})

test('between two whole numbers', () => {
  const l = rootBetweenLesson(50)
  expect(says(l).slice(1)).toEqual([
    '50 is not a square number, so its square root is not a whole number. Find the square numbers either side of 50.',
    '7² = 7 × 7 = 49. That is less than 50.',
    '8² = 8 × 8 = 64. That is more than 50.',
    '50 is between 49 and 64, so √50 is between √49 and √64.',
    'That is, √50 is between 7 and 8.',
    '√50 is between 7 and 8, closer to 7.',
  ])
  expect(lines(l)).toEqual(['7² = 49', '8² = 64', '50 is between 49 and 64', '√50 is between 7 and 8'])
  expect(lastFresh(l)).toBe('7 and 8')
  expect(() => rootBetweenLesson(49)).toThrow()
})

test('every square root comes out right and every step is short', () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 15 }), k => {
    const t = rootTryLesson(`What is √${k * k}?`, k * k)
    expect(lastFresh(t)).toBe(String(k))
    shortSteps(t)
    const s = rootTilesLesson(k * k)
    expect(lastFresh(s)).toBe(String(k))
    shortSteps(s)
  }))
  fc.assert(fc.property(fc.integer({ min: 2, max: 224 }), n => {
    fc.pre(!Number.isInteger(Math.sqrt(n)))
    const l = rootBetweenLesson(n)
    const k = Math.floor(Math.sqrt(n))
    expect(lastFresh(l)).toBe(`${k} and ${k + 1}`)
    shortSteps(l)
  }))
  for (const k of [20, 30, 50, 100]) {
    const l = rootRoundLesson(k * k)
    expect(lastFresh(l)).toBe(String(k))
    shortSteps(l)
  }
})
