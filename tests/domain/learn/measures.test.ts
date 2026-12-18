import fc from 'fast-check'
import { meanBalanceLesson, meanLesson, medianCountLesson, medianCrossLesson, modeDotLesson, modeListLesson, rangeLesson } from '../../../src/domain/learn/measures'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

const CAFE = { kind: 'dotPlot' as const, label: 'Hours worked', min: 3, max: 11, values: [3, 4, 4, 4, 7, 7, 7, 7, 8, 10, 10] }
const CAFE2 = { kind: 'dotPlot' as const, label: 'Hours worked', min: 6, max: 11, values: [7, 8, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11] }

test('mode on a dot plot: the tallest stack', () => {
  const l = modeDotLesson('The dot plot shows how many hours each worker at a cafe worked on Saturday. What is the mode?', CAFE)
  expect(l.skillId).toBe('mode-range')
  expect(l.steps[0].figure).toEqual(CAFE)
  expect(says(l).slice(1)).toEqual([
    'Each dot stands for one number in the data. The mode is the number that comes up most often: the tallest stack of dots.',
    'Count the dots in each stack: 3 has 1, 4 has 3, 7 has 4, 8 has 1, 10 has 2.',
    'The tallest stack is over 7, with 4 dots.',
    'The mode is 7.',
  ])
  expect(lines(l)).toEqual(['Mode: 7'])
})

test('mode and range of a list: in order first', () => {
  const m = modeListLesson('Find the mode: 9, 15, 5, 6, 11, 10, 12, 11', [9, 15, 5, 6, 11, 10, 12, 11])
  expect(says(m).slice(1)).toEqual([
    'Put the numbers in order, smallest first: 5, 6, 9, 10, 11, 11, 12, 15.',
    'Now the same numbers sit together. 11 comes 2 times, more than any other number.',
    'The mode is 11.',
  ])
  const r = rangeLesson('Tia worked 6, 5, 4, 8, 7, 10, 9 and 7 hours on her shifts this week. What is the range of her hours?', [6, 5, 4, 8, 7, 10, 9, 7], 'hours')
  expect(lines(r)).toEqual(['4, 5, 6, 7, 7, 8, 9, 10', '10 − 4 = 6'])
  expect(says(r)[says(r).length - 1]).toBe('The range is 6 hours.')
  expect(() => modeListLesson('Q', [1, 2, 3])).toThrow()
  expect(() => modeListLesson('Q', [1, 1, 2, 2])).toThrow()
})

test('median by crossing off, odd and even', () => {
  const o = medianCrossLesson('Find the median: 21, 13, 30, 14, 16', [21, 13, 30, 14, 16])
  expect(l(o)).toEqual([
    'Put the numbers in order, smallest first: 13, 14, 16, 21, 30.',
    'Cross off the smallest and the largest: 13 and 30. Left: 14, 16, 21.',
    'Cross off the smallest and the largest: 14 and 21. Left: 16. One number is left in the middle.',
    'The median is 16.',
  ])
  expect(lines(o)).toEqual(['13, 14, 16, 21, 30', 'Left: 14, 16, 21', 'Median: 16'])
  const e = medianCrossLesson('The four cooks at a diner worked 33, 30, 45 and 38 hours last week. What is the median number of hours?', [33, 30, 45, 38], 'hours')
  expect(l(e).slice(2)).toEqual([
    'Two numbers are left in the middle: 33 and 38. The median is halfway between them.',
    'Add them and divide by 2: 33 + 38 = 71, and 71 ÷ 2 = 35.5.',
    'The median is 35.5 hours.',
  ])
  expect(lastFresh(e)).toBe('35.5')
})
const l = (x: ReturnType<typeof medianCrossLesson>): string[] => says(x).slice(1)

test('median by counting to the middle, on a list and on a dot plot', () => {
  const c = medianCountLesson('Find the median: 21, 13, 30, 14, 16', [21, 13, 30, 14, 16])
  expect(says(c).slice(1)).toEqual([
    'There are 5 numbers. The middle one is number (5 + 1) ÷ 2 = 3 in order.',
    'Put the numbers in order, smallest first: 13, 14, 16, 21, 30.',
    'Count along the list to number 3: 13, 14, 16.',
    'The median is 16.',
  ])
  const d = medianCountLesson('The dot plot shows how many hours each worker at a cafe worked on Saturday. What is the median?', CAFE2)
  expect(says(d)[2]).toBe('Count the dots from the left, stack by stack: 7 brings it to 1, 8 brings it to 5, 9 brings it to 8. Dot number 7 is in the 9 stack.')
  expect(lastFresh(d)).toBe('9')
  expect(() => medianCountLesson('Q', [1, 2, 3, 4])).toThrow()
})

test('mean: add, count, divide; money to the cent; evening out', () => {
  const m = meanLesson('Find the mean: 97, 72, 56', [97, 72, 56])
  expect(says(m).slice(1)).toEqual(['Add all the numbers: 97 + 72 + 56 = 225.', 'Count how many numbers there are: 3.', 'Divide the total by how many: 225 ÷ 3 = 75.', 'The mean is 75.'])
  const c = meanLesson('Marcus\'s electric bills for the last three months were $96.50, $101.96 and $81.59. What was his mean monthly bill?', [9650, 10196, 8159], true)
  expect(says(c)[1]).toBe('Use the calculator. Add all the numbers: $96.50 + $101.96 + $81.59 = $280.05.')
  expect(lastFresh(c)).toBe('$93.35')
  const b = meanBalanceLesson('Ana worked 8, 5, 6 and 9 hours on four shifts. What is the mean number of hours?', [8, 5, 6, 9])
  expect(says(b).slice(1)).toEqual([
    'Even them out: move from the bigger numbers to the smaller ones until every number is the same.',
    'Move 2 from the 9 to the 5. Now they are 8, 7, 6, 7.',
    'Move 1 from the 8 to the 6. Now they are 7, 7, 7, 7.',
    'Every number is 7. Check: 8 + 5 + 6 + 9 = 28, and 28 ÷ 4 = 7.',
    'The mean is 7.',
  ])
  expect(lines(b)).toEqual(['8, 5, 6, 9', '8, 7, 6, 7', '7, 7, 7, 7', 'Mean: 7'])
})

test('property: the measures on the board match the data, and every step is short', () => {
  fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 60 }), { minLength: 3, maxLength: 9 }), xs => {
    const s = [...xs].sort((a, b) => a - b), n = xs.length
    const med = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2
    const c = medianCrossLesson('Q', xs)
    expect(Number(lastFresh(c))).toBe(med); shortSteps(c)
    if (n % 2) { const k = medianCountLesson('Q', xs); expect(Number(lastFresh(k))).toBe(med); shortSteps(k) }
    const r = rangeLesson('Q', xs)
    expect(Number(lastFresh(r))).toBe(s[n - 1] - s[0]); shortSteps(r)
    const t = xs.reduce((a, b) => a + b, 0)
    const ys = [...xs.slice(0, -1), xs[n - 1] + (n - (t % n)) % n]
    const b = meanBalanceLesson('Q', ys)
    expect(Number(lastFresh(b))).toBe(ys.reduce((a, x) => a + x, 0) / n)
    for (const st of b.steps) expect(st.say).not.toContain('!')
  }))
})
