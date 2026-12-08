import { normalizeNumber, isCorrect } from '../../src/domain/answers'
import type { Item } from '../../src/domain/types'

test.each([['1,200', 1200], ['1 200', 1200], ['1200.', 1200], [' 36 ', 36], ['-5', -5], ['abc', null], ['', null], ['1.5', null], ['12..', null]] as [string, number | null][])
  ('normalizeNumber(%s) = %s', (raw, out) => expect(normalizeNumber(raw)).toBe(out))

test('digits answers keep leading zeros', () => {
  const item = { answer: { kind: 'digits', value: '4006' } } as Item
  expect(isCorrect(item, '4006')).toBe(true)
  expect(isCorrect(item, '04006')).toBe(false)
  expect(isCorrect(item, '4,006')).toBe(true)
})
test('number answers compare normalized values', () => {
  const item = { answer: { kind: 'number', value: 1200 } } as Item
  expect(isCorrect(item, '1,200.')).toBe(true)
  expect(isCorrect(item, '1201')).toBe(false)
  expect(isCorrect(item, 'abc')).toBe(false)
})
test('choice answers compare choice id', () => {
  const item = { answer: { kind: 'choice', choiceId: 'b' } } as Item
  expect(isCorrect(item, 'b')).toBe(true)
  expect(isCorrect(item, 'a')).toBe(false)
})

test.each([['$450', 450], ['$1,200', 1200], [' $36 ', 36], ['$ 5', 5], ['$$5', null], ['5$', null], ['$', null]] as [string, number | null][])
  ('number answers accept one leading dollar sign: %s', (raw, out) => expect(normalizeNumber(raw)).toBe(out))
test('number item accepts $ but digits item does not', () => {
  expect(isCorrect({ answer: { kind: 'number', value: 450 } } as Item, '$450')).toBe(true)
  expect(isCorrect({ answer: { kind: 'digits', value: '450' } } as Item, '$450')).toBe(false)
})
