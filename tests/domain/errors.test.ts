import { describe, expect, test } from 'vitest'
import { classifyError } from '../../src/domain/errors/classify'
import { apply } from '../../src/domain/items/facts'
import { generateItem, registerAllTemplates } from '../../src/domain/items'
import { parseFraction } from '../../src/domain/answers'
import { addF, divF, mulF, subF } from '../../src/domain/fractions'
import type { Frac, Item, Op } from '../../src/domain/types'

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

describe('classifyError: fractions', () => {
  const F = (whole: number, num: number, den: number): Frac => ({ whole, num, den })
  const fracItem = (value: Frac, extra: Partial<Extract<Item['answer'], { kind: 'fraction' }>> = {}, ops?: Item['fracOperands']): Item => ({
    id: 'f', skillId: 'frac-add-sub-unlike', format: 'symbolic', prompt: '', speak: '',
    answer: { kind: 'fraction', value, ...extra }, ...(ops ? { fracOperands: ops } : {}), seed: 1, templateId: 'f',
  })
  const op = (a: Frac, b: Frac, o: Op): Item => {
    const v = { '+': addF, '-': subF, '×': mulF, '÷': divF }[o](a, b)
    return fracItem(v, {}, { a, b, op: o })
  }

  test('added across is wholeNumberThinking', () => {
    expect(classifyError(op(F(0, 1, 2), F(0, 1, 3), '+'), '2/5')).toBe('wholeNumberThinking')
    expect(classifyError(op(F(0, 2, 5), F(0, 3, 6), '+'), '5/11')).toBe('wholeNumberThinking')
  })
  test('subtracted across is wholeNumberThinking', () => expect(classifyError(op(F(0, 3, 4), F(0, 1, 2), '-'), '2/2')).toBe('wholeNumberThinking'))
  test('inverting the dividend is wholeNumberThinking (R4)', () => expect(classifyError(op(F(0, 2, 3), F(0, 4, 5), '÷'), '6/5')).toBe('wholeNumberThinking'))
  test('unparsable or empty is lostTrack', () => {
    expect(classifyError(op(F(0, 1, 2), F(0, 1, 3), '+'), '')).toBe('lostTrack')
    expect(classifyError(op(F(0, 1, 2), F(0, 1, 3), '+'), 'x/y')).toBe('lostTrack')
  })
  test('not simplified where required is concept', () => expect(classifyError(fracItem(F(0, 3, 4), { mustSimplify: true }), '6/8')).toBe('concept'))
  test('the wrong form is concept (R5)', () => expect(classifyError(fracItem(F(1, 3, 4), { form: 'mixed' }), '7/4')).toBe('concept'))
  test('a different operation is concept', () => expect(classifyError(op(F(0, 2, 3), F(0, 3, 4), '×'), '17/12')).toBe('concept'))
  test('one fact off by one is fact', () => expect(classifyError(op(F(0, 1, 4), F(0, 1, 6), '+'), '11/24')).toBe('fact'))
  test('no match is unknown', () => expect(classifyError(op(F(0, 1, 4), F(0, 1, 6), '+'), '9/10')).toBe('unknown'))
  test('without operands only the form checks apply', () => expect(classifyError(fracItem(F(0, 3, 4)), '1/2')).toBe('unknown'))

  test('every tagged operation distractor, typed as text, classifies to its own tag', () => {
    const unmatched: string[] = []
    let checked = 0
    for (const skillId of ['frac-add-sub-like', 'frac-add-sub-unlike', 'frac-add-sub-mixed', 'frac-multiply', 'frac-divide']) {
      for (let seed = 1; seed <= 300; seed++) {
        const item = generateItem(skillId, { seed, choices: 4 })
        if (item.answer.kind !== 'choice' || !item.fracOperands) continue
        const right = parseFraction(item.choices!.find(c => c.id === (item.answer as { choiceId: string }).choiceId)!.label)!
        const typedItem: Item = { ...item, answer: { kind: 'fraction', value: right }, choices: undefined }
        for (const c of item.choices!) {
          if (!c.error || c.error === 'unknown') continue
          checked++
          const got = classifyError(typedItem, c.label)
          if (got !== c.error) unmatched.push(`${skillId} seed ${seed}: ${item.prompt} typed ${c.label}: ${got}, wanted ${c.error}`)
        }
      }
    }
    expect(checked).toBeGreaterThan(100)
    expect(unmatched).toEqual([])
  })
})
