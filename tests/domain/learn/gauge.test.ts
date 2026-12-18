import fc from 'fast-check'
import { gaugeLesson } from '../../../src/domain/learn/gauge'
import { lineText } from '../../../src/domain/learn/lines'
import { gcd } from '../../../src/domain/math'
import type { FigureLesson } from '../../../src/domain/learn/types'
import { lines, says, shortSteps } from './figHelpers'

const answer = (l: FigureLesson): string => lineText(l.steps.flatMap(s => s.line ?? []).filter(s => s.fresh).slice(-1))
const thermo = (value: number) => ({ kind: 'gauge' as const, label: 'Thermometer', min: 40, max: 100, step: 2, labelEvery: 10, value, unit: '°F' })

test('74 degrees: the numbers either side, what one space is worth, then count on', () => {
  const l = gaugeLesson(thermo(74))
  expect(l.skillId).toBe('read-scale-gauge')
  expect(l.steps[0].figure).toEqual(thermo(74))
  expect(says(l)).toEqual([
    'What temperature does the thermometer show, in degrees?',
    'Find the numbers on each side of the needle. It is between 70 and 80.',
    'Count the spaces from 70 to 80: there are 5. So each space is 10 ÷ 5 = 2 degrees.',
    'Count on from 70 by 2s to the needle: 72, 74.',
    'The thermometer shows 74 degrees.',
  ])
  expect(lines(l)).toEqual(['between 70 and 80', '10 ÷ 5 = 2', '70, 72, 74'])
  expect(answer(l)).toBe('74')
})

test('a kitchen scale counts on by 25s, and a needle on a number is read straight off', () => {
  const l = gaugeLesson({ kind: 'gauge', label: 'Kitchen scale', min: 0, max: 600, step: 25, labelEvery: 100, value: 375, unit: 'g' })
  expect(says(l)).toEqual([
    'How many grams does the kitchen scale show?',
    'Find the numbers on each side of the needle. It is between 300 and 400.',
    'Count the spaces from 300 to 400: there are 4. So each space is 100 ÷ 4 = 25 grams.',
    'Count on from 300 by 25s to the needle: 325, 350, 375.',
    'The kitchen scale shows 375 grams.',
  ])
  const k = gaugeLesson(thermo(80))
  expect(says(k).slice(1)).toEqual(['The needle points right at the 80.', 'The thermometer shows 80 degrees.'])
  expect(answer(k)).toBe('80')
})

test('a gas gauge: the whole tank cut into equal spaces, counted from E', () => {
  const gas = (k: number) => ({ kind: 'gauge' as const, label: 'Gas gauge', min: 0, max: 1, step: 1 / 8, labelEvery: 1 / 2, value: k / 8, unit: 'tank' })
  const l = gaugeLesson(gas(3))
  expect(says(l)).toEqual([
    'The gas gauge goes from E, for empty, to F, for full. What fraction of a tank of gas is left?',
    'From E to F is one whole tank. Count all the spaces: there are 8. So each space is 1/8 of a tank.',
    'Count the spaces from E to the needle: 1, 2, 3. That is 3/8 of a tank.',
    'There is 3/8 of a tank of gas left.',
  ])
  expect(lines(l)).toEqual(['One space = 1/8 tank', '3 spaces = 3/8 tank'])
  expect(answer(l)).toBe('3/8')
  const k = gaugeLesson(gas(6))
  expect(says(k)[3]).toBe('Simplify: 6 and 8 can both be divided by 2. 6/8 = 3/4.')
  expect(answer(k)).toBe('3/4')
})

test('any dial reading is found, in short plain steps', () => {
  const dial = fc.tuple(fc.constantFrom([1, 10], [2, 10], [5, 20], [10, 100], [20, 100], [25, 100], [50, 200]), fc.nat(5), fc.integer({ min: 5, max: 7 }), fc.nat(), fc.boolean())
  fc.assert(fc.property(dial, ([[step, every], m, size, j, scale]) => {
    const min = scale ? 0 : every * (m % 3)
    const max = min + every * size
    const value = min + step * (1 + (j % ((max - min) / step - 1)))
    const l = gaugeLesson(scale ? { kind: 'gauge', label: 'Kitchen scale', min, max, step, labelEvery: every, value, unit: 'g' } : { ...thermo(value), min, max, step, labelEvery: every })
    shortSteps(l)
    expect(answer(l)).toBe(value.toLocaleString('en-US'))
  }))
  fc.assert(fc.property(fc.constantFrom(4, 8), fc.nat(), (parts, j) => {
    const k = 1 + (j % (parts - 1))
    const l = gaugeLesson({ kind: 'gauge', label: 'Gas gauge', min: 0, max: 1, step: 1 / parts, labelEvery: 1 / 2, value: k / parts, unit: 'tank' })
    shortSteps(l)
    const g = gcd(k, parts)
    expect(answer(l)).toBe(`${k / g}/${parts / g}`)
  }))
})
