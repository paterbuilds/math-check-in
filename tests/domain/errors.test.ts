import { describe, expect, test } from 'vitest'
import { classifyError } from '../../src/domain/errors/classify'
import { apply } from '../../src/domain/items/facts'
import { generateItem, registerAllTemplates } from '../../src/domain/items'
import type { Item, Op } from '../../src/domain/types'

const typed = (a: number, b: number, op: Op, skillId: string): Item => ({
  id: 't', skillId, format: 'symbolic', prompt: `${a} ${op} ${b} = ?`, speak: '',
  answer: { kind: 'number', value: apply(a, b, op) }, operands: { a, b, op }, seed: 1, templateId: 't',
})
const add = (a: number, b: number): Item => typed(a, b, '+', 'add-multidigit')
const mul = (a: number, b: number): Item => typed(a, b, '×', 'mul-multidigit')
const digitsItem = (s: string): Item => ({
  id: 'd', skillId: 'write-numbers', format: 'word', prompt: '', speak: '', answer: { kind: 'digits', value: s }, seed: 1, templateId: 'd',
})

describe('classifyError', () => {
  test('regrouping: carry dropped', () => expect(classifyError(add(47, 38), '75')).toBe('regrouping'))
  test('regrouping: borrow skipped in subtraction', () => expect(classifyError(typed(52, 38, '-', 'sub-multidigit'), '26')).toBe('regrouping'))
  test('placeValue: partial products not shifted', () => expect(classifyError(mul(23, 14), '115')).toBe('placeValue'))
  test('placeValue: shifted by ten', () => expect(classifyError(add(47, 38), '850')).toBe('placeValue'))
  test('fact: one fact off (factSlip)', () => expect(classifyError(mul(7, 8), '63')).toBe('fact'))
  test('fact: one row off in a single-digit fact', () => expect(classifyError(mul(7, 8), '48')).toBe('fact'))
  test('concept: different operation', () => expect(classifyError(add(47, 38), '9')).toBe('concept'))
  test('concept: multiplied instead of added', () => expect(classifyError(add(47, 38), '1786')).toBe('concept'))
  test('lostTrack: far fewer digits', () => expect(classifyError(mul(4821, 3076), '48')).toBe('lostTrack'))
  test('lostTrack: empty or unparseable', () => {
    expect(classifyError(add(47, 38), '')).toBe('lostTrack')
    expect(classifyError(add(47, 38), 'abc')).toBe('lostTrack')
  })
  test('unknown: nothing matches', () => expect(classifyError(add(47, 38), '91')).toBe('unknown'))
  test('typed number with a comma is parsed', () => expect(classifyError(add(47, 38), '8,50')).toBe('placeValue'))
  test('a check never matches the correct answer itself', () => {
    // 12 + 13: no carry happens, so noCarry equals the correct answer
    expect(classifyError(add(12, 13), '25')).toBe('unknown')
  })
  test('digits items: dropped zero, extra zero, shift', () => {
    expect(classifyError(digitsItem('4006'), '406')).toBe('placeValue')
    expect(classifyError(digitsItem('4006'), '40006')).toBe('placeValue')
    expect(classifyError(digitsItem('4006'), '40060')).toBe('placeValue')
    expect(classifyError(digitsItem('4006'), '4')).toBe('lostTrack')
    expect(classifyError(digitsItem('4006'), '04006')).toBe('placeValue')
    expect(classifyError(digitsItem('4006'), '4060')).toBe('unknown')
  })
  test('choice items use the chosen choice error', () => {
    const item: Item = { ...digitsItem('1'), answer: { kind: 'choice', choiceId: 'a' }, choices: [{ id: 'a', label: '1' }, { id: 'b', label: '2', error: 'fact' }, { id: 'c', label: '3' }] }
    expect(classifyError(item, 'b')).toBe('fact')
    expect(classifyError(item, 'c')).toBe('unknown')
    expect(classifyError(item, 'zzz')).toBe('unknown')
  })
})

describe('generated typed items carry operands', () => {
  registerAllTemplates()
  const skills = ['add-facts', 'sub-facts', 'mul-facts', 'div-facts', 'add-multidigit', 'sub-multidigit', 'sub-across-zeros', 'mul-multidigit', 'div-long']
  test('operands are set and match the answer key', () => {
    let seen = 0
    for (const skillId of skills) {
      for (let seed = 1; seed <= 40; seed++) {
        const item = generateItem(skillId, { seed, choices: 3 })
        if (item.answer.kind !== 'number') continue
        seen++
        expect(item.operands, `${item.id}`).toBeDefined()
        const { a, b, op } = item.operands!
        expect(apply(a, b, op), `${item.id}`).toBe(item.answer.value)
      }
    }
    expect(seen).toBeGreaterThan(100)
  })
})
