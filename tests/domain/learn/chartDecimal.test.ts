import fc from 'fast-check'
import { decGridLesson, decMeaningLesson } from '../../../src/domain/learn/chartDecimal'
import { lessonFor } from '../../../src/domain/learn'
import { dec } from '../../../src/domain/decimals'
import { decWords } from '../../../src/domain/items/decimalCommon'
import { speakMath } from '../../../src/domain/speakMath'
import { chartDigits, lastNote, says, shortSteps } from './chartHelpers'

test('thirty-five hundredths: the last digit goes in the named column', () => {
  const l = decMeaningLesson(0, 35, 2)
  expect(l).toMatchObject({ board: 'chart', skillId: 'dec-meaning', title: 'Write thirty-five hundredths as a decimal', columns: ['ones', 'tenths', 'hundredths', 'thousandths'], point: 1 })
  expect(says(l)).toEqual([
    'Write thirty-five hundredths as a decimal. The last word, hundredths, names a column in the place value chart.',
    'After the point the columns are tenths, hundredths and thousandths. The point sits between the ones and the tenths.',
    'The number ends in the hundredths column, so the last digit of 35, the 5, goes there.',
    'Write the other digit of 35 to its left, one in each column.',
    'There are no whole ones, so write 0 in the ones column, in front of the point.',
    'Read the chart from left to right: 0.35.',
    'As a decimal, thirty-five hundredths is 0.35.',
  ])
  expect(l.steps[2]).toEqual({ say: says(l)[2], digits: [{ col: 2, text: '5' }], box: [2, 2] })
  expect(l.steps[3].digits).toEqual([{ col: 1, text: '3' }])
  expect(l.steps[4].digits).toEqual([{ col: 0, text: '0', zero: true }])
  expect(chartDigits(l)).toBe('035 ')
  expect(speakMath(says(l)[6])).toContain('zero point three five')
})

test('empty places get a 0, and "and" stands for the point', () => {
  expect(says(decMeaningLesson(0, 7, 2)).slice(2, 4)).toEqual(['The number ends in the hundredths column, so the 7 goes there.', 'The tenths column is still empty. Write a 0 there to hold the place.'])
  const l = decMeaningLesson(3, 8, 3)
  expect(says(l)[0]).toBe('Write three and eight thousandths as a decimal. The last word, thousandths, names a column in the place value chart.')
  expect(says(l).slice(3)).toEqual([
    'The tenths and hundredths columns are still empty. Write a 0 in each to hold the place.',
    'The word “and” stands for the point. Before it you hear three, so write 3 in the ones column.',
    'Read the chart from left to right: 3.008.',
    'As a decimal, three and eight thousandths is 3.008.',
  ])
  expect(says(decMeaningLesson(0, 1, 3))[0]).toContain('The last word, thousandth, names')
  expect(says(decMeaningLesson(0, 125, 3))[3]).toBe('Write the other digits of 125 to its left, one in each column.')
  expect(() => decMeaningLesson(0, 30, 2)).toThrow()
  expect(() => decMeaningLesson(0, 125, 2)).toThrow()
})

test('the hundred grid: full columns are tenths, the squares left over are hundredths', () => {
  const l = decGridLesson(35)
  expect(says(l)).toEqual([
    'Write thirty-five hundredths as a decimal, this time with a picture. The square is one whole, cut into 100 small squares. Each small square is one hundredth.',
    'Shade 35 small squares, one column at a time. That is thirty-five hundredths.',
    'A full column is 10 small squares, which is one tenth of the whole. 3 columns are full, so there are 3 tenths.',
    '5 more squares are shaded. Those are 5 hundredths.',
    'No whole square is full, so write 0 and the point. Then 3 for the tenths and 5 for the hundredths: 0.35.',
    'As a decimal, thirty-five hundredths is 0.35.',
  ])
  expect(l.steps.map(s => s.grid)).toEqual([0, 35, undefined, undefined, undefined, undefined])
  expect(l.steps[3].note).toBe('3 tenths and 5 hundredths')
  expect(says(decGridLesson(7))[2]).toContain('No column is full, so there are 0 tenths.')
  expect(says(decGridLesson(11)).slice(2, 4)).toEqual(['A full column is 10 small squares, which is one tenth of the whole. 1 column is full, so there is 1 tenth.', '1 more square is shaded. That is 1 hundredth.'])
})

const parts = fc.integer({ min: 1, max: 3 }).chain(places => fc.tuple(fc.integer({ min: 0, max: 9 }), fc.integer({ min: 1, max: 10 ** places - 1 }).filter(p => p % 10 !== 0), fc.constant(places)))

test('property: the decimal read off the chart is the one the words name', () => {
  fc.assert(fc.property(parts, ([whole, part, places]) => {
    const l = decMeaningLesson(whole, part, places)
    const read = chartDigits(l).trim()
    const value = dec(Number(read), places)
    expect(read.length).toBe(places + 1)
    expect(value.units).toBe(whole * 10 ** places + part)
    expect(l.title).toBe(`Write ${decWords(value)} as a decimal`)
    expect(lastNote(l)).toBe(`${read[0]}.${read.slice(1)}`)
    shortSteps(l)
  }))
  fc.assert(fc.property(fc.integer({ min: 1, max: 99 }).filter(h => h % 10 !== 0), h => {
    const l = decGridLesson(h)
    expect(l.steps[1].grid).toBe(h)
    expect(Math.round(Number(lastNote(l)) * 100)).toBe(h)
    shortSteps(l)
  }))
})

test('dec-meaning has four registered examples: the chart, the same number as a picture, then 0s and a whole part', () => {
  expect([0, 1, 2, 3].map(k => [lessonFor('dec-meaning', k)?.title, (lessonFor('dec-meaning', k) as { columns?: string[] }).columns !== undefined])).toEqual([
    ['Write thirty-five hundredths as a decimal', true], ['Write thirty-five hundredths as a decimal', false],
    ['Write seven hundredths as a decimal', true], ['Write three and eight thousandths as a decimal', true],
  ])
})
