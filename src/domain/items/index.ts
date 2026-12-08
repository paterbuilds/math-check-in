import { registerFacts } from './facts'
import { registerMultidigit } from './multidigit'
import { registerNumberSense } from './numberSense'
import { registerOrderOfOps } from './orderOfOps'
import { registerWordProblems } from './wordProblems'

export { generateItem, registerTemplates, templatesFor } from './generator'
export type { ItemTemplate } from './generator'

/** Facts, multi-digit size ladders and order of operations. Idempotent. */
export function registerWholeOps(): void {
  registerFacts()
  registerMultidigit()
  registerOrderOfOps()
}

/** Registers every template set. Later tasks append their register function here. Idempotent. */
export function registerAllTemplates(): void {
  registerNumberSense()
  registerWordProblems()
  registerWholeOps()
}
