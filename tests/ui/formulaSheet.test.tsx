// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { Mock } from 'vitest'
import { GED_FORMULA_SHEET } from '../../src/domain/formulaSheet'
import { generateItem, registerAllTemplates } from '../../src/domain/items'
import { templatesFor } from '../../src/domain/items/generator'
import { SKILLS } from '../../src/domain/skillmap'
import type { Item, Skill, StudentSettings } from '../../src/domain/types'
import { Question } from '../../src/ui/student/Question'
import { buildResponse, DEFAULT_SETTINGS } from '../../src/ui/student/session'
import { expectSpeakClean } from '../helpers/speakClean'
/**
 * The official sheet's geometry part (Ruling F5). Source: https://www.ged.com/wp-content/uploads/math_formula_sheet.pdf,
 * fetched 2026-12-12 (© 2014 GED Testing Service), transcribed by the controller (Ruling G2).
 */
import sheet from '../fixtures/ged-formula-sheet.json'

/**
 * Stage 5 Task G3: the Formula sheet panel (design §8.1, Rulings F5, G3). The panel lists the geometry part of the
 * official GED sheet as printed, each line with a speaker; the button shows only on formulaSheet skills; opening the
 * sheet records nothing; it closes with Escape and with its button.
 */

registerAllTemplates()
afterEach(cleanup)

/** The panel's text as the sheet prints it: MathText draws "1/2 bh" as a stacked ½ (Ruling F5 fixture). */
const printed = (text: string): string => text.replace('1/2 ', '½').replace('1/3 ', '⅓').replace('4/3 ', '(4/3)')

/** A hand-built Geometry skill: no Geometry skill exists until G4. */
const SHEET_SKILL: Skill = {
  id: 'test-formula-sheet', strand: 'geometry', name: 'Test formula sheet skill', prereqs: [],
  formats: ['symbolic', 'word'], calculator: true, formulaSheet: true,
}
const withSheetSkill = (run: () => void): void => {
  SKILLS.push(SHEET_SKILL)
  try { run() } finally { SKILLS.splice(SKILLS.indexOf(SHEET_SKILL), 1) }
}

const decimalItem: Item = {
  id: 'test-formula-sheet.decimal:1', skillId: SHEET_SKILL.id, templateId: 'test-formula-sheet.decimal', seed: 1, format: 'symbolic',
  prompt: 'A circle has a radius of 4 ft. What is its area in square feet? Round to the nearest tenth.',
  speak: 'A circle has a radius of four feet. What is its area in square feet? Round to the nearest tenth.',
  answer: { kind: 'decimal', units: 503, places: 1, alsoAccept: [{ units: 502, places: 1 }] },
}
const choiceItem: Item = {
  id: 'test-formula-sheet.choice:1', skillId: SHEET_SKILL.id, templateId: 'test-formula-sheet.choice', seed: 1, format: 'word',
  prompt: 'Which shape has the larger area?', speak: 'Which shape has the larger area?',
  answer: { kind: 'choice', choiceId: 'a' }, choices: [{ id: 'a', label: 'The rug' }, { id: 'b', label: 'The mat', error: 'formula' }],
}

interface Spies { onSpeak: Mock<(text: string) => void>; onAnswer: Mock<(given: string | null) => void>; onStop: Mock<() => void> }
function show(item: Item, settings: StudentSettings = DEFAULT_SETTINGS): Spies & { rerender: (i: Item) => void } {
  const spies: Spies = { onSpeak: vi.fn(), onAnswer: vi.fn(), onStop: vi.fn() }
  const el = (i: Item) => <Question item={i} settings={settings} busy={false} tower={[]} speechUnavailable={false} saveError={false}
    onSpeak={spies.onSpeak} onAnswer={spies.onAnswer} onStop={spies.onStop} />
  const { rerender } = render(el(item))
  return { ...spies, rerender: (i: Item) => rerender(el(i)) }
}
const sheetButton = () => screen.getByRole('button', { name: /^Formula sheet$/ })
const closeButton = () => within(panel()!).getByRole('button', { name: 'Close formula sheet' })
const sheetBody = () => panel()!.querySelector<HTMLElement>('[data-sheet-body]')!
const panel = () => screen.queryByRole('region', { name: 'Formula sheet' })

