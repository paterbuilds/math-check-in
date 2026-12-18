import fc from 'fast-check'
import { changeCountUpLesson, countUpLesson } from '../../../src/domain/learn/countUp'
import { lessonFor } from '../../../src/domain/learn'
import { lastNote, says, shortSteps } from './lineHelpers'

test('64 − 28 by counting up: to the next ten, then to the top number, then add the jumps', () => {
  const l = countUpLesson(64, 28, 'sub-multidigit')
  expect(l).toMatchObject({ board: 'numberline', skillId: 'sub-multidigit', title: '64 − 28', open: true, min: 28, max: 64 })
  expect(says(l)).toEqual([
    'Find 64 − 28 by counting up. Put 28 and 64 on a line. The distance from 28 up to 64 is the answer.',
    'Jump from 28 to the next ten, 30. That is 2.',
    'Now jump from 30 to 64. That is 34.',
    'Add the jumps. 2 + 34 is 36.',
    '64 − 28 is 36.',
  ])
  expect(l.steps[0].points).toEqual([{ at: 28, label: '28' }, { at: 64, label: '64' }])
  expect(l.steps[1]).toMatchObject({ hops: [{ from: 28, to: 30, label: '+2' }], points: [{ at: 30, label: '30' }] })
  expect(l.steps[2].hops).toEqual([{ from: 30, to: 64, label: '+34' }])
  expect(lastNote(l)).toBe('2 + 34 = 36')
})

test('a top number with 0s: every jump lands on a round number', () => {
  const l = countUpLesson(900, 365, 'sub-across-zeros')
  expect(says(l).slice(1)).toEqual([
    'Jump from 365 to the next ten, 370. That is 5.',
    'Now jump from 370 to the next hundred, 400. That is 30.',
    'Now jump from 400 to 900. That is 500.',
    'Add the jumps. 5 + 30 + 500 is 535.',
    '900 − 365 is 535.',
  ])
  // A bottom number already on a ten skips that jump.
  expect(says(countUpLesson(3004, 1280, 'sub-across-zeros')).slice(1, 4)).toEqual([
    'Jump from 1,280 to the next hundred, 1,300. That is 20.',
    'Now jump from 1,300 to the next thousand, 2,000. That is 700.',
    'Now jump from 2,000 to 3,004. That is 1,004.',
  ])
})

test('making change by counting up from the price', () => {
  const l = changeCountUpLesson('10.00', '6.35')
  expect(l).toMatchObject({ skillId: 'money-change', title: '$10.00 − $6.35', open: true })
  expect(says(l)).toEqual([
    'The price is $6.35 and you pay $10.00. Count up from $6.35 to $10.00. The distance between them is the change.',
    'Jump from $6.35 to the next 10 cents, $6.40. That is $0.05.',
    'Now jump from $6.40 to the next dollar, $7.00. That is $0.60.',
    'Now jump from $7.00 to $10.00. That is $3.00.',
    'Add the jumps. $0.05 + $0.60 + $3.00 is $3.65.',
    '$10.00 − $6.35 is $3.65. That is the change.',
  ])
  expect(l.steps[1].hops).toEqual([{ from: 6.35, to: 6.4, label: '+$0.05' }])
})

test('numbers that need fewer than two jumps, or the wrong way round, are refused', () => {
  expect(() => countUpLesson(50, 20, 'sub-multidigit')).toThrow()
  expect(() => countUpLesson(28, 64, 'sub-multidigit')).toThrow()
  expect(() => changeCountUpLesson('5.00', '5.00')).toThrow()
})

test('property: the jumps join up from the bottom number to the top, and add to the answer', () => {
  fc.assert(fc.property(fc.integer({ min: 11, max: 9999 }), fc.integer({ min: 11, max: 9999 }), (x, y) => {
    const [a, b] = [Math.max(x, y), Math.min(x, y)]
    let l
    try { l = countUpLesson(a, b, 'sub-multidigit') } catch { return }
    const hops = l.steps.flatMap(s => s.hops ?? [])
    expect(hops[0].from).toBe(b)
    expect(hops[hops.length - 1].to).toBe(a)
    hops.slice(1).forEach((h, i) => expect(h.from).toBe(hops[i].to))
    expect(hops.reduce((sum, h) => sum + h.to - h.from, 0)).toBe(a - b)
    expect(lastNote(l)).toMatch(new RegExp(` = ${(a - b).toLocaleString('en-US')}$`))
    shortSteps(l)
  }))
  fc.assert(fc.property(fc.integer({ min: 1, max: 4999 }), fc.constantFrom(500, 1000, 2000, 5000), (price, paid) => {
    fc.pre(price < paid)
    let l
    try { l = changeCountUpLesson((paid / 100).toFixed(2), (price / 100).toFixed(2)) } catch { return }
    expect(lastNote(l)).toMatch(new RegExp(` = \\$${((paid - price) / 100).toFixed(2).replace('.', '\\.')}$`))
    shortSteps(l)
  }))
})

test('counting up is registered after borrowing for the three subtraction skills', () => {
  const open = (skill: string): boolean[] => [0, 1, 2, 3, 4, 5].map(k => (lessonFor(skill, k) as { open?: true }).open === true)
  expect(open('sub-multidigit')).toEqual([false, false, false, true, true, false])
  expect(open('money-change')).toEqual([false, false, false, true, true, false])
  expect(lessonFor('sub-across-zeros', 5)?.title).toBe('900 − 365')
})
