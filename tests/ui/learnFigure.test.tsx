// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact'
import { Learn } from '../../src/ui/learn/Learn'
import { FigureBoard } from '../../src/ui/learn/FigureBoard'
import { row } from '../../src/domain/learn/lines'
import type { FigureLesson } from '../../src/domain/learn/types'
import { speakMath } from '../../src/domain/speakMath'
import { mkProfile } from '../storage/helpers'

afterEach(cleanup)

const settings = { ...mkProfile().settings, readAloud: 'off' as const, reducedMotion: false }
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const boardLines = (): string[] => [...document.querySelectorAll('.wb-line .wb-expr')].map(e => e.textContent ?? '')

test('the figure board shows the question picture beside lines of working, written one step at a time', () => {
  render(<Learn skillId="time-read" settings={settings} onBack={() => {}} />)
  expect(document.querySelector('.wb-figure-board .wb-figure svg.clock')).toBeTruthy()
  expect(document.querySelector('.wb-figure-board .whiteboard.wb-lines')).toBeTruthy()
  expect(document.querySelector('[data-hand="minute"]')?.getAttribute('transform')).toBe('rotate(240 100 100)')
  expect(boardLines()).toEqual([])
  click('Next step')
  expect(boardLines()).toEqual(['Hour: 4'])
  click('Next step')
  click('Next step')
  expect(boardLines()).toEqual(['Hour: 4', 'Minutes: 8 × 5 = 40', '4:40'])
  // Side lines: no "=" in front of any of them.
  expect([...document.querySelectorAll('.wb-eq')].map(e => e.textContent)).toEqual(['', '', ''])
  expect(document.querySelector('.wb-fresh')?.textContent).toBe('4:40')
  expect(screen.getAllByRole('img').find(e => e.classList.contains('wb-lines'))?.getAttribute('aria-label'))
    .toBe(speakMath('Whiteboard. What time does the clock show?. Working so far: 4:40.'))
})

test('a later picture takes the place of the last, and a lesson with no picture has no figure box', () => {
  const lesson: FigureLesson = {
    board: 'figure', skillId: 'time-elapsed', title: 'Test',
    steps: [
      { say: 'One', figure: { kind: 'clock', hours: 7, minutes: 45 } },
      { say: 'Two', line: row('7:45') },
      { say: 'Three', figure: { kind: 'clock', hours: 4, minutes: 15 } },
      { say: 'Four' },
    ],
  }
  render(<FigureBoard lesson={lesson} step={1} animate={false} />)
  expect(document.querySelectorAll('.wb-figure svg').length).toBe(1)
  expect(document.querySelector('[data-hand="minute"]')?.getAttribute('transform')).toBe('rotate(270 100 100)')
  cleanup()
  render(<FigureBoard lesson={lesson} step={2} animate />)
  expect(document.querySelectorAll('.wb-figure svg').length).toBe(1)
  expect(document.querySelector('[data-hand="minute"]')?.getAttribute('transform')).toBe('rotate(90 100 100)')
  expect(document.querySelector('.wb-figure')?.classList.contains('wb-new')).toBe(true)
  cleanup()
  render(<FigureBoard lesson={{ ...lesson, steps: [{ say: 'One', line: row('5 × 4 = 20') }, { say: 'Two' }] }} step={1} animate={false} />)
  expect(document.querySelector('.wb-figure')).toBeNull()
  expect(boardLines()).toEqual(['5 × 4 = 20'])
})

test('a ruler, money, a graph, a pie or a dot plot sits above the lines; a table or a clock sits beside them', () => {
  const lesson = (figure: FigureLesson['steps'][number]['figure']): FigureLesson => ({ board: 'figure', skillId: 'x', title: 'Q?', steps: [{ say: 'Q?', figure }, { say: 'A.' }] })
  const bar = { kind: 'barGraph' as const, title: 'T', valueLabel: 'V', categories: ['A', 'B'], values: [10, 20], max: 30, step: 10 }
  const line = { kind: 'lineGraph' as const, title: 'T', valueLabel: 'V', categories: ['A', 'B'], series: [{ label: 'S', values: [10, 20] }], min: 0, max: 30, step: 10 }
  const table = { kind: 'dataTable' as const, title: 'T', columns: ['N', 'A'], rows: [['X', '1']] }
  const pie = { kind: 'pieChart' as const, title: 'T', slices: [{ label: 'A', percent: 50 }, { label: 'B', percent: 50 }] }
  const dots = { kind: 'dotPlot' as const, label: 'L', min: 1, max: 3, values: [1, 2, 2] }
  for (const [f, wide] of [[bar, true], [line, true], [pie, true], [dots, true], [table, false]] as const) {
    render(<FigureBoard lesson={lesson(f)} step={0} animate={false} />)
    expect(document.querySelector('.wb-figure-board')!.classList.contains('wb-figure-wide')).toBe(wide)
    cleanup()
  }
})
