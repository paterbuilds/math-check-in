import { formatNumber } from '../items/distractors'
import { toWords } from '../items/numberSense'
import { chartFor, groupsOf, spokenNumber, wholeNumber } from './chart'
import type { ChartLesson, ChartStep } from './types'

/** Writing a number from its words: listen for the group names, give every group after the first 3 digits, fill empty places with 0s. */
export function writeNumberLesson(n: number): ChartLesson {
  wholeNumber(n)
  const gs = groupsOf(n)
  const shown = formatNumber(n)
  const heard = gs.filter(g => g.word && g.value > 0).map(g => `“${g.word}”`)
  const steps: ChartStep[] = [
    { say: `Write this number in digits: ${spokenNumber(n)}. Listen for ${heard.join(' and ')}. ${heard.length > 1 ? 'Each word' : 'That word'} ends a group.` },
    { say: `${gs.length === 2 ? 'You hear “thousand”, so there is a thousands group, then a ones group.' : 'You hear “million”, so there are three groups: millions, thousands and ones.'} Every group after the first needs exactly 3 digits.`, groups: true },
  ]
  let last = ''
  gs.forEach((g, i) => {
    const w = toWords(g.value)
    const where = g.word ? `Before “${g.word}”` : `After “${last}”`
    const k = String(g.value).length
    const say = g.value === 0
      ? (g.word ? `You do not hear “${g.word}” at all. Fill the ${g.name} group with 0s: 000.` : `After “${last}” you hear nothing more. Fill the ones group with 0s: 000.`)
      : i > 0 && k < 3 ? `${where} you hear ${w}. That is only ${k} digit${k > 1 ? 's' : ''}, so write ${k === 2 ? 'a 0' : '0s'} in front to fill 3 places: ${g.digits}.`
        : `${where} you hear ${w}. Write ${g.digits} in the ${g.name} group.${g.digits.includes('0') ? ' Write a 0 for each place you do not hear.' : ''}`
    if (g.word && g.value > 0) last = g.word
    steps.push({ say, box: g.cols, digits: [...g.digits].map((text, j) => ({ col: g.cols[0] + j, text, ...(text === '0' ? { zero: true as const } : {}) })) })
  })
  steps.push({ say: `Read the chart from left to right. Put a comma between the groups: ${shown}.`, note: shown })
  steps.push({ say: `In digits, the number is ${shown}.` })
  return { board: 'chart', skillId: 'type-spoken-numbers', title: `Write in digits: ${spokenNumber(n)}`, ...chartFor(n), steps }
}
