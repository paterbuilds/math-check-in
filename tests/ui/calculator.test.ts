import fc from 'fast-check'
import { CALC_START, calcStep, calcShown, MAX_DISPLAY } from '../../src/ui/student/Calculator'
import type { CalcState } from '../../src/ui/student/Calculator'

/** Presses each key in turn ("1 . 2 + 3 ="), from a fresh calculator unless `from` is given. */
const press = (keys: string, from: CalcState = CALC_START): CalcState => keys.split(' ').reduce(calcStep, from)
const shows = (keys: string): string => calcShown(press(keys))

describe('calcStep (Stage 3 §12: first real use of the calculator)', () => {
  test('starts at 0', () => {
    expect(calcShown(CALC_START)).toBe('0')
  })

  test('a second point is ignored: 1 . 2 . 3 shows 1.23', () => {
    expect(shows('1 . 2 . 3')).toBe('1.23')
  })

  test('a point first shows a leading 0', () => {
    expect(shows('. 5')).toBe('0.5')
  })

  test('a leading 0 is replaced by the next digit', () => {
    expect(shows('0 0 7')).toBe('7')
  })

  test('chained operations work left to right, like a basic calculator: 2 + 3 × 4 = shows 20', () => {
    expect(shows('2 + 3 ×')).toBe('5')
    expect(shows('2 + 3 × 4 =')).toBe('20')
  })

  test('0.1 + 0.2 = shows 0.3', () => {
    expect(shows('0 . 1 + 0 . 2 =')).toBe('0.3')
    expect(shows('1 . 1 × 1 . 1 =')).toBe('1.21')
    expect(shows('3 − 5 =')).toBe('−2')
  })

  test('5 ÷ 0 = shows "Can\'t divide by 0", and the next digit starts fresh', () => {
    const s = press('5 ÷ 0 =')
    expect(calcShown(s)).toBe('Can’t divide by 0')
    expect(calcShown(calcStep(s, '7'))).toBe('7')
    expect(calcShown(press('7 + 1 =', s))).toBe('8')
    // An operator after the message does nothing; a point starts fresh too.
    expect(calcShown(calcStep(s, '+'))).toBe('Can’t divide by 0')
    expect(calcShown(calcStep(s, '.'))).toBe('0.')
  })

  test('divide by 0 inside a chain shows the message too', () => {
    expect(shows('5 ÷ 0 +')).toBe('Can’t divide by 0')
  })

  test('a new digit after = starts a new number; an operator after = carries on from the result', () => {
    expect(shows('2 + 3 = 4')).toBe('4')
    expect(shows('2 + 3 = × 2 =')).toBe('10')
  })

  test('pressing a second operator replaces the first', () => {
    expect(shows('6 + × 2 =')).toBe('12')
  })

  test('Clear starts over', () => {
    expect(shows('6 + 2 Clear')).toBe('0')
    expect(shows('6 + 2 Clear 3 =')).toBe('3')
    expect(calcShown(calcStep(press('5 ÷ 0 ='), 'Clear'))).toBe('0')
  })

  test('typing stops at 12 characters', () => {
    expect(shows('1 2 3 4 5 6 7 8 9 0 1 2 3 4')).toBe('123456789012')
    expect(shows('0 . 1 2 3 4 5 6 7 8 9 0 1 2')).toBe('0.1234567890')
  })

  test('results are rounded to fit: 1 ÷ 3 = and 2 ÷ 3 =', () => {
    expect(shows('1 ÷ 3 =')).toBe('0.3333333333')
    expect(shows('2 ÷ 3 =')).toBe('0.6666666667')
    expect(shows('0 − 1 ÷ 3 =')).toBe('−0.333333333')
    expect(shows('1 2 3 4 5 6 . 7 8 9 × 1 . 0 0 0 0 1 =')).toBe('123458.02357')
  })

  test('chaining keeps the full value, not the rounded display: 100 ÷ 3 × 3 = and 100 ÷ 3 = × 3 = show 100', () => {
    expect(shows('1 0 0 ÷ 3 ×')).toBe('33.333333333')
    expect(shows('1 0 0 ÷ 3 × 3 =')).toBe('100')
    expect(shows('1 0 0 ÷ 3 = × 3 =')).toBe('100')
    expect(shows('2 ÷ 3 = × 3 =')).toBe('2')
    // A number typed after = replaces the kept value.
    expect(shows('1 0 0 ÷ 3 = 5 × 3 =')).toBe('15')
    expect(shows('1 0 0 ÷ 3 = + 0 =')).toBe('33.333333333')
  })

  test('negative results show a real minus sign', () => {
    expect(shows('2 − 9 =')).toBe('−7')
    expect(shows('2 − 9 = × 2 =')).toBe('−14')
  })

  test('a result too big for the display shows a message', () => {
    expect(shows('9 9 9 9 9 9 9 9 9 9 9 9 × 1 0 =')).toBe('Too big to show')
    expect(calcShown(calcStep(press('9 9 9 9 9 9 9 9 9 9 9 9 × 1 0 ='), '4'))).toBe('4')
  })

  test('property: the display never exceeds 12 characters', () => {
    const key = fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '+', '−', '×', '÷', '=', 'Clear')
    fc.assert(fc.property(fc.array(key, { maxLength: 60 }), keys => {
      let s = CALC_START
      for (const k of keys) {
        s = calcStep(s, k)
        expect(s.display.length).toBeLessThanOrEqual(MAX_DISPLAY)
        if (s.message === null) expect(s.display).toMatch(/^-?\d+(\.\d*)?$/)
      }
    }), { numRuns: 500 })
  })

  test('calcStep is pure: the old state is never changed', () => {
    const s = press('2 +')
    const copy = JSON.stringify(s)
    calcStep(s, '3'); calcStep(s, '='); calcStep(s, 'Clear')
    expect(JSON.stringify(s)).toBe(copy)
  })
})
