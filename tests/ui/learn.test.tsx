// @vitest-environment jsdom
import { vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/preact'
import { SkillDetail } from '../../src/ui/teacher/SkillDetail'
import { teacherView } from '../../src/ui/teacher/view'
import { registerAllTemplates } from '../../src/domain/items'
import { mkProfile } from '../storage/helpers'
import { speakMath } from '../../src/domain/speakMath'

registerAllTemplates()

// Every skill has a lesson now (sqrt was the last), so these tests hide sqrt's to check a skill with none.
vi.mock('../../src/domain/learn', async orig => {
  const m = await orig<typeof import('../../src/domain/learn')>()
  return { ...m, LESSON_SKILLS: m.LESSON_SKILLS.filter(s => s !== 'sqrt') }
})
afterEach(cleanup)

const open = (skillId: string, over: Partial<ReturnType<typeof mkProfile>['settings']> = {}): void => {
  const p = mkProfile({ settings: { ...mkProfile().settings, speechAvailable: false, ...over } })
  render(<SkillDetail profile={p} responses={[]} view={teacherView(p, [], 1000)} skillId={skillId} onUpdate={() => {}} onBack={() => {}} />)
}
const sumRow = (): string => [...document.querySelectorAll('[data-row="sum"]')]
  .sort((a, b) => Number(b.getAttribute('data-col')) - Number(a.getAttribute('data-col'))).map(e => e.textContent).join('')
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

test('only a skill with a lesson shows the Learn button', () => {
  open('sqrt')
  expect(screen.queryByRole('button', { name: 'Learn' })).toBeNull()
  cleanup()
  open('add-multidigit')
  expect(screen.getByRole('button', { name: 'Learn' })).toBeTruthy()
})

test('Learn writes the example one step at a time and can go back', () => {
  open('add-multidigit')
  click('Learn')
  expect(screen.getByRole('heading', { name: 'Learn: Multi-digit addition' })).toBeTruthy()
  expect(screen.getByText('Step 1 of 5')).toBeTruthy()
  expect(document.querySelector('[data-say]')?.textContent).toMatch(/^Write 478 on top and 256 under it\./)
  expect(sumRow()).toBe('')
  expect((screen.getByRole('button', { name: 'Back a step' }) as HTMLButtonElement).disabled).toBe(true)

  click('Next step')
  expect(sumRow()).toBe('4')
  expect(document.querySelector('[data-row="carry"][data-col="1"]')?.textContent).toBe('1')
  expect(document.querySelector('[data-focus-col]')?.getAttribute('data-focus-col')).toBe('0')
  // Only what this step wrote is animated.
  expect(document.querySelectorAll('.wb-new').length).toBe(2)

  click('Next step'); click('Next step'); click('Next step')
  expect(sumRow()).toBe('734')
  expect(document.querySelector('[data-say]')?.textContent).toBe('478 plus 256 is 734.')
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Whiteboard. 478 plus 256. Answer so far: 734.')

  click('Back a step')
  expect(sumRow()).toBe('734')
  click('Start over')
  expect(sumRow()).toBe('')
})

test('the last step offers another example, and Back to skill returns to the skill page', () => {
  open('add-multidigit')
  click('Learn')
  for (let i = 0; i < 4; i++) click('Next step')
  click('Another example')
  expect(screen.getByText('85 + 47')).toBeTruthy()
  expect(screen.getByText('Step 1 of 4')).toBeTruthy()
  click('Back to skill')
  expect(screen.getByRole('button', { name: 'Back to profile' })).toBeTruthy()
})

test('reduced motion writes marks with no animation, and Read aloud follows the student setting', () => {
  open('add-multidigit', { reducedMotion: true, readAloud: 'off' })
  click('Learn')
  click('Next step')
  expect(document.querySelectorAll('.wb-new').length).toBe(0)
  expect(screen.queryByRole('button', { name: 'Read aloud' })).toBeNull()
  cleanup()
  open('add-multidigit', { readAloud: 'button' })
  click('Learn')
  click('Read aloud')
  expect(screen.getByRole('button', { name: 'Read aloud' })).toBeTruthy()
})

test('subtraction crosses out a digit with a line and writes the new one small above it', () => {
  open('sub-multidigit')
  click('Learn')
  expect(document.querySelectorAll('[data-strike]').length).toBe(0)
  click('Next step')
  expect([...document.querySelectorAll('[data-strike="top"]')].map(e => e.getAttribute('data-col'))).toEqual(['1', '0'])
  expect(document.querySelector('[data-row="carry"][data-col="0"]')?.textContent).toBe('12')
  // The crossed-out digits stay on the board under the line.
  expect(document.querySelector('[data-row="top"][data-col="1"]')?.textContent).toBe('8')
  expect(document.querySelectorAll('.wb-new').length).toBe(4)
  click('Next step'); click('Next step'); click('Next step')
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Whiteboard. 82 minus 47. Answer so far: 35.')
})

test('a decimal lesson draws the points as dots between the columns and reads the board with speakMath', () => {
  open('dec-add-sub')
  click('Learn')
  expect([...document.querySelectorAll('[data-point]')].map(e => `${e.getAttribute('data-point')} ${e.getAttribute('data-col')}`)).toEqual(['top 2', 'bottom 2'])
  for (let i = 0; i < 4; i++) click('Next step')
  expect(document.querySelectorAll('[data-point="sum"]').length).toBe(1)
  for (let i = 0; i < 3; i++) click('Next step')
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. 4.50 plus 12.75. Answer so far: 17.25.'))
})

test('two-digit multiplication writes two rows under the line, a + and a second line, then the answer', () => {
  open('mul-multidigit')
  click('Learn')
  for (let i = 0; i < 3; i++) click('Next step')
  click('Another example')
  expect(screen.getByText('47 × 36')).toBeTruthy()
  expect(document.querySelectorAll('.wb-rule').length).toBe(2)
  for (let i = 0; i < 4; i++) click('Next step')
  // The second row's carry sits in its own small row above the first row's carry.
  const first = document.querySelector('[data-row="carry"][data-col="1"]')!
  const second = document.querySelector('[data-row="carry2"][data-col="1"]')!
  expect(second.textContent).toBe('2')
  expect(Number(second.getAttribute('y'))).toBeLessThan(Number(first.getAttribute('y')))
  for (let i = 0; i < 6; i++) click('Next step')
  expect(sumRow()).toBe('1692')
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Whiteboard. 47 times 36. Rows: 282 and 1410. Answer so far: 1692.')
})

const divRow = (row: string): string => [...document.querySelectorAll(`[data-row="${row}"]`)]
  .sort((a, b) => Number(b.getAttribute('data-col')) - Number(a.getAttribute('data-col'))).map(e => e.textContent).join('')

test('long division is written under a bracket: answer on top, working going down', () => {
  open('div-long')
  click('Learn')
  expect(screen.getByText('824 ÷ 4')).toBeTruthy()
  expect(screen.getByText('Step 1 of 9')).toBeTruthy()
  expect(document.querySelectorAll('.wb-bracket').length).toBe(1)
  expect(divRow('dividend')).toBe('824')
  expect(divRow('divisor')).toBe('4')
  // The divisor is left of the bracket's first digit.
  const eight = document.querySelector('[data-row="dividend"][data-col="2"]')!
  expect(Number(document.querySelector('[data-row="divisor"]')!.getAttribute('x'))).toBeLessThan(Number(eight.getAttribute('x')))
  expect(document.querySelectorAll('[data-minus]').length).toBe(0)

  click('Next step')
  // The answer digit sits straight above the digit it came from.
  const two = document.querySelector('[data-row="quotient"][data-col="2"]')!
  expect(two.textContent).toBe('2')
  expect(two.getAttribute('x')).toBe(eight.getAttribute('x'))
  expect(Number(two.getAttribute('y'))).toBeLessThan(Number(eight.getAttribute('y')))
  expect(document.querySelector('[data-focus-col]')?.getAttribute('data-focus-col')).toBe('2')
  expect(document.querySelectorAll('.wb-new').length).toBe(1)

  click('Next step')
  // The subtracted number has a minus sign in front and a line under it; what is left is written below.
  expect(document.querySelectorAll('[data-minus="1"]').length).toBe(1)
  expect(document.querySelectorAll('[data-rule="1"]').length).toBe(1)
  expect(Number(document.querySelector('[data-row="2"]')!.getAttribute('y'))).toBeGreaterThan(Number(document.querySelector('[data-row="1"]')!.getAttribute('y')))

  for (let i = 0; i < 6; i++) click('Next step')
  expect(divRow('quotient')).toBe('206')
  expect(divRow('4')).toBe('0')
  expect(document.querySelector('[data-say]')?.textContent).toBe('Nothing is left over. 824 divided by 4 is 206.')
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Whiteboard. 824 divided by 4. Answer so far: 206.')
  click('Another example')
  expect(screen.getByText('1512 ÷ 6')).toBeTruthy()
})

test('decimal division crosses out the moved points, writes the new one and puts a point in the answer', () => {
  open('dec-divide')
  click('Learn')
  expect(screen.getByText('9.36 ÷ 4')).toBeTruthy()
  expect([...document.querySelectorAll('[data-point]')].map(e => `${e.getAttribute('data-point')} ${e.getAttribute('data-col')}`)).toEqual(['dividend 2'])
  for (let i = 0; i < 3; i++) click('Next step')
  // The answer's point is straight above the dividend's.
  const above = document.querySelector('[data-point="quotient"]')!
  const below = document.querySelector('[data-point="dividend"]')!
  expect(above.getAttribute('cx')).toBe(below.getAttribute('cx'))
  expect(Number(above.getAttribute('cy'))).toBeLessThan(Number(below.getAttribute('cy')))
  for (let i = 0; i < 7; i++) click('Next step')
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. 9.36 divided by 4. Answer so far: 2.34.'))

  click('Another example'); for (let i = 0; i < 10; i++) click('Next step')
  click('Another example')
  expect(screen.getByText('4.56 ÷ 1.2')).toBeTruthy()
  expect(document.querySelectorAll('[data-strike]').length).toBe(0)
  click('Next step')
  expect([...document.querySelectorAll('[data-strike]')].map(e => `${e.getAttribute('data-strike')} ${e.getAttribute('data-col')}`)).toEqual(['divisor 1', 'dividend 2'])
  // The crossed-out points stay on the board; the dividend has a new one a place to the right.
  expect([...document.querySelectorAll('[data-point="dividend"]')].map(e => e.getAttribute('data-col'))).toEqual(['2', '1'])
  expect(document.querySelectorAll('[data-point="divisor"]').length).toBe(1)
  // An arrow hops from each crossed-out point to where the point is now.
  expect([...document.querySelectorAll('[data-hop]')].map(e => `${e.getAttribute('data-hop')} ${e.getAttribute('data-to')}`)).toEqual(['divisor 0', 'dividend 1'])
  const newPoint = document.querySelector('[data-point="dividend"][data-col="1"]')!
  expect(document.querySelector('[data-hop="dividend"]')!.getAttribute('data-x2')).toBe(newPoint.getAttribute('cx'))
})

const boardLines = (): string[] => [...document.querySelectorAll('[data-line]')].map(e => e.textContent ?? '')

test('the lines board writes one line per step under the last, underlines the part worked on and reads through speakMath', () => {
  open('order-of-ops')
  click('Learn')
  expect(screen.getByText('Step 1 of 5')).toBeTruthy()
  expect(boardLines()).toEqual(['18 − 2 × (4 + 3)'])
  expect(document.querySelectorAll('[data-under]').length).toBe(0)
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. 18 − 2 × (4 + 3).'))

  click('Next step')
  // The new line starts with "=", and the part it worked on is underlined in the line above.
  expect(boardLines()).toEqual(['18 − 2 × (4 + 3)', '=18 − 2 × 7'])
  expect(document.querySelector('[data-line="0"] [data-under]')?.textContent).toBe('(4 + 3)')
  expect([...document.querySelectorAll('.wb-fresh')].map(e => e.textContent)).toEqual(['7'])
  // Only the new line is animated.
  expect([...document.querySelectorAll('.wb-new')].map(e => e.getAttribute('data-line'))).toEqual(['1'])

  click('Next step'); click('Next step'); click('Next step')
  expect(boardLines()).toEqual(['18 − 2 × (4 + 3)', '=18 − 2 × 7', '=18 − 14', '=4'])
  expect([...document.querySelectorAll('[data-under]')].map(e => e.textContent)).toEqual(['(4 + 3)', '2 × 7', '18 − 14'])
  expect(document.querySelector('[data-say]')?.textContent).toBe('18 − 2 × (4 + 3) is 4.')
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. 18 − 2 × (4 + 3). Working so far: 4.'))
  expect(screen.getByRole('img').getAttribute('aria-label')).toContain('eighteen minus two times')
  click('Back a step'); click('Back a step')
  expect(boardLines().length).toBe(3)
  click('Next step'); click('Next step')
  click('Another example')
  expect(screen.getByText('12 ÷ 3 × 5 − 6')).toBeTruthy()
})

test('reduced motion writes a line of working with no animation', () => {
  open('order-of-ops', { reducedMotion: true })
  click('Learn')
  click('Next step')
  expect(document.querySelectorAll('.wb-new').length).toBe(0)
})

test('a power is drawn small and raised on the lines board', () => {
  open('exp-order-of-ops')
  click('Learn')
  expect(document.querySelector('[data-line="0"] sup')?.textContent).toBe('2')
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. 5 + 3² × 2.'))
  click('Next step')
  expect(document.querySelector('[data-line="0"] [data-under]')?.textContent).toBe('32')
  expect(screen.getByRole('img').getAttribute('aria-label')).toContain('three squared')
})

test('a side line of working has no = in front, and signs are read as negative', () => {
  open('neg-mul-div')
  click('Learn')
  click('Next step')
  expect(boardLines()).toEqual(['−6 × 7', '6 × 7 = 42'])
  click('Next step')
  // A step that writes nothing leaves the board as it was.
  expect(boardLines().length).toBe(2)
  click('Next step')
  expect(boardLines()).toEqual(['−6 × 7', '6 × 7 = 42', '=−42'])
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. −6 × 7. Working so far: −42.'))
  expect(screen.getByRole('img').getAttribute('aria-label')).toContain('negative forty-two')
})

test('scientific notation hops the point one place at a time: old point crossed out, counted hops, new point', () => {
  open('sci-notation')
  click('Learn')
  expect(boardLines()).toEqual(['4.5 × 106'])
  expect(document.querySelector('[data-line="0"] sup')?.textContent).toBe('6')
  expect(document.querySelectorAll('[data-hops]').length).toBe(0)
  click('Next step')
  expect(document.querySelector('[data-hops]')?.getAttribute('data-hops')).toBe('6')
  expect([...document.querySelectorAll('[data-digit]')].map(e => e.textContent).join('')).toBe('4500000')
  // The 0s written into the empty places are marked.
  expect([...document.querySelectorAll('[data-zero]')].map(e => e.getAttribute('data-digit'))).toEqual(['2', '3', '4', '5', '6'])
  expect(document.querySelectorAll('[data-hop]').length).toBe(6)
  expect([...document.querySelectorAll('.wb-hop-count')].map(e => e.textContent)).toEqual(['1', '2', '3', '4', '5', '6'])
  expect(document.querySelectorAll('[data-strike="point"]').length).toBe(1)
  const cx = (which: string): number => Number(document.querySelector(`[data-point="${which}"]`)!.getAttribute('cx'))
  // The old point is after the 4; the new one is 6 digits to the right, after the last 0.
  const digitX = (i: number): number => Number(document.querySelector(`[data-digit="${i}"]`)!.getAttribute('x'))
  expect(cx('old')).toBeGreaterThan(digitX(0)); expect(cx('old')).toBeLessThan(digitX(1))
  expect(cx('new')).toBeGreaterThan(digitX(6))
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. 4.5 × 10⁶. Working so far: the point hops 6 places to the right.'))
  click('Next step')
  // The hops row is not a line of working, so the answer under it still starts with "=".
  expect(boardLines()[2]).toBe('=4,500,000')
  expect(document.querySelectorAll('[data-under]').length).toBe(0)
  click('Next step')

  click('Another example')
  expect(screen.getByText('3.2 × 10⁻⁴')).toBeTruthy()
  expect(document.querySelector('[data-line="0"] sup')?.textContent).toBe('−4')
  click('Next step')
  // A negative power hops left.
  expect(document.querySelectorAll('[data-hop]').length).toBe(4)
  expect(cx('new')).toBeLessThan(cx('old'))
  expect(cx('new')).toBeGreaterThan(digitX(0)); expect(cx('new')).toBeLessThan(digitX(1))
})

test('the number line board draws ticks and labels, then the hop and the answer point with its number', () => {
  open('number-line')
  click('Learn')
  expect(screen.getByText('Step 1 of 6')).toBeTruthy()
  expect(document.querySelectorAll('.wb-nl-tick').length).toBe(21)
  expect([...document.querySelectorAll('[data-tick-label]')].map(e => e.textContent)).toEqual(['0', '10', '20', '30', '40', '50', '60', '70', '80', '90', '100'])
  // The point is on the line from step 1 with no number by it.
  expect(document.querySelectorAll('[data-point="65"]').length).toBe(1)
  expect(document.querySelector('[data-point="65"] text')).toBeNull()
  expect(document.querySelectorAll('[data-hop]').length).toBe(0)
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. What number is at the point? A number line from 0 to 100.'))

  for (let i = 0; i < 4; i++) click('Next step')
  expect(document.querySelectorAll('[data-hop]').length).toBe(1)
  expect(document.querySelector('.wb-nl-hop-label')?.textContent).toBe('+5')
  // The answer point is larger and ringed, not only coloured, and sits between the 60 and 70 labels.
  const point = document.querySelector('[data-point="65"][data-answer]')!
  expect(point.querySelector('text')?.textContent).toBe('65')
  expect(point.querySelectorAll('circle').length).toBe(2)
  const labelX = (t: string): number => Number([...document.querySelectorAll('[data-tick-label]')].find(e => e.textContent === t)!.getAttribute('x'))
  const cx = Number(point.querySelector('.wb-nl-dot')!.getAttribute('cx'))
  expect(cx).toBeGreaterThan(labelX('60')); expect(cx).toBeLessThan(labelX('70'))
  // Only what this step drew is animated: the hop, its label, and the point's ring, dot and number.
  expect(document.querySelectorAll('.wb-new').length).toBe(5)
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. What number is at the point? A number line from 0 to 100. Marked: 65.'))
  click('Next step')
  expect(document.querySelector('[data-say]')?.textContent).toBe('The point is at 65.')
  expect(document.querySelectorAll('.wb-new').length).toBe(0)
  click('Another example')
  expect(document.querySelectorAll('[data-point="26"]').length).toBe(1)
})

test('reduced motion draws on the number line with no animation', () => {
  open('number-line', { reducedMotion: true })
  click('Learn')
  for (let i = 0; i < 4; i++) click('Next step')
  expect(document.querySelectorAll('.wb-new').length).toBe(0)
})

test('the chart board writes digits into a place value chart, boxes the group being read and writes its words', () => {
  open('read-numbers')
  click('Learn')
  const label = (): string | null => screen.getByRole('img').getAttribute('aria-label')
  const digits = (): string => [...document.querySelectorAll('[data-digit]')].map(e => e.textContent).join('')
  expect(new Set([...document.querySelectorAll('[data-head]')].map(e => e.getAttribute('data-head'))).size).toBe(5)
  expect(digits()).toBe('')
  expect(label()).toBe(speakMath('Whiteboard. Read 47,385 aloud. A place value chart.'))
  click('Next step')
  expect(digits()).toBe('47385')
  expect(document.querySelectorAll('.wb-new').length).toBe(5)
  expect(document.querySelector('[data-group]')).toBeNull()
  click('Next step')
  expect([...document.querySelectorAll('[data-group]')].map(e => e.getAttribute('data-group'))).toEqual(['Thousands', 'Ones'])
  click('Next step')
  // The group being read has a box round it as well as its words under it; the box is gone on the next step.
  expect(document.querySelector('[data-box]')?.getAttribute('data-box')).toBe('0-1')
  expect([...document.querySelectorAll('[data-words]')].map(e => e.textContent)).toEqual(['forty-seven thousand'])
  expect(label()).toBe(speakMath('Whiteboard. Read 47,385 aloud. A place value chart. ten thousands: 4, thousands: 7, hundreds: 3, tens: 8, ones: 5. forty-seven thousand.'))
  click('Next step')
  expect(document.querySelector('[data-box]')?.getAttribute('data-box')).toBe('2-4')
  click('Next step')
  expect(document.querySelector('[data-say]')?.textContent).toBe('Put them together. 47,385 is forty-seven thousand, three hundred eighty-five.')
  expect(document.querySelector('[data-box]')).toBeNull()
  expect(document.querySelectorAll('[data-words]').length).toBe(2)
  expect(document.querySelectorAll('.wb-new').length).toBe(0)
  click('Another example')
  expect(digits()).toBe('')
  expect(screen.getByText('Read 306,412 aloud')).toBeTruthy()
})

test('the chart board draws counters: dots, rings for the second number, a dashed place where one moved from', () => {
  open('add-facts')
  click('Learn')
  // The first example counts on; the second makes ten.
  for (let i = 0; i < 4; i++) click('Next step')
  click('Another example')
  const kinds = (k: string): number => document.querySelectorAll(`[data-counter="${k}"]`).length
  expect([kinds('dot'), kinds('ring'), kinds('gap')]).toEqual([8, 5, 0])
  expect(document.querySelectorAll('[data-frame]').length).toBe(2)
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. 8 + 5. 8 dots; 5 rings.'))
  click('Next step')
  click('Next step')
  // Two rings moved into the ten frame: they left two dashed places, and an arrow with the count shows the move.
  expect([kinds('dot'), kinds('ring'), kinds('gap')]).toEqual([8, 5, 2])
  expect(document.querySelector('[data-arrow] text')?.textContent).toBe('2')
  expect(document.querySelectorAll('.wb-new').length).toBe(7)
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. 8 + 5. 8 dots, 2 rings (10); 3 rings, 2 empty places.'))
  click('Next step')
  click('Next step')
  expect(document.querySelector('[data-note]')?.textContent).toBe('8 + 5 = 10 + 3 = 13')
})

const barParts = (): string[] => [...document.querySelectorAll('.wb-bar [data-part]')].map(e => e.getAttribute('data-part') ?? '')

test('the lines board draws a bar picture above the working: equal parts, the shaded ones filled, a count in the parts', () => {
  open('frac-meaning')
  click('Learn')
  expect(document.querySelector('.whiteboard')?.classList.contains('wb-lines')).toBe(true)
  expect(document.querySelectorAll('.wb-bar').length).toBe(1)
  expect(barParts()).toEqual(Array(8).fill('empty'))
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. 3 of 8 equal parts. A bar cut into 8 equal parts, 0 shaded.'))
  // The picture is new on this step, so it is animated; no line of working is written yet.
  expect(document.querySelectorAll('.wb-bars.wb-new').length).toBe(1)
  expect(boardLines()).toEqual([])

  click('Next step')
  // The new picture takes the place of the last one: still one bar.
  expect(barParts()).toEqual(['shaded', 'shaded', 'shaded', 'empty', 'empty', 'empty', 'empty', 'empty'])
  expect(document.querySelectorAll('.wb-bar-shaded').length).toBe(3)
  click('Next step')
  expect([...document.querySelectorAll('.wb-bar text')].map(e => e.textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
  // A number on a shaded part is drawn in the board colour so it shows on the fill.
  expect(document.querySelectorAll('.wb-bar-num.wb-bar-on').length).toBe(3)
  click('Next step')
  expect([...document.querySelectorAll('.wb-bar text')].map(e => e.textContent)).toEqual(['1', '2', '3'])
  click('Next step')
  // A step that writes a line keeps the picture, and the picture is no longer new.
  expect(document.querySelectorAll('.wb-bar').length).toBe(1)
  expect(document.querySelectorAll('.wb-bars.wb-new').length).toBe(0)
})

test('a fraction is drawn as a number over a number and read as a fraction, never "slash"', () => {
  open('frac-meaning')
  click('Learn')
  click('Next step'); click('Next step'); click('Next step'); click('Next step')
  const f = document.querySelector('[data-line="0"] [data-frac]')!
  expect(f.getAttribute('data-frac')).toBe('3/8')
  expect(f.querySelector('.wb-frac-num')?.textContent).toBe('3')
  expect(f.querySelector('.wb-frac-den')?.textContent).toBe('8')
  // Just worked out: bold as well as coloured. Its line is a tall one.
  expect(f.classList.contains('wb-fresh')).toBe(true)
  expect(document.querySelector('[data-line="0"]')?.classList.contains('wb-tall')).toBe(true)
  const label = screen.getByRole('img').getAttribute('aria-label')!
  expect(label).toBe(speakMath('Whiteboard. 3 of 8 equal parts. A bar cut into 8 equal parts, 3 shaded. Working so far: 3/8.'))
  expect(label).toContain('three eighths')
  expect(label).not.toContain('slash')
  click('Next step')
  expect(document.querySelector('[data-say]')?.textContent).toBe('3/8 of the bar is shaded. It means 3 of 8 equal parts.')
  click('Another example')
  expect(screen.getByText('5 of 6 equal parts')).toBeTruthy()
})

test('a lines lesson with no fraction and no bar picture is drawn as before', () => {
  open('order-of-ops')
  click('Learn')
  click('Next step')
  expect(document.querySelectorAll('.wb-bars, .wb-bar, .wb-tall, [data-frac]').length).toBe(0)
  expect(document.querySelector('.whiteboard')?.getAttribute('style')).toContain('calc(6.8em + 1.6rem)')
})

test('parts being added are striped and parts taken away are crossed out, so colour is never the only cue', () => {
  open('frac-add-sub-like')
  click('Learn')
  click('Next step')
  expect(barParts()).toEqual(['shaded', 'shaded', 'striped', 'striped', 'striped', 'empty', 'empty', 'empty'])
  expect(document.querySelectorAll('.wb-bar-stripe').length).toBe(3)
  // A fraction whose top is a piece of working is read "2 + 3 over 8".
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(speakMath('Whiteboard. 2/8 + 3/8. A bar cut into 8 equal parts, 2 shaded, 3 more striped. Working so far: 2 + 3 over 8.'))
  click('Next step'); click('Next step')
  click('Another example')
  click('Next step')
  expect(barParts()).toEqual(['shaded', 'shaded', 'shaded', 'shaded', 'crossed', 'crossed', 'crossed', 'empty', 'empty', 'empty'])
  expect(document.querySelectorAll('.wb-bar-cross').length).toBe(3)
  expect(screen.getByRole('img').getAttribute('aria-label')).toContain('seven shaded, three of them crossed out')
})

test('a mixed number is one span with its whole number in front, and its wholes are narrow bars side by side', () => {
  open('frac-mixed-improper')
  click('Learn')
  expect(document.querySelectorAll('.wb-bar-row.wb-bar-narrow').length).toBe(3)
  expect(barParts()).toEqual(['shaded', 'shaded', 'shaded', 'shaded', 'shaded', 'empty'])
  const mixed = document.querySelector('[data-line="0"] [data-frac]')!
  expect(mixed.textContent).toBe('234')
  expect(mixed.getAttribute('data-frac')).toBe('3/4')
  expect(screen.getByRole('img').getAttribute('aria-label')).toContain('two and three fourths as an improper fraction')
  click('Next step')
  // Each whole is cut into 4 and the parts are counted.
  expect(barParts().length).toBe(12)
  expect([...document.querySelectorAll('.wb-bar text')].map(e => e.textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
  click('Next step'); click('Next step')
  expect(boardLines()).toEqual(['234', '2 × 4 = 8', '8 + 3 = 11', '=114'])
  expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Working so far: eleven fourths')
})
