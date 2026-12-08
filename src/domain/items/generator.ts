import { createRng } from '../rng'
import type { Rng } from '../rng'
import type { Format, Item } from '../types'

export type ChoiceCount = 2 | 3 | 4

export interface ItemTemplate {
  id: string
  skillId: string
  format: Format
  /** Omit for a template that suits every rung of its skill. */
  rungId?: string
  make(rng: Rng, opts: { choices: ChoiceCount }): Omit<Item, 'id' | 'seed' | 'templateId'>
  /** Independently recomputes the correct answer string for an item (used only by tests). */
  solve(item: Item): string
}

const registry = new Map<string, ItemTemplate>()

/** Registering an id again replaces it, so registration is idempotent. */
export function registerTemplates(ts: ItemTemplate[]): void {
  for (const t of ts) registry.set(t.id, t)
}

export function templatesFor(skillId: string, rungId?: string): ItemTemplate[] {
  return [...registry.values()].filter(t => t.skillId === skillId && (rungId === undefined || t.rungId === undefined || t.rungId === rungId))
}

/** Build an item from a template using the given rng (the rng continues from wherever the caller left it). */
export function instantiate(t: ItemTemplate, rng: Rng, seed: number, choices: ChoiceCount, rungId?: string): Item {
  const made = t.make(rng, { choices })
  const item: Item = { ...made, id: `${t.id}:${seed}`, seed, templateId: t.id }
  if (rungId !== undefined && item.rungId === undefined) item.rungId = rungId
  return item
}

export function generateItem(
  skillId: string,
  opts: { seed: number; format?: Format; rungId?: string; choices: ChoiceCount; exclude?: Set<string> },
): Item {
  const candidates = templatesFor(skillId, opts.rungId)
    .filter(t => (opts.format === undefined || t.format === opts.format) && !opts.exclude?.has(t.id))
  if (candidates.length === 0) {
    const fmt = opts.format ? ` in format "${opts.format}"` : ''
    const rung = opts.rungId ? ` at rung "${opts.rungId}"` : ''
    throw new Error(`No item template available for skill "${skillId}"${fmt}${rung} (after exclusions)`)
  }
  const rng = createRng(opts.seed)
  const t = rng.pick(candidates)
  return instantiate(t, rng, opts.seed, opts.choices, opts.rungId)
}
