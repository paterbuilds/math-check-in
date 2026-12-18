import fc from 'fast-check'
import { readClockLesson } from '../../../src/domain/learn/clockRead'
import { clockText } from '../../../src/domain/items/time'
import { lastFresh, lines, says, shortSteps } from './figHelpers'

test('4:40 is read hour first, then the minutes counted by 5s, with the clock beside the working', () => {
  const l = readClockLesson(4, 40)
  expect(l.board).toBe('figure')
  expect(l.skillId).toBe('time-read')
  expect(l.title).toBe('What time does the clock show?')
  expect(l.steps[0].figure).toEqual({ kind: 'clock', hours: 4, minutes: 40 })
  expect(says(l)).toEqual([
    'What time does the clock show? The short hand shows the hour. The long hand shows the minutes.',
    'The short hand is past the 4 but not yet at the 5. So the hour is still 4.',
    'The long hand points at the 8. Count by 5s from the 12 to the 8: 5, 10, 15, 20, 25, 30, 35, 40.',
    'Write the hour, then a colon, then the minutes.',
    'The clock shows 4:40. You can also say 20 minutes to 5.',
  ])
  expect(lines(l)).toEqual(['Hour: 4', 'Minutes: 8 × 5 = 40', '4:40'])
  expect(l.steps.filter(s => s.line).every(s => s.note)).toBe(true)
  expect(lastFresh(l)).toBe('4:40')
})

test('minutes between the 5s are counted by 5s, then on by ones', () => {
  const l = readClockLesson(7, 53)
  expect(says(l)[2]).toBe('The long hand is 3 small marks past the 10. Count by 5s to the 10: 5, 10, 15, 20, 25, 30, 35, 40, 45, 50. Then count on 3 more: 51, 52, 53.')
  expect(lines(l)).toEqual(['Hour: 7', 'Minutes: 50 + 3 = 53', '7:53'])
  expect(says(l)[4]).toBe('The clock shows 7:53. You can also say 7 minutes to 8.')
})

test('on the hour, and a few minutes past it, the minutes are written with 2 digits', () => {
  const l = readClockLesson(5, 0)
  expect(says(l).slice(1, 4)).toEqual([
    'The short hand points at the 5. So the hour is 5.',
    'The long hand points at the 12. That means 0 minutes past the hour.',
    'Write the hour, then a colon, then the minutes as 2 digits: 00.',
  ])
  expect(lines(l)).toEqual(['Hour: 5', 'Minutes: 0', '5:00'])
  expect(says(l)[4]).toBe("The clock shows 5:00. You can also say 5 o'clock.")
  const k = readClockLesson(12, 3)
  expect(says(k)[2]).toBe('The long hand is 3 small marks past the 12. So it is 3 minutes past the hour.')
  expect(says(k)[3]).toBe('Write the hour, then a colon, then the minutes as 2 digits: 03.')
  expect(says(k)[1]).toBe('The short hand is past the 12 but not yet at the 1. So the hour is still 12.')
})

test('the words example says how many minutes are left to the next hour', () => {
  const l = readClockLesson(2, 45, true)
  expect(says(l).slice(4)).toEqual([
    'There are 60 minutes in an hour. 60 − 45 = 15, so there are 15 minutes to go before 3.',
    '15 minutes is a quarter of an hour. So 2:45 is quarter to 3.',
    'The clock shows 2:45, or quarter to 3.',
  ])
  expect(lines(l)).toEqual(['Hour: 2', 'Minutes: 9 × 5 = 45', '2:45', '60 − 45 = 15', 'quarter to 3'])
  expect(() => readClockLesson(2, 20, true)).toThrow()
})

test('any clock time is read back as the time it shows, in short plain steps', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 12 }), fc.integer({ min: 0, max: 59 }), (h, m) => {
    const l = readClockLesson(h, m)
    shortSteps(l)
    expect(lines(l)[2]).toBe(clockText({ h, m }))
    expect(lastFresh(l)).toBe(clockText({ h, m }))
    expect(l.steps[0].figure).toEqual({ kind: 'clock', hours: h, minutes: m })
  }))
})
