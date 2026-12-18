import fc from 'fast-check'
import { elapsedBetweenLesson, elapsedEndLesson } from '../../../src/domain/learn/elapsed'
import { clockAt, clockText, durationText } from '../../../src/domain/items/time'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

const T = (h: number, m: number): number => h * 60 + m

test('a shift end, counted up: whole hours first, then the minutes to the next hour and on', () => {
  const l = elapsedEndLesson(T(7, 45), 510, 'count')
  expect(l.skillId).toBe('time-elapsed')
  expect(l.steps[0].figure).toEqual({ kind: 'clock', hours: 7, minutes: 45 })
  expect(says(l)).toEqual([
    'A work shift starts at 7:45 in the morning, the time on the clock. It lasts 8 hours 30 minutes. When does it end?',
    'Count on the 8 hours first: 8:45, 9:45, 10:45, 11:45, 12:45, 1:45, 2:45, 3:45. After 12 noon the hours start again at 1.',
    'Now the 30 minutes. 15 minutes takes 3:45 up to the next hour, 4:00.',
    'That leaves 30 − 15 = 15 minutes. 4:00 + 15 minutes = 4:15.',
    'The shift ends at 4:15 in the afternoon.',
  ])
  expect(lines(l)).toEqual(['7:45 + 8 hours = 3:45', '3:45 + 15 minutes = 4:00', '4:00 + 15 minutes = 4:15'])
  expect(lastFresh(l)).toBe('4:15')
  expect(l.steps[3].figure).toEqual({ kind: 'clock', hours: 4, minutes: 15 })
})

test('a shift end, hours and minutes apart: 75 minutes is traded for 1 hour 15 minutes, past 12 take 12 away', () => {
  const l = elapsedEndLesson(T(7, 45), 510, 'apart')
  expect(says(l).slice(1)).toEqual([
    'Add the hours and the minutes apart. Hours: 7 + 8 = 15.',
    'Minutes: 45 + 30 = 75.',
    'There are 60 minutes in an hour. 75 − 60 = 15, so 75 minutes is 1 hour 15 minutes.',
    'Add that 1 hour: 15 + 1 = 16. Keep the 15 minutes.',
    'A clock only goes up to 12. 16 − 12 = 4, so it is 4:15 in the afternoon.',
    'The shift ends at 4:15 in the afternoon.',
  ])
  expect(lines(l)).toEqual(['7 + 8 = 15', '45 + 30 = 75', '75 minutes = 1 hour 15 minutes', '16:15', '4:15'])
  expect(lastFresh(l)).toBe('4:15')
})

test('minutes that do not reach the next hour are added in one step', () => {
  const l = elapsedEndLesson(T(6, 10), 150, 'count')
  expect(says(l).slice(1)).toEqual([
    'Count on the 2 hours first: 7:10, 8:10.',
    'Now the 30 minutes. 8:10 + 30 minutes = 8:40.',
    'The shift ends at 8:40 in the morning.',
  ])
  const k = elapsedEndLesson(T(6, 10), 150, 'apart')
  expect(lines(k)).toEqual(['6 + 2 = 8', '10 + 30 = 40', '8:40'])
  expect(() => elapsedEndLesson(T(13, 10), 60, 'apart')).toThrow()
})

test('how long a trip takes, counted up in jumps: to the next hour, whole hours, the minutes left', () => {
  const l = elapsedBetweenLesson(T(9, 40), T(13, 15), 'count')
  expect(l.steps[0].figure).toEqual({ kind: 'clock', hours: 9, minutes: 40 })
  expect(says(l)).toEqual([
    'A bus leaves at 9:40 in the morning, the time on the clock. It arrives at 1:15 in the afternoon. How long is the trip?',
    'Count up to the next hour. From 9:40 to 10:00 is 20 minutes.',
    'Count the whole hours: 11:00, 12:00, 1:00. From 10:00 to 1:00 is 3 hours.',
    'Count the minutes left. From 1:00 to 1:15 is 15 minutes.',
    'Add the jumps: 3 hours, and 20 + 15 = 35 minutes.',
    'The trip takes 3 hours 35 minutes.',
  ])
  expect(lines(l)).toEqual(['9:40 to 10:00 = 20 minutes', '10:00 to 1:00 = 3 hours', '1:00 to 1:15 = 15 minutes', '3 hours 35 minutes'])
})

test('how long a trip takes, by taking the start from the end: an afternoon hour gets 12 added, and 1 hour is traded for 60 minutes', () => {
  const l = elapsedBetweenLesson(T(9, 40), T(13, 15), 'subtract')
  expect(says(l).slice(1)).toEqual([
    'The bus arrives in the afternoon. Add 12 to its hour, so both times count from midnight: 1 + 12 = 13.',
    'Take the start from the end: 13:15 − 9:40.',
    '40 minutes cannot come out of 15. Trade 1 hour for 60 minutes: 12 hours, and 15 + 60 = 75 minutes.',
    'Minutes: 75 − 40 = 35. Hours: 12 − 9 = 3.',
    'The trip takes 3 hours 35 minutes.',
  ])
  expect(lines(l)).toEqual(['1:15 = 13:15', '13:15 − 9:40', '12:75 − 9:40', '3 hours 35 minutes'])
})

test('jumps that add up to over an hour are traded, and a start or end on the hour skips its jump', () => {
  const l = elapsedBetweenLesson(T(8, 15), T(10, 50), 'count')
  expect(says(l)[4]).toBe('Add the jumps: 1 hour, and 45 + 50 = 95 minutes. 95 minutes is 1 hour 35 minutes, so the trip takes 2 hours 35 minutes.')
  expect(lastFresh(l)).toBe('2 hours 35 minutes')
  const k = elapsedBetweenLesson(T(9, 0), T(11, 20), 'count')
  expect(says(k).slice(1, 3)).toEqual(['Count the whole hours: 10:00, 11:00. From 9:00 to 11:00 is 2 hours.', 'Count the minutes left. From 11:00 to 11:20 is 20 minutes.'])
  const s = elapsedBetweenLesson(T(9, 10), T(9, 55), 'count')
  expect(says(s).slice(1)).toEqual(['From 9:10 to 9:55 is 45 minutes.', 'The trip takes 45 minutes.'])
})

const day = fc.integer({ min: 5 * 60, max: 11 * 60 + 55 })
const length = fc.integer({ min: 4, max: 117 }).map(k => k * 5)

test('every shift end and trip length comes out right, both ways, in short plain steps', () => {
  fc.assert(fc.property(day, length, (start, d) => {
    for (const method of ['count', 'apart'] as const) {
      const l = elapsedEndLesson(start, d, method)
      shortSteps(l)
      expect(lastFresh(l)).toBe(clockText(clockAt(start + d)))
    }
    for (const method of ['count', 'subtract'] as const) {
      const l = elapsedBetweenLesson(start, start + d, method)
      shortSteps(l)
      expect(lastFresh(l)).toBe(durationText(d))
    }
  }))
})
