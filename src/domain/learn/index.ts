import { additionLesson } from './addition'
import { multiplicationLesson } from './multiplication'
import { subtractionLesson } from './subtraction'
import type { Lesson } from './types'

export type { BoardRow, Lesson, LessonStep, Mark } from './types'

/** Examples for each skill that has a lesson, easiest first. "Another example" moves through them in order. */
const EXAMPLES: Record<string, (() => Lesson)[]> = {
  'add-multidigit': [() => additionLesson(478, 256), () => additionLesson(85, 47), () => additionLesson(3649, 1273)],
  'sub-multidigit': [[82, 47], [635, 281], [1526, 378]].map(([a, b]) => () => subtractionLesson(a, b, 'sub-multidigit')),
  'sub-across-zeros': [[503, 268], [800, 356], [3004, 1278]].map(([a, b]) => () => subtractionLesson(a, b, 'sub-across-zeros')),
  'mul-multidigit': [() => multiplicationLesson(23, 4), () => multiplicationLesson(68, 7), () => multiplicationLesson(306, 8)],
}

/** Skills with a Learn lesson so far. */
export const LESSON_SKILLS: string[] = Object.keys(EXAMPLES)

/** The nth worked example for a skill (wrapping round), or null when the skill has no lesson yet. */
export function lessonFor(skillId: string, n: number): Lesson | null {
  const list = EXAMPLES[skillId]
  if (!list) return null
  return list[((n % list.length) + list.length) % list.length]()
}
