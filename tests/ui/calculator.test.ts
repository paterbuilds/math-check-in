// @vitest-environment jsdom
import fc from 'fast-check'
import { h } from 'preact'
import { cleanup, fireEvent, render, screen } from '@testing-library/preact'
import { CALC_START, calcStep, calcShown, Calculator, MAX_DISPLAY } from '../../src/ui/student/Calculator'
import type { CalcState } from '../../src/ui/student/Calculator'
import { Question } from '../../src/ui/student/Question'
import { DEFAULT_SETTINGS } from '../../src/ui/student/session'
import type { Item } from '../../src/domain/types'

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

describe('Stage 5 keys: √, x² and π (spec §8.2)', () => {
  test('49 √ shows 7, at once (no = needed)', () => {
    expect(shows('4 9 √')).toBe('7')
  })

  test('2 √ shows as many places as fit the 12-character display', () => {
    expect(shows('2 √')).toBe('1.4142135624')
  })

  test('2 √ x² = gives 2: chaining keeps the full value of the root', () => {
    expect(shows('2 √ x²')).toBe('2')
    expect(shows('2 √ x² =')).toBe('2')
    expect(shows('2 √ × 2 √ =')).toBe('2')
  })

  test('5 x² shows 25', () => {
    expect(shows('5 x²')).toBe('25')
    expect(shows('1 . 5 x²')).toBe('2.25')
  })

  test('π enters π; π × 2 x² = shows 4π to 12 characters', () => {
    expect(shows('π')).toBe('3.1415926536')
    expect(shows('π × 2 x² =')).toBe('12.566370614')
    expect(press('π × 2 x² =').exact).toBe(Math.PI * 4)
  })

  test('a digit after π, √ or x² starts a new number', () => {
    expect(shows('π 7')).toBe('7')
    expect(shows('9 √ 5')).toBe('5')
    expect(shows('3 x² 1')).toBe('1')
  })

  test('π typed over a number being keyed replaces it', () => {
    expect(shows('2 5 π')).toBe('3.1415926536')
    expect(shows('2 × π =')).toBe('6.2831853072')
  })

  test('√ of a negative shows "Can’t take the root of a negative" in the message slot; the next digit starts over', () => {
    const s = press('0 − 4 = √')
    expect(s.message).toBe('Can’t take the root of a negative')
    expect(calcShown(s)).toBe('Can’t take the root of a negative')
    expect(calcShown(calcStep(s, '+'))).toBe('Can’t take the root of a negative')
    expect(calcShown(calcStep(s, '√'))).toBe('Can’t take the root of a negative')
    expect(calcShown(calcStep(s, '9'))).toBe('9')
    expect(calcShown(calcStep(s, 'Clear'))).toBe('0')
  })

  test('√ right after an operator applies to the shown number, which becomes the second number', () => {
    expect(shows('9 + √')).toBe('3')
    expect(shows('9 + √ =')).toBe('12')
    // The shown root is the second number, so the next operator works it out rather than replacing +.
    expect(shows('9 + √ ×')).toBe('12')
    expect(shows('9 + √ × 2 =')).toBe('24')
    expect(shows('4 × x² =')).toBe('64')
  })

  test('√ and x² inside a chain act on the number just typed: 3 + 1 6 √ = shows 7', () => {
    expect(shows('3 + 1 6 √ =')).toBe('7')
    expect(shows('2 × 3 x² =')).toBe('18')
  })

  test('x² too big for the display shows "Too big to show"', () => {
    expect(shows('9 9 9 9 9 9 9 x²')).toBe('Too big to show')
  })

  test('property: with the new keys too, the display never exceeds 12 characters and stays a number or a message', () => {
    const key = fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '+', '−', '×', '÷', '=', 'Clear', '√', 'x²', 'π')
    fc.assert(fc.property(fc.array(key, { maxLength: 60 }), keys => {
      let s = CALC_START
      for (const k of keys) {
        s = calcStep(s, k)
        expect(s.display.length).toBeLessThanOrEqual(MAX_DISPLAY)
        if (s.message === null) expect(s.display).toMatch(/^-?\d+(\.\d*)?$/)
      }
    }), { numRuns: 500 })
  })

  test('the new keys are pure', () => {
    const s = press('2 +')
    const copy = JSON.stringify(s)
    calcStep(s, '√'); calcStep(s, 'x²'); calcStep(s, 'π')
    expect(JSON.stringify(s)).toBe(copy)
  })
})

