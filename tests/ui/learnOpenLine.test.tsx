// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/preact'
import { NumberLineBoard } from '../../src/ui/learn/NumberLineBoard'
import { countUpLesson } from '../../src/domain/learn/countUp'

afterEach(cleanup)

test('an open number line has no marks of its own and gives every stop the same room', () => {
  const lesson = countUpLesson(900, 365, 'sub-across-zeros')
  render(<NumberLineBoard lesson={lesson} step={lesson.steps.length - 1} animate={false} />)
  expect(document.querySelector('.wb-nl')?.hasAttribute('data-open')).toBe(true)
  expect(document.querySelectorAll('.wb-nl-tick').length).toBe(0)
  expect(document.querySelectorAll('[data-tick-label]').length).toBe(0)
  const xs = [365, 370, 400, 900].map(v => Number(document.querySelector(`[data-point="${v}"] circle`)!.getAttribute('cx')))
  // Not to scale: the jump of 5 is drawn as wide as the jump of 500.
  expect(xs[1] - xs[0]).toBeCloseTo(xs[3] - xs[2])
  expect(xs[0]).toBeGreaterThan(40); expect(xs[3]).toBeLessThan(600)
  expect([...document.querySelectorAll('.wb-nl-hop-label')].map(e => e.textContent)).toEqual(['+5', '+30', '+500'])
  expect(document.querySelector('[data-note]')?.textContent).toBe('5 + 30 + 500 = 535')
})
