import fc from 'fast-check'
import { writeNumberLesson } from '../../../src/domain/learn/chartWrite'
import { lessonFor } from '../../../src/domain/learn'
import { chartDigits, lastNote, says, shortSteps } from './chartHelpers'

test('sixty thousand, four hundred eight: a group at a time, with 0s for the places not heard', () => {
  const l = writeNumberLesson(60408)
  expect(l).toMatchObject({ board: 'chart', skillId: 'type-spoken-numbers', title: 'Write in digits: sixty thousand, four hundred eight' })
  expect(says(l)).toEqual([
    'Write this number in digits: sixty thousand, four hundred eight. Listen for “thousand”. That word ends a group.',
    'You hear “thousand”, so there is a thousands group, then a ones group. Every group after the first needs exactly 3 digits.',
    'Before “thousand” you hear sixty. Write 60 in the thousands group. Write a 0 for each place you do not hear.',
    'After “thousand” you hear four hundred eight. Write 408 in the ones group. Write a 0 for each place you do not hear.',
    'Read the chart from left to right. Put a comma between the groups: 60,408.',
    'In digits, the number is 60,408.',
  ])
  expect(l.steps[2]).toEqual({ say: says(l)[2], box: [0, 1], digits: [{ col: 0, text: '6' }, { col: 1, text: '0', zero: true }] })
  expect(l.steps[3].digits).toEqual([{ col: 2, text: '4' }, { col: 3, text: '0', zero: true }, { col: 4, text: '8' }])
  expect(lastNote(l)).toBe('60,408')
})

test('a short group gets 0s in front, and a group that is not heard is all 0s', () => {
  expect(says(writeNumberLesson(7052))[3]).toBe('After “thousand” you hear fifty-two. That is only 2 digits, so write a 0 in front to fill 3 places: 052.')
  const l = writeNumberLesson(3005090)
  expect(says(l).slice(0, 5)).toEqual([
    'Write this number in digits: three million, five thousand, ninety. Listen for “million” and “thousand”. Each word ends a group.',
    'You hear “million”, so there are three groups: millions, thousands and ones. Every group after the first needs exactly 3 digits.',
    'Before “million” you hear three. Write 3 in the millions group.',
    'Before “thousand” you hear five. That is only 1 digit, so write 0s in front to fill 3 places: 005.',
    'After “thousand” you hear ninety. That is only 2 digits, so write a 0 in front to fill 3 places: 090.',
  ])
  expect(says(writeNumberLesson(2000300)).slice(3, 5)).toEqual(['You do not hear “thousand” at all. Fill the thousands group with 0s: 000.', 'After “million” you hear three hundred. Write 300 in the ones group. Write a 0 for each place you do not hear.'])
  expect(says(writeNumberLesson(14000))[3]).toBe('After “thousand” you hear nothing more. Fill the ones group with 0s: 000.')
  expect(() => writeNumberLesson(500)).toThrow()
})

test('property: the chart ends up holding the number, with every 0 marked as written in', () => {
  fc.assert(fc.property(fc.integer({ min: 1000, max: 999_999_999 }), n => {
    const l = writeNumberLesson(n)
    expect(Number(chartDigits(l))).toBe(n)
    expect(Number(lastNote(l)!.replace(/,/g, ''))).toBe(n)
    for (const d of l.steps.flatMap(s => s.digits ?? [])) expect(d.zero === true).toBe(d.text === '0')
    shortSteps(l)
  }))
})

test('type-spoken-numbers has three registered examples', () => {
  expect([0, 1, 2].map(k => lessonFor('type-spoken-numbers', k)?.title)).toEqual(['Write in digits: sixty thousand, four hundred eight', 'Write in digits: seven thousand, fifty-two', 'Write in digits: three million, five thousand, ninety'])
})
