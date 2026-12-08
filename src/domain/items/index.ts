import { registerNumberSense } from './numberSense'

export { generateItem, registerTemplates, templatesFor } from './generator'
export type { ItemTemplate } from './generator'

/** Registers every template set. Later tasks append their register function here. Idempotent. */
export function registerAllTemplates(): void {
  registerNumberSense()
}