describe('GED_FORMULA_SHEET (Ruling F5)', () => {
  test('matches the transcription of the official sheet, line for line', () => {
    expect(sheet.source).toBe('https://www.ged.com/wp-content/uploads/math_formula_sheet.pdf')
    expect(GED_FORMULA_SHEET.map(l => ({ section: l.section, shape: l.shape, printed: printed(l.text) }))).toEqual(sheet.lines)
  })

  test('leaves out the Data definitions and every other Algebra line', () => {
    const all = GED_FORMULA_SHEET.map(l => `${l.shape} ${l.text}`).join('\n')
    for (const word of ['mean', 'median', 'slope', 'quadratic', 'interest', 'Prt', 'd = rt', 'GED']) expect(all).not.toContain(word)
  })

  test.each(GED_FORMULA_SHEET.map(l => [l.text, l.speak]))('"%s" is spoken in plain words: "%s"', (_text, speak) => {
    expectSpeakClean(speak)
    expect(speak, 'no digits or symbols').not.toMatch(/[\d=≈π²³₁₂₃/()+×]/)
    expect(speak.length).toBeGreaterThan(10)
  })

  test('a fraction or power is spoken as words', () => {
    const say = (text: string) => GED_FORMULA_SHEET.find(l => l.text === text)?.speak
    expect(say('A = 1/2 bh')).toBe('area of a triangle equals one half times b times h')
    expect(say('V = 1/3 πr²h')).toBe('volume of a cone equals one third times pi times r squared times h')
    expect(say('V = 4/3 πr³')).toBe('volume of a sphere equals four thirds times pi times r cubed')
  })
})

describe('the Formula sheet button', () => {
  test('shows on every item of a formulaSheet skill, closed, next to Calculator', () => {
    withSheetSkill(() => {
      for (const item of [decimalItem, choiceItem]) {
        show(item)
        expect(sheetButton().getAttribute('aria-expanded')).toBe('false')
        expect(sheetButton().closest('.q-tools')).toBe(screen.getByRole('button', { name: 'Calculator' }).closest('.q-tools'))
        expect(panel()).toBeNull()
        cleanup()
      }
    })
  })

  test('shows on no item of a skill without formulaSheet (every Stage 1–4 skill)', () => {
    const real = SKILLS.filter(s => s.formats.length > 0 && templatesFor(s.id).length > 0)
    expect(real.length).toBeGreaterThan(50)
    for (const skill of SKILLS) if (skill.strand !== 'geometry') expect(skill.formulaSheet, skill.id).toBeUndefined()
    for (const skill of real) {
      show(generateItem(skill.id, { seed: 5, choices: 3 }))
      expect(screen.queryByRole('button', { name: 'Formula sheet' }) !== null, skill.id).toBe(skill.formulaSheet === true)
      cleanup()
    }
  })
})

