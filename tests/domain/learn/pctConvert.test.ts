import fc from 'fast-check'
import { decToPctLesson, fracToPctLesson, pctToDecLesson, pctToFracLesson } from '../../../src/domain/learn/pctConvert'
import { gcd } from '../../../src/domain/learn/fracSimplify'
import { lessonFor } from '../../../src/domain/learn'
import type { LinesLesson } from '../../../src/domain/learn/types'
import { lastLine, lines, says, shortSteps } from './fracHelpers'

const hops = (l: LinesLesson) => l.steps.find(s => s.hops)!.hops

test('35% as a decimal: divide by 100, the point hops 2 places left', () => {
  const l = pctToDecLesson('35')
  expect(l).toMatchObject({ board: 'lines', skillId: 'pct-convert', title: '35% as a decimal' })
  expect(says(l)).toEqual([
    'Write 35% as a decimal. Percent means out of 100, so divide by 100 and drop the % sign.',
    'The point of 35 is at its end. Dividing by 100 moves it 2 places to the left. Hop it 2 places. Write a 0 in front of the point.',
    'The point has moved 2 places. 35% = 0.35.',
    '35% = 0.35.',
  ])
  expect(lines(l)).toEqual(['35%', '0.35'])
  expect(hops(l)).toEqual({ digits: '035', from: 3, to: 1, zeros: [0, 0] })
  expect(hops(pctToDecLesson('5'))).toEqual({ digits: '005', from: 3, to: 1, zeros: [0, 1] })
  expect(says(pctToDecLesson('5'))[1]).toContain('Write a 0 in the empty place and one in front of the point.')
  expect(lines(pctToDecLesson('12.5'))[1]).toBe('0.125')
  expect(says(pctToDecLesson('12.5'))[1]).toBe('Dividing by 100 moves the point 2 places to the left. Hop it 2 places. Write a 0 in front of the point.')
  expect(lines(pctToDecLesson('135'))[1]).toBe('1.35')
  expect(hops(pctToDecLesson('135'))).toEqual({ digits: '135', from: 3, to: 1 })
  shortSteps(l)
})

test('0.6 as a percent: multiply by 100, the point hops 2 places right', () => {
  const l = decToPctLesson('0.6')
  expect(says(l)).toEqual([
    'Write 0.6 as a percent. A percent is out of 100, so multiply by 100 and write the % sign.',
    'Multiplying by 100 moves the point 2 places to the right. Hop it 2 places. Write a 0 in the empty place.',
    'The point is now at the end, so it is not written. 0.6 = 60%.',
    '0.6 = 60%.',
  ])
  expect(lines(l)).toEqual(['0.6', '60%'])
  expect(hops(l)).toEqual({ digits: '060', from: 1, to: 3, zeros: [2, 2] })
  expect(lines(decToPctLesson('0.125'))[1]).toBe('12.5%')
  expect(says(decToPctLesson('0.125'))[2]).toBe('0.125 = 12.5%.')
  expect(lines(decToPctLesson('1.5'))[1]).toBe('150%')
  expect(() => decToPctLesson('35')).toThrow()
})

test('45% as a fraction: over 100, then simplest form', () => {
  const l = pctToFracLesson(45)
  expect(says(l)).toEqual([
    'Write 45% as a fraction. Percent means out of 100.',
    'So 45% is 45 out of 100. Write 45 on top and 100 on the bottom.',
    '5 goes into both 45 and 100. Divide both by 5 to get the simplest form.',
    '45% = 9/20.',
  ])
  expect(lines(l)).toEqual(['45%', '45/100', '9/20'])
  expect(lines(pctToFracLesson(7))).toEqual(['7%', '7/100'])
  expect(() => pctToFracLesson(100)).toThrow()
})

test('3/4 as a percent: make the bottom number 100', () => {
  const l = fracToPctLesson(3, 4)
  expect(says(l)).toEqual([
    'Write 3/4 as a percent. Percent means out of 100, so make the bottom number 100.',
    '100 is 4 × 25, so multiply the top and bottom by 25. 3 × 25 = 75 and 4 × 25 = 100.',
    '75/100 is 75 out of 100, which is 75%.',
    '3/4 = 75%.',
  ])
  expect(lines(l)).toEqual(['3/4', '75/100', '75%'])
  expect(() => fracToPctLesson(1, 3)).toThrow()
})

test('property: each way lands on the same amount', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 999 }), fc.integer({ min: 1, max: 99 }), (t, p) => {
    const pct = `${Math.floor(t / 10)}${t % 10 ? `.${t % 10}` : ''}`
    const d = pctToDecLesson(pct)
    expect(Number(lastLine(d)[0].text)).toBeCloseTo(t / 1000, 9)
    const back = decToPctLesson(lastLine(d)[0].text)
    expect(lastLine(back)[0].text).toBe(`${pct}%`)
    const f = pctToFracLesson(p)
    const g = gcd(p, 100)
    expect(lines(f).pop()).toBe(`${p / g}/${100 / g}`)
    for (const l of [d, back, f]) shortSteps(l)
  }))
})

test('pct-convert has four examples, one each way', () => {
  expect([0, 1, 2, 3].map(n => lessonFor('pct-convert', n)!.title)).toEqual(['35% as a decimal', '0.6 as a percent', '45% as a fraction', '3/4 as a percent'])
})
