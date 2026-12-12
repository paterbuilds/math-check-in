import { describe, expect, test } from 'vitest'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'

registerAllTemplates()

const spotTemplates = SKILLS.flatMap(s => templatesFor(s.id)).filter(t => t.format === 'spotMistake')

describe('spot-the-mistake items', () => {
  test('there are spot-the-mistake templates to check', () => {
    expect(spotTemplates.length).toBeGreaterThan(10)
  })
  // Explicit timeout: every spot-the-mistake template × many seeds, grown with the Stage 4 strands (near or over 5 s under full-suite load).
  test('every spotMistake template offers every worked line as a choice', () => {
    for (const t of spotTemplates) {
      for (const n of [2, 3, 4] as const) {
        for (let seed = 1; seed <= 200; seed++) {
          const item = instantiate(t, createRng(seed), seed, n)
          const where = `${t.id} n=${n} seed=${seed}`
          if (item.visual?.kind !== 'worked') throw new Error(`${where}: no worked lines`)
          const lines = item.visual.lines
          expect(item.choices?.map(c => c.id), where).toEqual(lines.map((_, i) => `line${i + 1}`))
          expect(item.choices!.map(c => c.label), where).toEqual(lines.map((_, i) => `Line ${i + 1}`))
          const noError = item.choices!.filter(c => c.error === undefined)
          expect(noError, where).toHaveLength(1)
          expect(item.answer, where).toEqual({ kind: 'choice', choiceId: noError[0].id })
          for (const c of item.choices!) if (c.error !== undefined) expect(c.error, where).toBe('unknown')
        }
      }
    }
  }, 60_000)
})
