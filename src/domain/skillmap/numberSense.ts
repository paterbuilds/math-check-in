import type { Skill } from '../types'

export const NUMBER_SENSE_SKILLS: Skill[] = [
  { id: 'read-numbers', strand: 'numberSense', name: 'Read numbers aloud', prereqs: [], formats: [], calculator: false, teacherCheckOnly: true },
  { id: 'type-spoken-numbers', strand: 'numberSense', name: 'Write numbers from spoken form', prereqs: ['read-numbers'], formats: ['spokenToTyped', 'writtenToSpoken', 'spotMistake'], calculator: false },
  { id: 'place-value', strand: 'numberSense', name: 'Place value', prereqs: ['type-spoken-numbers'], formats: ['visual', 'symbolic', 'word', 'spotMistake'], calculator: false },
  { id: 'compare-order', strand: 'numberSense', name: 'Compare and order numbers', prereqs: ['place-value'], formats: ['symbolic', 'visual', 'word'], calculator: false },
  { id: 'rounding', strand: 'numberSense', name: 'Rounding', prereqs: ['place-value', 'compare-order'], formats: ['symbolic', 'word', 'spotMistake'], calculator: false },
  { id: 'number-line', strand: 'numberSense', name: 'Number line', prereqs: ['compare-order'], formats: ['visual', 'symbolic', 'word'], calculator: false },
]
