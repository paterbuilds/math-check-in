// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { Item, StrandId } from '../../src/domain/types'
import { Question, TOWER_ROWS } from '../../src/ui/student/Question'
import { DEFAULT_SETTINGS } from '../../src/ui/student/session'

/**
 * Task U5c (user decision U5-4): the question fits a 1366 × 650 Chromebook. The calculator opens as a bottom panel like
 * the formula sheet (Ruling G31), a new question starts at the top of the page, and the header tower keeps a fixed
 * height. Sizes and positions are checked in real Chrome (tests/e2e/fit.spec.ts); these tests check the parts.
 */

afterEach(cleanup)

/** A real calculator skill (pct-applications) with a decimal answer, so the number pad and Done are on screen. */
const item: Item = {
  id: 'pct-applications.test:1', skillId: 'pct-applications', templateId: 'pct-applications.test', seed: 1, format: 'word',
  prompt: 'A $40 shirt is 15% off. How much do you save?', speak: 'A forty dollar shirt is fifteen percent off. How much do you save?',
  answer: { kind: 'decimal', units: 6, places: 0 },
}
const next: Item = { ...item, id: 'pct-applications.test:2', seed: 2, prompt: 'A $60 coat is 10% off. How much do you save?' }

const el = (i: Item, tower: StrandId[] = []) => (
  <Question item={i} settings={DEFAULT_SETTINGS} busy={false} tower={tower} speechUnavailable={false} saveError={false}
    onSpeak={() => {}} onAnswer={() => {}} onStop={() => {}} />
)
const calcButton = () => screen.getByRole('button', { name: 'Calculator' })
const calcPanel = () => screen.queryByRole('region', { name: 'Calculator' })

describe('the calculator opens as a bottom panel, like the formula sheet (U5-4, Ruling G31)', () => {
  test('it comes after the question in the page, with a Calculator bar and a Close calculator button', () => {
    render(el(item))
    fireEvent.click(calcButton())
    const panel = calcPanel()!
    expect(within(panel).getByRole('heading', { name: 'Calculator' })).not.toBeNull()
    expect(within(panel).getByRole('button', { name: 'Close calculator' })).not.toBeNull()
    expect(panel.querySelector('[data-calc-display]')).not.toBeNull()
    const done = screen.getByRole('button', { name: 'Done' })
    expect(done.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.querySelector('main.question')!.classList.contains('panel-open')).toBe(true)
  })

  test('opening moves focus into the panel; Close calculator closes it and puts focus back on the Calculator button', () => {
    render(el(item))
    fireEvent.click(calcButton())
    expect(calcPanel()!.contains(document.activeElement)).toBe(true)
    expect(document.activeElement!.hasAttribute('data-panel-body')).toBe(true)
    fireEvent.click(within(calcPanel()!).getByRole('button', { name: 'Close calculator' }))
    expect(calcPanel()).toBeNull()
    expect(calcButton().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(calcButton())
    expect(document.querySelector('main.question')!.classList.contains('panel-open')).toBe(false)
  })

  test('Escape with focus on the Close calculator button closes the panel and puts focus on the Calculator button', () => {
    render(el(item))
    fireEvent.click(calcButton())
    const close = within(calcPanel()!).getByRole('button', { name: 'Close calculator' })
    close.focus()
    fireEvent.keyDown(close, { key: 'Escape' })
    expect(calcPanel()).toBeNull()
    expect(document.activeElement).toBe(calcButton())
  })

  test('the keys still work in the panel', () => {
    render(el(item))
    fireEvent.click(calcButton())
    for (const k of ['Calculator 4', 'Calculator times', 'Calculator 3', 'Calculator equals']) fireEvent.click(screen.getByRole('button', { name: k }))
    expect(document.querySelector('[data-calc-display]')!.textContent).toBe('12')
  })
})

describe('a new question starts at the top of the page (U5-4)', () => {
  /** Records every scrollTop the page is given. */
  const watchScroll = (): number[] => {
    const set: number[] = []
    Object.defineProperty(document.documentElement, 'scrollTop', { configurable: true, get: () => 0, set: (v: number) => { set.push(v) } })
    return set
  }
  afterEach(() => { delete (document.documentElement as { scrollTop?: number }).scrollTop })

  test('when the question first shows (a reload) and when the next question comes', () => {
    const set = watchScroll()
    const { rerender } = render(el(item))
    expect(set).toEqual([0])
    rerender(el(item, ['numberSense']))
    expect(set, 'the same question, re-rendered, does not scroll').toEqual([0])
    rerender(el(next, ['numberSense']))
    expect(set).toEqual([0, 0])
  })

  test('focus is not moved by a new question', () => {
    watchScroll()
    const { rerender } = render(el(item))
    const seven = screen.getByRole('button', { name: '7' })
    seven.focus()
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    rerender(el(next))
    expect(focus).not.toHaveBeenCalled()
    focus.mockRestore()
  })
})

describe('the header tower keeps a fixed height (U5-4)', () => {
  const blocks = () => [...document.querySelectorAll<HTMLElement>('.q-top [role="img"] .tower-block')]

  test(`blocks fill columns of ${TOWER_ROWS} from the bottom up, one block per answer, the newest last`, () => {
    const tower: StrandId[] = Array.from({ length: 25 }, (_, i) => (i % 2 ? 'geometry' : 'data'))
    render(el(item, tower))
    expect(screen.getByRole('img', { name: '25 blocks built' })).not.toBeNull()
    const placed = blocks().map(b => [Number(b.style.gridRow), Number(b.style.gridColumn)])
    expect(placed).toHaveLength(25)
    expect(Math.max(...placed.map(([r]) => r))).toBe(TOWER_ROWS)
    expect(Math.min(...placed.map(([r]) => r))).toBe(1)
    expect(placed.slice(0, 5)).toEqual([[4, 1], [3, 1], [2, 1], [1, 1], [4, 2]])
    expect(placed[24]).toEqual([4, 7])
  })

  test('no counts or percentages: the blocks carry no text', () => {
    render(el(item, ['data', 'geometry', 'numberSense']))
    expect(blocks().every(b => b.textContent === '')).toBe(true)
  })
})