describe('the Formula sheet panel', () => {
  test('opens and closes with its button (aria-expanded), and lists every line once', () => {
    withSheetSkill(() => {
      show(decimalItem)
      fireEvent.click(sheetButton())
      expect(sheetButton().getAttribute('aria-expanded')).toBe('true')
      const region = panel()!
      expect(region.querySelectorAll('[data-sheet-line]')).toHaveLength(GED_FORMULA_SHEET.length)
      for (const heading of ['Area of a:', 'Perimeter of a:', 'Surface area and volume of a:', 'Pythagorean theorem']) {
        within(region).getByRole('heading', { name: heading })
      }
      // Fractions are drawn stacked by MathText, powers as superscripts.
      expect(region.querySelectorAll('.frac-stack').length).toBe(6)
      expect(region.querySelector('.math-sup')).not.toBeNull()
      fireEvent.click(sheetButton())
      expect(sheetButton().getAttribute('aria-expanded')).toBe('false')
      expect(panel()).toBeNull()
    })
  })

  test('screen readers hear each line in words once, not the drawn symbols', () => {
    withSheetSkill(() => {
      show(decimalItem)
      fireEvent.click(sheetButton())
      const rows = [...panel()!.querySelectorAll('[data-sheet-line]')]
      rows.forEach((row, i) => {
        const srOnly = [...row.querySelectorAll('.sr-only')].filter(e => e.closest('[aria-hidden="true"]') === null)
        expect(srOnly.map(e => e.textContent)).toEqual([GED_FORMULA_SHEET[i].speak])
        expect(row.querySelector('[data-sheet-formula]')!.getAttribute('aria-hidden')).toBe('true')
      })
    })
  })

  test('each line has a speaker button that reads its words', () => {
    withSheetSkill(() => {
      const { onSpeak } = show(decimalItem)
      fireEvent.click(sheetButton())
      const rows = [...panel()!.querySelectorAll<HTMLElement>('[data-sheet-line]')]
      rows.forEach((row, i) => {
        const speaker = within(row).getByRole('button', { name: /^Read aloud: / })
        fireEvent.click(speaker)
        expect(onSpeak).toHaveBeenLastCalledWith(GED_FORMULA_SHEET[i].speak)
        expect(speaker.getAttribute('aria-describedby')).toBe(row.querySelector('.sr-only')!.id)
      })
      expect(onSpeak).toHaveBeenCalledTimes(GED_FORMULA_SHEET.length)
    })
  })

  test('each speaker’s name says which line it reads, so no two share a name (Task G9: 25 buttons were all "Read aloud")', () => {
    withSheetSkill(() => {
      show(decimalItem)
      fireEvent.click(sheetButton())
      const names = within(panel()!).getAllByRole('button', { name: /^Read aloud: / }).map(b => b.getAttribute('aria-label'))
      expect(names).toHaveLength(GED_FORMULA_SHEET.length)
      expect(new Set(names).size).toBe(names.length)
      for (const name of ['Read aloud: area of a trapezoid', 'Read aloud: perimeter of a square', 'Read aloud: circumference of a circle',
        'Read aloud: surface area of a rectangular prism', 'Read aloud: volume of a cone', 'Read aloud: what p and capital B mean',
        'Read aloud: Pythagorean theorem']) expect(names).toContain(name)
    })
  })

  test('with read aloud off, the lines have no speaker (as the prompt has none)', () => {
    withSheetSkill(() => {
      show(decimalItem, { ...DEFAULT_SETTINGS, readAloud: 'off' })
      fireEvent.click(sheetButton())
      // Only the Close button; the lines scroll from the keyboard on the focusable body (Ruling G31).
      expect(within(panel()!).queryAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close formula sheet'])
      expect(panel()!.querySelectorAll('[data-sheet-line]')).toHaveLength(GED_FORMULA_SHEET.length)
      expect(sheetBody().getAttribute('tabindex')).toBe('0')
      expect(document.activeElement).toBe(sheetBody())
    })
  })

  test('closes with Escape and puts focus back on its button', () => {
    withSheetSkill(() => {
      show(decimalItem)
      fireEvent.click(sheetButton())
      const speaker = within(panel()!).getAllByRole('button', { name: /^Read aloud: / })[3]
      speaker.focus()
      fireEvent.keyDown(speaker, { key: 'Escape' })
      expect(panel()).toBeNull()
      expect(sheetButton().getAttribute('aria-expanded')).toBe('false')
      expect(document.activeElement).toBe(sheetButton())
    })
  })

  test('Escape from outside the panel closes it and puts focus on its button (Ruling G31); other keys do nothing', () => {
    withSheetSkill(() => {
      show(decimalItem)
      fireEvent.click(sheetButton())
      const seven = screen.getByRole('button', { name: '7' })
      seven.focus()
      fireEvent.keyDown(seven, { key: 'Enter' })
      expect(panel()).not.toBeNull()
      fireEvent.keyDown(seven, { key: 'Escape' })
      expect(panel()).toBeNull()
      expect(document.activeElement).toBe(sheetButton())
    })
  })

  test('opening moves focus into the sheet’s scrolling body; its Close button closes it and puts focus back (Ruling G31)', () => {
    withSheetSkill(() => {
      show(decimalItem)
      fireEvent.click(sheetButton())
      expect(document.activeElement).toBe(sheetBody())
      expect(sheetBody().getAttribute('tabindex')).toBe('0')
      expect(sheetBody().querySelectorAll('[data-sheet-line]')).toHaveLength(GED_FORMULA_SHEET.length)
      fireEvent.click(closeButton())
      expect(panel()).toBeNull()
      expect(sheetButton().getAttribute('aria-expanded')).toBe('false')
      expect(document.activeElement).toBe(sheetButton())
    })
  })

  test('the sheet comes after the question in the page (an overlay, so the question never moves: Ruling G31)', () => {
    withSheetSkill(() => {
      show(decimalItem)
      fireEvent.click(sheetButton())
      const prompt = document.querySelector('[data-prompt]')!
      const done = screen.getByRole('button', { name: 'Done' })
      expect(prompt.compareDocumentPosition(panel()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(done.compareDocumentPosition(panel()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(document.querySelector('main.question')!.classList.contains('panel-open')).toBe(true)
    })
  })

  test('the calculator and the sheet can be open together; each closes on its own', () => {
    withSheetSkill(() => {
      show(decimalItem)
      fireEvent.click(screen.getByRole('button', { name: 'Calculator' }))
      fireEvent.click(sheetButton())
      expect(screen.getByRole('region', { name: 'Calculator' })).not.toBeNull()
      expect(panel()).not.toBeNull()
      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(panel()).toBeNull()
      expect(screen.getByRole('region', { name: 'Calculator' })).not.toBeNull()
      fireEvent.click(sheetButton())
      fireEvent.click(screen.getByRole('button', { name: 'Calculator' }))
      expect(screen.queryByRole('region', { name: 'Calculator' })).toBeNull()
      expect(panel()).not.toBeNull()
    })
  })

  test('closes when the next item comes, as the calculator does', () => {
    withSheetSkill(() => {
      const { rerender } = show(decimalItem)
      fireEvent.click(sheetButton())
      rerender(choiceItem)
      expect(panel()).toBeNull()
      expect(sheetButton().getAttribute('aria-expanded')).toBe('false')
    })
  })
})

describe('opening the sheet records nothing', () => {
  /** Types 50.3 and presses Done, with the sheet used in between when `useSheet`. Returns the answer given. */
  function answerWith(useSheet: boolean): { given: unknown[][]; spies: Spies } {
    const spies = show(decimalItem)
    const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
    tap('5')
    if (useSheet) {
      tap('Formula sheet')
      for (const b of within(panel()!).getAllByRole('button', { name: /^Read aloud: / })) fireEvent.click(b)
      fireEvent.keyDown(document.body, { key: 'Escape' })
      tap('Formula sheet')
    }
    tap('0'); tap('Decimal point'); tap('3')
    if (useSheet) tap('Formula sheet')
    expect(spies.onAnswer).not.toHaveBeenCalled()
    expect(spies.onStop).not.toHaveBeenCalled()
    tap('Done')
    const given = spies.onAnswer.mock.calls
    cleanup()
    return { given, spies }
  }

  test('no answer, stop or save happens; the answer and its Response are the same as without the sheet', () => {
    withSheetSkill(() => {
      const without = answerWith(false)
      const withSheet = answerWith(true)
      expect(withSheet.given).toEqual([['50.3']])
      expect(withSheet.given).toEqual(without.given)
      // Only the speaker buttons spoke; nothing else was passed out of the Question.
      expect(withSheet.spies.onSpeak.mock.calls).toEqual(GED_FORMULA_SHEET.map(l => [l.speak]))
      const resp = (given: string) => buildResponse(decimalItem, 'diagnostic', given, 1000, 0, 's', 'r')
      expect(resp(withSheet.given[0][0] as string)).toEqual(resp(without.given[0][0] as string))
      expect(resp(withSheet.given[0][0] as string).correct).toBe(true)
    })
  })

  test('the choice buttons still answer once, after the sheet was opened', () => {
    withSheetSkill(() => {
      const { onAnswer } = show(choiceItem)
      fireEvent.click(sheetButton())
      fireEvent.click(screen.getByRole('button', { name: 'The rug' }))
      expect(onAnswer.mock.calls).toEqual([['a']])
    })
  })
})

describe('one Escape closes exactly one panel (Ruling G9)', () => {
  const calcPanel = () => screen.queryByRole('region', { name: 'Calculator' })
  const calcButton = () => screen.getByRole('button', { name: 'Calculator' })
  const escape = (on: Element = document.body) => fireEvent.keyDown(on, { key: 'Escape' })

  test('focus in neither panel: the most recently opened one closes, focus stays; then the other', () => {
    withSheetSkill(() => {
      show(decimalItem)
      fireEvent.click(sheetButton())
      fireEvent.click(calcButton())
      const padKey = screen.getByRole('button', { name: '7' })
      padKey.focus()
      escape(padKey)
      expect(calcPanel()).toBeNull()
      expect(panel()).not.toBeNull()
      expect(document.activeElement).toBe(padKey)
      escape(padKey)
      // Ruling G31: the sheet, closing, always gives focus back to its button.
      expect(panel()).toBeNull()
      expect(document.activeElement).toBe(sheetButton())
    })
  })

  test('focus inside the calculator closes the calculator, not the newer sheet; focus goes to the Calculator button', () => {
    withSheetSkill(() => {
      show(decimalItem)
      fireEvent.click(calcButton())
      fireEvent.click(sheetButton())
      const key = screen.getByRole('button', { name: 'Calculator 3' })
      key.focus()
      escape(key)
      expect(calcPanel()).toBeNull()
      expect(panel()).not.toBeNull()
      expect(calcButton().getAttribute('aria-expanded')).toBe('false')
      expect(sheetButton().getAttribute('aria-expanded')).toBe('true')
      expect(document.activeElement).toBe(calcButton())
    })
  })

  test('focus inside the sheet closes the sheet, not the newer calculator; focus goes to the Formula sheet button', () => {
    withSheetSkill(() => {
      show(decimalItem)
      fireEvent.click(sheetButton())
      fireEvent.click(calcButton())
      const speaker = within(panel()!).getAllByRole('button', { name: /^Read aloud: / })[0]
      speaker.focus()
      escape(speaker)
      expect(panel()).toBeNull()
      expect(calcPanel()).not.toBeNull()
      expect(document.activeElement).toBe(sheetButton())
    })
  })

  test('closing and reopening a panel makes it the most recent', () => {
    withSheetSkill(() => {
      show(decimalItem)
      fireEvent.click(calcButton())
      fireEvent.click(sheetButton())
      fireEvent.click(calcButton())
      fireEvent.click(calcButton())
      // Opening the sheet put focus in it (Ruling G31); with focus outside both, the newest (the calculator) closes.
      screen.getByRole('button', { name: '7' }).focus()
      escape()
      expect(calcPanel()).toBeNull()
      expect(panel()).not.toBeNull()
    })
  })

  test('the next item closes both panels', () => {
    withSheetSkill(() => {
      const { rerender } = show(decimalItem)
      fireEvent.click(calcButton())
      fireEvent.click(sheetButton())
      rerender(choiceItem)
      expect(calcPanel()).toBeNull()
      expect(panel()).toBeNull()
      escape()
      expect(calcPanel()).toBeNull()
    })
  })
})
