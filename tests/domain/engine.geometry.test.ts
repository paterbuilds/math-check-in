import { describe, expect, test } from 'vitest'
import { CONFIG } from '../../src/domain/model/config'
import { SKILLS } from '../../src/domain/skillmap'
import { nextItem, skillUnit, statuses } from '../../src/domain/engine/engine'
import { registerAllTemplates } from '../../src/domain/items'
import { allUnits, run, simStudent } from '../helpers/simStudent'
import { KNOWS_EVERYTHING_BOUND } from '../helpers/bounds'

registerAllTemplates()

/**
 * The Geometry part's knows-everything measurement (design §7.3, §13.1; Task F4): 5% slips, run seed 7, student seeds
 * 1–20, checked against the one KNOWS_EVERYTHING_BOUND (Ruling F7; its figures are in tests/helpers/bounds.ts).
 */
describe('knows-everything with the Geometry strand (5% slips, seeds 1–20)', () => {
  test('every run finishes within KNOWS_EVERYTHING_BOUND; every geometry skill is reached; not yet ≤ 2% of tested units, none on < 2 misses', () => {
    const units = allUnits()
    const geometry = SKILLS.filter(s => s.strand === 'geometry').map(s => s.id)
    const counts: number[] = []
    let tested = 0, notYet = 0
    for (let seed = 1; seed <= 20; seed++) {
      const r = run(simStudent(new Set(units), 0.05, seed))
      expect([seed, r.finished]).toEqual([seed, true])
      expect(nextItem(r.state, 99)).toBeNull()
      counts.push(r.asked.length)
      const st = statuses(r.state)
      // Every geometry skill is reached, unless a geometry skill it builds on ended not yet after slips, or is itself
      // blocked (Task G5: area-composite and volume-box sit above the entry, and the engine never tests a skill above a
      // not-yet one). U5-2 (user decision, replacing Ruling G25): the walk does not enter a skill while any same-strand
      // prerequisite ended not yet, so formula-sheet waits on circle-area as well as volume-box.
      const geoPrereqs = (id: string): string[] => SKILLS.find(s => s.id === id)!.prereqs.filter(p => geometry.includes(p))
      const blocked = (id: string): boolean => geoPrereqs(id).some(p => st.get(skillUnit(p))?.status === 'notYet' || blocked(p))
      for (const id of geometry) {
        if (blocked(id)) expect([seed, id, st.get(skillUnit(id))?.status]).toEqual([seed, id, 'untested'])
        else expect([seed, id, st.get(skillUnit(id))?.status]).toEqual([seed, id, expect.stringMatching(/^(mastered|assumed|notYet)$/)])
      }
      for (const [u, v] of st) {
        if (!v.evidence || v.evidence.n === 0) continue
        tested++
        if (v.status !== 'notYet') continue
        notYet++
        const misses = r.state.responses.filter(x => skillUnit(x.item.skillId, x.item.rungId) === u && (x.idk || !x.correct)).length
        expect([seed, u, misses >= CONFIG.notYetMinMisses]).toEqual([seed, u, true])
      }
    }
    expect(Math.max(...counts)).toBeLessThanOrEqual(KNOWS_EVERYTHING_BOUND)
    expect(notYet / tested).toBeLessThanOrEqual(0.02)
  }, 120_000)
  test('with no slips (seeds 1–20), every geometry skill ends mastered or assumed', () => {
    const units = allUnits()
    const geometry = SKILLS.filter(s => s.strand === 'geometry').map(s => s.id)
    for (let seed = 1; seed <= 20; seed++) {
      const st = statuses(run(simStudent(new Set(units), 0, seed)).state)
      for (const id of geometry) expect([seed, id, st.get(skillUnit(id))?.status]).toEqual([seed, id, expect.stringMatching(/^(mastered|assumed)$/)])
    }
  }, 120_000)
  test('U5-2: formula-sheet is never asked while circle-area ended not yet, even with volume-box mastered', () => {
    // A student who knows everything but circle-area, no slips; premise: no lucky guess on circle-area (it ends not yet).
    const knows = new Set(allUnits().filter(u => u !== 'circle-area'))
    let seen = 0
    for (let seed = 1; seed <= 10; seed++) {
      const r = run(simStudent(knows, 0, seed))
      const diag = statuses(r.diagnosticState)
      if (diag.get('circle-area')?.status !== 'notYet') continue
      seen++
      expect([seed, diag.get('volume-box')?.status]).toEqual([seed, expect.stringMatching(/^(mastered|assumed)$/)])
      expect([seed, r.state.responses.some(x => x.item.skillId === 'formula-sheet')]).toEqual([seed, false])
      expect([seed, diag.get('formula-sheet')?.status]).toEqual([seed, 'untested'])
    }
    expect(seen).toBeGreaterThanOrEqual(3)
  }, 120_000)
})
