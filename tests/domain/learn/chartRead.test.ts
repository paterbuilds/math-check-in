import fc from 'fast-check'
import { readNumberLesson } from '../../../src/domain/learn/chart'
import { lessonFor } from '../../../src/domain/learn'
import { fromWords } from '../../../src/domain/items/numberSense'
import { speakMath } from '../../../src/domain/speakMath'
import { chartDigits, says, shortSteps } from './chartHelpers'

test('47,385: digits in the chart, groups of three, each group read and named', () => {
  const l = readNumberLesson(47385)
  expect(l).toMatchObject({ board: 'chart', skillId: 'read-numbers', title: 'Read 47,385 aloud', columns: ['ten thousands', 'thousands', 'hundreds', 'tens', 'ones'], groups: [{ name: 'Thousands', cols: [0, 1] }, { name: 'Ones', cols: [2, 4] }] })
  expect(says(l)).toEqual([
    'Read 47,385 aloud. Start with a place value chart. Every digit gets a column of its own.',
    'Write the digits in the chart. The last digit, 5, goes in the ones. The first digit, 4, lands in the ten thousands.',
    'The comma splits the number into groups of three, counted from the right. The right group is the ones group. The left group is the thousands group.',
    'Start on the left. Read the thousands group like a small number: forty-seven. Then say the group’s name: thousand.',
    'Read the ones group the same way: three hundred eighty-five. The ones group has no name to say.',
    'Put them together. 47,385 is forty-seven thousand, three hundred eighty-five.',
  ])
  expect(l.steps[1].digits).toEqual([{ col: 0, text: '4' }, { col: 1, text: '7' }, { col: 2, text: '3' }, { col: 3, text: '8' }, { col: 4, text: '5' }])
  expect(l.steps[2]).toEqual({ say: says(l)[2], groups: true })
  expect(l.steps[3]).toEqual({ say: says(l)[3], box: [0, 1], words: [{ cols: [0, 1], text: 'forty-seven thousand' }] })
  expect(l.steps[4].words).toEqual([{ cols: [2, 4], text: 'three hundred eighty-five' }])
  expect(speakMath(says(l)[5])).toContain('forty-seven thousand')
})

test('0s inside a group, a group of all 0s, and millions', () => {
  expect(says(readNumberLesson(306412))[3]).toBe('Start on the left. Read the thousands group like a small number: three hundred six. Then say the group’s name: thousand. The 0 is not read. It only holds its place.')
  const l = readNumberLesson(2050008)
  expect(says(l).slice(2)).toEqual([
    'The commas split the number into groups of three, counted from the right. From the left, the groups are millions, thousands and ones.',
    'Start on the left. Read the millions group like a small number: two. Then say the group’s name: million.',
    'Next, the thousands group: fifty. Then say its name: thousand. The 0s are not read. They only hold their places.',
    'Read the ones group the same way: eight. The ones group has no name to say. The 0s are not read. They only hold their places.',
    'Put them together. 2,050,008 is two million, fifty thousand, eight.',
  ])
  const z = readNumberLesson(4000000)
  expect(says(z).slice(4)).toEqual(['The thousands group is all 0s. Say nothing for it, not even its name.', 'The ones group is all 0s, so there is nothing more to say.', 'Put them together. 4,000,000 is four million.'])
  expect(z.steps[4]).toEqual({ say: says(z)[4], box: [1, 3] })
  expect(() => readNumberLesson(999)).toThrow()
  expect(() => readNumberLesson(1e9)).toThrow()
})

test('property: the words written under the chart say the number, and the chart holds its digits', () => {
  fc.assert(fc.property(fc.integer({ min: 1000, max: 999_999_999 }), n => {
    const l = readNumberLesson(n)
    expect(chartDigits(l)).toBe(String(n))
    const words = l.steps.flatMap(s => s.words ?? []).sort((a, b) => a.cols[0] - b.cols[0]).map(w => w.text)
    expect(fromWords(words.join(' '))).toBe(n)
    expect(fromWords(says(l)[l.steps.length - 1].replace(/^.* is /, '').replace(/[,.]/g, ''))).toBe(n)
    expect(l.groups!.map(g => g.cols[1] - g.cols[0] + 1).slice(1).every(w => w === 3)).toBe(true)
    shortSteps(l)
  }))
})

test('read-numbers has three registered examples, easiest first', () => {
  expect([0, 1, 2].map(k => lessonFor('read-numbers', k)?.title)).toEqual(['Read 47,385 aloud', 'Read 306,412 aloud', 'Read 2,050,008 aloud'])
})
