import fc from 'fast-check'
import { probFormsLesson, probStoryLesson, probTableLesson } from '../../../src/domain/learn/probability'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

const RAFFLE = { kind: 'dataTable' as const, title: 'Raffle tickets sold', columns: ['Seller', 'Tickets'], rows: [['Ana', '12'], ['Ben', '18'], ['Carla', '10']] }

test('a story: what you want over all the outcomes', () => {
  const l = probStoryLesson('A raffle sold 200 tickets. Rosa bought 9 of them. One winning ticket is drawn at random. What is the probability Rosa wins? Answer as a fraction.', 9, 200, 'tickets Rosa bought', 'tickets sold')
  expect(l.skillId).toBe('probability')
  expect(says(l).slice(1)).toEqual([
    'Probability is the number of outcomes you want over the number of all the outcomes.',
    'The outcomes you want: tickets Rosa bought, 9. All the outcomes: tickets sold, 200.',
    'So the probability is 9/200. It does not simplify.',
    'The probability is 9/200.',
  ])
  expect(lines(l)).toEqual(['P = want over all', 'want: 9, all: 200', 'P = 9/200'])
  expect(lastFresh(l)).toBe('9/200')
  expect(() => probStoryLesson('Q', 0, 5, 'a', 'b')).toThrow()
})

test('a table with no total: add every row, then simplify', () => {
  const l = probTableLesson('The table shows raffle tickets sold. One winning ticket is drawn at random. What is the probability it was sold by Carla? Answer as a fraction.', RAFFLE, 'Carla')
  expect(l.steps[0].figure).toEqual(RAFFLE)
  expect(says(l).slice(1)).toEqual([
    'The outcomes you want are in the Carla row: 10.',
    'All the outcomes: the table has no total, so add every row. 12 + 18 + 10 = 40.',
    'So the probability is 10/40.',
    'Simplify: divide the top and the bottom by 10. 10/40 = 1/4.',
    'The probability is 1/4.',
  ])
  expect(lines(l)).toEqual(['Carla: 10', '12 + 18 + 10 = 40', 'P = 10/40', '10 ÷ 10 over 40 ÷ 10 = 1/4'])
  expect(lastFresh(l)).toBe('1/4')
})

test('a fraction, a decimal and a percent', () => {
  const l = probFormsLesson('An event happens in 6 out of 8 equally likely outcomes. What is the probability, as a fraction, a decimal and a percent?', 6, 8)
  expect(says(l).slice(1)).toEqual([
    'So the probability is 6/8.',
    'Simplify: divide the top and the bottom by 2. 6/8 = 3/4.',
    'To change it to a decimal, divide the top by the bottom: 3 ÷ 4 = 0.75.',
    'To change the decimal to a percent, multiply by 100: 0.75 × 100 = 75%.',
    'The probability is 3/4, which is 0.75 or 75%.',
  ])
  expect(lastFresh(l)).toBe('75%')
  expect(() => probFormsLesson('Q', 1, 3)).toThrow()
})

test('property: the board\'s fraction is want/total in simplest form, and every step is short', () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 500 }), fc.nat(), (total, k) => {
    const want = 1 + (k % (total - 1))
    const l = probStoryLesson('Q?', want, total, 'wins', 'tickets')
    const [top, bottom] = lastFresh(l).split('/').map(Number)
    expect(top * total).toBe(want * bottom)
    const g = (a: number, b: number): number => (b ? g(b, a % b) : a)
    expect(g(top, bottom)).toBe(1); shortSteps(l)
  }))
})
