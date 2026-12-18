import fc from 'fast-check'
import { biggestChangeLesson, countUpJumps, graphDiffLesson, graphReadLesson } from '../../../src/domain/learn/graphs'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

const MEALS = { kind: 'barGraph' as const, title: 'Meals sold', valueLabel: 'Meals', categories: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], values: [40, 25, 30, 55, 25, 20], max: 70, step: 10 }
const BILL = { kind: 'lineGraph' as const, title: 'Electric bill', valueLabel: 'Dollars', categories: ['March', 'April', 'May', 'June', 'July'], series: [{ label: 'Bill', values: [130, 90, 140, 190, 90] }], min: 40, max: 220, step: 20 }

test('a bar on a gridline is read straight across', () => {
  const l = graphReadLesson('The graph shows meals sold at a food truck. How many meals were sold on Monday?', MEALS, 'Monday')
  expect(l.skillId).toBe('read-bar-graph')
  expect(l.steps[0].figure).toEqual(MEALS)
  expect(says(l)).toEqual([
    'The graph shows meals sold at a food truck. How many meals were sold on Monday?',
    'Find the Monday bar along the bottom. Look at where its top ends.',
    'Read across to the scale on the left: the top of the bar is on the 40 line.',
    'The answer is 40.',
  ])
  expect(lines(l)).toEqual(['Monday: 40'])
})

test('a bar between gridlines is halfway between them', () => {
  const l = graphReadLesson('How many meals were sold on Tuesday?', MEALS, 'Tuesday')
  expect(says(l).slice(2, 4)).toEqual([
    'The scale counts by 10s. The top of the bar is between the 20 line and the 30 line.',
    'It is halfway between them. Halfway between 20 and 30 is 25.',
  ])
  expect(lines(l)).toEqual(['between 20 and 30', 'Tuesday: 25'])
  expect(lastFresh(l)).toBe('25')
})

test('how many more: subtract the two readings, or count up the gridlines', () => {
  const s = graphDiffLesson('How many more meals were sold on Thursday than on Saturday?', MEALS, 'Thursday', 'Saturday', 'subtract')
  expect(says(s).slice(-2)).toEqual(['How many more means take away: 55 − 20 = 35.', 'The answer is 35.'])
  expect(lines(s)).toEqual(['between 50 and 60', 'Thursday: 55', 'Saturday: 20', '55 − 20 = 35'])
  const c = graphDiffLesson('How many more meals were sold on Monday than on Friday?', MEALS, 'Monday', 'Friday', 'count')
  expect(says(c).slice(-3)).toEqual([
    'Count up the gridlines from Friday, 25, to Monday, 40: 5, then 10.',
    'Add the jumps: 5 + 10 = 15.',
    'The answer is 15.',
  ])
  expect(lines(c).slice(-2)).toEqual(['5 + 10', '= 15'])
})

test('a line graph: a point, a change, and the biggest drop', () => {
  const p = graphReadLesson('The graph shows the electric bill each month. How many dollars was the bill in May?', BILL, 'May')
  expect(p.skillId).toBe('read-line-graph')
  expect(says(p)[1]).toBe('Find May along the bottom, then go up to the point on the line above it.')
  expect(says(p)[2]).toBe('Read across to the scale on the left: the point is on the 140 line.')
  const d = graphDiffLesson('How many dollars did the bill go down from June to July?', BILL, 'June', 'July', 'subtract')
  expect(says(d).slice(-2)[0]).toBe('The change is the larger value minus the smaller: 190 − 90 = 100.')
  const b = biggestChangeLesson('Between which two months did the bill drop the most? How many dollars did it drop?', BILL, 'drop')
  expect(says(b).slice(1)).toEqual([
    'Go along the line one point at a time. For each step, see if it goes down, and by how much.',
    'March to April: 130 to 90 goes down 40.',
    'April to May: 90 to 140 goes up, so it is not a drop.',
    'May to June: 140 to 190 goes up, so it is not a drop.',
    'June to July: 190 to 90 goes down 100.',
    'The biggest drop is 100, from June to July.',
    'The answer is 100.',
  ])
  expect(lastFresh(b)).toBe('100')
  expect(() => graphReadLesson('Q?', { ...MEALS, values: [43, 25, 30, 55, 25, 20] }, 'Monday')).toThrow()
})

test('property: counting up and subtracting agree, and every step is short', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 14 }), fc.integer({ min: 0, max: 14 }), fc.constantFrom(2, 10, 50), (x, y, step) => {
    const vals = [x * step / 2, y * step / 2]
    const g = { ...MEALS, categories: ['A', 'B'], values: vals, max: 7 * step + step, step }
    const s = graphDiffLesson('Q?', g, 'A', 'B', 'subtract')
    const d = String(Math.abs(vals[0] - vals[1]))
    expect(lastFresh(s).replace(/,/g, '')).toBe(d); shortSteps(s)
    if (vals[0] !== vals[1]) { const c = graphDiffLesson('Q?', g, 'A', 'B', 'count'); expect(lastFresh(c).replace(/,/g, '')).toBe(d); shortSteps(c) }
    else expect(() => graphDiffLesson('Q?', g, 'A', 'B', 'count')).toThrow()
    expect(countUpJumps(Math.min(...vals), Math.max(...vals), 0, step).reduce((a, b) => a + b, 0)).toBe(Math.abs(vals[0] - vals[1]))
  }))
})
