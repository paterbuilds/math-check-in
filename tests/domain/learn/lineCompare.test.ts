import fc from 'fast-check'
import { orderOnLineLesson } from '../../../src/domain/learn/lineCompare'
import { lessonFor } from '../../../src/domain/learn'
import { num } from '../../../src/domain/learn/numberline'
import { lastNote, says, shortSteps } from './lineHelpers'

const tens = { min: 40, max: 60, tick: 1, labelEvery: 5 }

test('comparing two whole numbers: each goes on the line, and further left is smaller', () => {
  const l = orderOnLineLesson([58, 47], tens)
  expect(l).toMatchObject({ board: 'numberline', skillId: 'compare-order', title: 'Compare 58 and 47', min: 40, max: 60, tick: 1, labelEvery: 5 })
  expect(says(l)).toEqual([
    'Compare 58 and 47. On a number line, numbers get bigger as you go right.',
    'Put 58 on the line. It is between 55 and 60.',
    'Now put 47 on the line. It is between 45 and 50.',
    '47 is further left, so it is the smaller number. 58 is further right, so it is greater.',
    '47 is less than 58.',
  ])
  expect(l.steps.map(s => s.points)).toEqual([undefined, [{ at: 58, label: '58' }], [{ at: 47, label: '47' }], undefined, undefined])
  expect(lastNote(l)).toBe('47 < 58')
})

test('three numbers are read left to right, least to greatest; a number on a labelled mark says so', () => {
  const l = orderOnLineLesson([420, 385, 460], { min: 350, max: 500, tick: 10, labelEvery: 5 })
  expect(l.title).toBe('Order 420, 385 and 460')
  expect(says(l)[0]).toBe('Put 420, 385 and 460 in order, least to greatest. On a number line, numbers get bigger as you go right.')
  expect(says(l).slice(4)).toEqual(['Read the points from left to right: 385, 420, 460. That is least to greatest.', 'From least to greatest: 385, 420, 460.'])
  expect(lastNote(l)).toBe('385 < 420 < 460')
  expect(says(orderOnLineLesson([4800, 4760], { min: 4700, max: 4900, tick: 10, labelEvery: 5 }))[1]).toBe('Put 4,800 on the line. It is on the mark labelled 4,800.')
})

test('equal numbers, one number or a number off the line are refused', () => {
  expect(() => orderOnLineLesson([47, 47], tens)).toThrow()
  expect(() => orderOnLineLesson([47], tens)).toThrow()
  expect(() => orderOnLineLesson([47, 61], tens)).toThrow()
})

test('property: the note lists the numbers in the order an independent sort gives', () => {
  fc.assert(fc.property(fc.uniqueArray(fc.integer({ min: -19, max: 19 }), { minLength: 2, maxLength: 3 }), nums => {
    const l = orderOnLineLesson(nums, { min: -20, max: 20, tick: 1, labelEvery: 5 })
    const want = [...nums].sort((a, b) => a - b)
    expect(lastNote(l)).toBe(want.map(n => num(n)).join(' < '))
    expect(l.steps.flatMap(s => s.points ?? []).map(p => p.at)).toEqual(nums)
    shortSteps(l)
  }))
})

test('compare-order has three registered examples, easiest first', () => {
  expect([0, 1, 2].map(k => lessonFor('compare-order', k)?.title)).toEqual(['Compare 58 and 47', 'Compare 4,830 and 4,760', 'Order 420, 385 and 460'])
})

const signed = { min: -10, max: 10, tick: 1, labelEvery: 2 }

test('neg-compare: two negatives get the warning that the bigger-looking one is smaller', () => {
  const l = orderOnLineLesson([-3, -7], signed, 'neg-compare')
  expect(l).toMatchObject({ skillId: 'neg-compare', title: 'Compare −3 and −7' })
  expect(says(l)).toEqual([
    'Compare −3 and −7. On a number line, numbers get bigger as you go right.',
    'Put −3 on the line. It is between −4 and −2.',
    'Now put −7 on the line. It is between −8 and −6.',
    '−7 is further left, so it is the smaller number. −3 is further right, so it is greater.',
    'Careful: 7 is more than 3, but −7 is less than −3. Further below zero means smaller.',
    '−7 is less than −3.',
  ])
  expect(lastNote(l)).toBe('−7 < −3')
})

test('neg-compare: a negative against a positive or 0, and three numbers in order', () => {
  expect(says(orderOnLineLesson([2, -5], signed, 'neg-compare'))[4]).toBe('Any negative number is less than any positive number.')
  expect(says(orderOnLineLesson([0, -5], signed, 'neg-compare'))[4]).toBe('Any negative number is less than 0.')
  const l = orderOnLineLesson([-4, 1, -9], signed, 'neg-compare')
  expect(says(l).slice(4)).toEqual([
    'Read the points from left to right: −9, −4, 1. That is least to greatest.',
    'Careful: 9 is more than 4, but −9 is less than −4. Further below zero means smaller.',
    'From least to greatest: −9, −4, 1.',
  ])
  // Whole numbers with no negatives get no warning step.
  expect(orderOnLineLesson([3, 8], signed).steps.length).toBe(5)
})

test('neg-compare has three registered examples, two negatives first', () => {
  expect([0, 1, 2].map(k => lessonFor('neg-compare', k)?.title)).toEqual(['Compare −3 and −7', 'Compare 2 and −5', 'Order −4, 1 and −9'])
  expect(lessonFor('neg-compare', 0)?.skillId).toBe('neg-compare')
})
