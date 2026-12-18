import fc from 'fast-check'
import { chooseUnitLesson, UNIT_FACTS } from '../../../src/domain/learn/unitChoose'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

test('a kitchen table: lengths only, then by size, feet', () => {
  const l = chooseUnitLesson({
    thing: 'the length of a kitchen table', choices: ['inches', 'feet', 'miles', 'pounds'], right: 'feet',
    reason: 'A kitchen table is a few feet long. In inches the number is big, and in miles it is a tiny part of 1.',
  })
  expect(l.skillId).toBe('units-choose')
  expect(l.title).toBe('Which unit makes the most sense for measuring the length of a kitchen table?')
  expect(says(l)).toEqual([
    'Which unit makes the most sense for measuring the length of a kitchen table? The choices are inches, feet, miles and pounds.',
    'First, what is being measured? A length. Pounds measure weight, so cross them out.',
    'Now think about size. An inch is about the width of a thumb. A foot is about the length of a sheet of paper. A mile is about a 20-minute walk.',
    'A kitchen table is a few feet long. In inches the number is big, and in miles it is a tiny part of 1.',
    'Feet make the most sense for the length of a kitchen table.',
  ])
  expect(lines(l)).toEqual(['inches, feet, miles, pounds', 'Length: inches, feet, miles', 'feet'])
  expect(lastFresh(l)).toBe('feet')
  expect(l.steps[0].figure).toBeUndefined()
})

test('two kinds crossed out, and a dial question opens with its dial', () => {
  const l = chooseUnitLesson({
    thing: 'the weight of a loaded truck', choices: ['tons', 'ounces', 'inches', 'cups'], right: 'tons', reason: 'A loaded truck is much heavier than a car, so tons.',
  })
  expect(says(l)[1]).toBe('First, what is being measured? A weight. Inches measure length and cups measure liquid, so cross them out.')
  expect(lines(l)[1]).toBe('Weight: ounces, tons')
  const dial = { kind: 'gauge' as const, label: 'Bathroom scale', min: 0, max: 300, step: 10, labelEvery: 50, value: 170, unit: '' }
  const k = chooseUnitLesson({
    question: 'A man steps on a bathroom scale. Which unit is the bathroom scale most likely showing?', thing: 'a bathroom scale',
    choices: ['pounds', 'ounces', 'tons', 'feet'], right: 'pounds', figure: dial, reason: 'The needle is at 170. A man who weighs 170 ounces or 170 tons makes no sense. 170 pounds does.',
  })
  expect(k.steps[0].figure).toEqual(dial)
  expect(says(k)[0]).toBe('A man steps on a bathroom scale. Which unit is the bathroom scale most likely showing? The choices are pounds, ounces, tons and feet.')
  expect(says(k)[2]).toBe('Now think about size. An ounce is about a slice of bread. A pound is about a loaf of bread. A small car weighs about 1 ton.')
  expect(says(k)[1]).toBe('First, what is being measured? A weight. Feet measure length, so cross them out.')
  expect(says(k)[4]).toBe('Pounds make the most sense for a bathroom scale.')
  expect(() => chooseUnitLesson({ thing: 'x', choices: ['feet', 'parsecs'], right: 'feet', reason: 'r' })).toThrow()
})

const units = Object.keys(UNIT_FACTS)

test('any set of choices crosses out exactly the other kinds and ends on the right unit', () => {
  fc.assert(fc.property(fc.uniqueArray(fc.constantFrom(...units), { minLength: 2, maxLength: 4 }), fc.nat(), (choices, n) => {
    const right = choices[n % choices.length]
    const l = chooseUnitLesson({ thing: 'something', choices, right, reason: 'It fits.' })
    shortSteps(l)
    expect(lastFresh(l)).toBe(right)
    const kept = choices.filter(c => UNIT_FACTS[c].kind === UNIT_FACTS[right].kind)
    expect(lines(l)).toContain(kept.length === choices.length ? lines(l)[0] : `${UNIT_FACTS[right].kind[0].toUpperCase()}${UNIT_FACTS[right].kind.slice(1)}: ${[...kept].sort((a, b) => UNIT_FACTS[a].size - UNIT_FACTS[b].size).join(', ')}`)
  }))
})