describe('the calculator keypad', () => {
  afterEach(cleanup)
  const tap = (name: string): boolean => fireEvent.click(screen.getByRole('button', { name }))
  const shown = (): string => document.querySelector('[data-calc-display]')!.textContent ?? ''

  test('four rows of five keys: Clear, √, x² and π form the fifth column, named "clear", "square root", "x squared" and "pi" (U5-4)', () => {
    render(h(Calculator, null))
    const keys = [...document.querySelectorAll('.calc-keys > button')]
    expect(keys).toHaveLength(20)
    const column = [4, 9, 14, 19].map(i => keys[i])
    expect(column.map(b => b.textContent)).toEqual(['Clear', '√', 'x²', 'π'])
    expect(column.map(b => b.getAttribute('aria-label'))).toEqual(['Calculator clear', 'Calculator square root', 'Calculator x squared', 'Calculator pi'])
    expect(keys.filter((_, i) => i % 5 !== 4).map(b => b.textContent).join(' ')).toBe('7 8 9 ÷ 4 5 6 × 1 2 3 − 0 . = +')
    expect(keys.every(b => (b as HTMLButtonElement).type === 'button')).toBe(true)
  })

  test('the buttons are wired to calcStep, and the root of a negative shows in the message slot', () => {
    render(h(Calculator, null))
    for (const k of ['Calculator 4', 'Calculator 9', 'Calculator square root']) tap(k)
    expect(shown()).toBe('7')
    for (const k of ['Calculator x squared', 'Calculator times', 'Calculator pi', 'Calculator equals']) tap(k)
    expect(shown()).toBe('153.93804003')
    for (const k of ['Calculator clear', 'Calculator 1', 'Calculator minus', 'Calculator 5', 'Calculator equals', 'Calculator square root']) tap(k)
    expect(shown()).toBe('Can’t take the root of a negative')
    expect(document.querySelector('[data-calc-display]')!.hasAttribute('data-message')).toBe(true)
  })
})

describe('the calculator panel closes with Escape (Review Focus #4, Ruling G9)', () => {
  afterEach(cleanup)
  /** A real calculator skill (pct-applications) with a decimal answer, so the number pad is on screen too. */
  const item: Item = {
    id: 'pct-applications.test:1', skillId: 'pct-applications', templateId: 'pct-applications.test', seed: 1, format: 'word',
    prompt: 'A $40 shirt is 15% off. How much do you save?', speak: 'A forty dollar shirt is fifteen percent off. How much do you save?',
    answer: { kind: 'decimal', units: 6, places: 0 },
  }
  const onAnswer = vi.fn()
  const show = () => render(h(Question, {
    item, settings: DEFAULT_SETTINGS, busy: false, tower: [], speechUnavailable: false, saveError: false,
    onSpeak: () => {}, onAnswer, onStop: () => {},
  }))
  const calcButton = () => screen.getByRole('button', { name: 'Calculator' })
  const panel = () => screen.queryByRole('region', { name: 'Calculator' })
  const tap = (name: string): boolean => fireEvent.click(screen.getByRole('button', { name }))

  test('Escape with focus on a calculator key closes it and puts focus back on the Calculator button', () => {
    show()
    tap('Calculator')
    const key = screen.getByRole('button', { name: 'Calculator 7' })
    key.focus()
    fireEvent.keyDown(key, { key: 'Escape' })
    expect(panel()).toBeNull()
    expect(calcButton().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(calcButton())
  })

  test('Escape from outside the panel closes it and leaves focus where it was; a second Escape does nothing', () => {
    show()
    tap('Calculator')
    const padKey = screen.getByRole('button', { name: '7' })
    padKey.focus()
    fireEvent.keyDown(padKey, { key: 'Escape' })
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(padKey)
    fireEvent.keyDown(padKey, { key: 'Escape' })
    expect(panel()).toBeNull()
  })

  test('the calculator keys and the typed answer work as before with the panel open; Escape types nothing', () => {
    onAnswer.mockClear()
    show()
    tap('Calculator')
    for (const k of ['Calculator 4', 'Calculator 0', 'Calculator times', 'Calculator 0', 'Calculator point', 'Calculator 1', 'Calculator 5', 'Calculator equals']) tap(k)
    expect(document.querySelector('[data-calc-display]')!.textContent).toBe('6')
    const pad = document.querySelector<HTMLElement>('.number-pad')!
    fireEvent.keyDown(pad, { key: '6' })
    fireEvent.keyDown(pad, { key: 'Escape' })
    expect(document.querySelector('[data-number-entry]')!.textContent).toBe('6')
    tap('Calculator')
    expect(document.querySelector('[data-calc-display]')!.textContent).toBe('0')
    tap('Done')
    expect(onAnswer.mock.calls).toEqual([['6']])
  })
})
