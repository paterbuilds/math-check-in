import { describe, expect, test } from 'vitest'
import { CONFIG } from '../../src/domain/model/config'
import { SKILLS } from '../../src/domain/skillmap'
import { skillUnit, statuses } from '../../src/domain/engine/engine'
import { registerAllTemplates } from '../../src/domain/items'
import { allUnits, run, simStudent } from '../helpers/simStudent'
import { KNOWS_EVERYTHING_BOUND } from '../helpers/bounds/base'

registerAllTemplates()

/**
 * The Data part's measurement (Data ledger, "Measurement baseline"): the knows-everything student, 5% slips, run seed 7,
 * student seeds 1–20. Figures go in the Data ledger after each template task; DATA_ALLOWANCE is raised to the measured
 * max − BASE_BOUND + 20 when needed (never lowered). Set DATA_FIGURES=1 to print them.
 */
describe('Data strand: knows-everything measurement', () => {
  test('5% slips, seeds 1–20: every run finishes within the bound; not yet ≤ 2% of tested units, none on fewer than 2 misses', () => {
    const units = allUnits()
    const counts: number[] = []
    let tested = 0, notYet = 0
    let dataAsked = 0
    // Task D5 (spec §7.1 entries): the question number at which probability and read-pie-chart are first asked, and
    // pct-of-number, the cross-strand prerequisite both wait on.
    const first: Record<string, number[]> = { probability: [], 'read-pie-chart': [], 'pct-of-number': [] }
    for (let seed = 1; seed <= 20; seed++) {
      const r = run(simStudent(new Set(units), 0.05, seed))
      expect([seed, r.finished]).toEqual([seed, true])
      counts.push(r.asked.length)
      dataAsked += r.asked.filter(a => SKILLS.find(s => s.id === a.item.skillId)?.strand === 'data').length
      for (const id of Object.keys(first)) first[id].push(r.asked.findIndex(a => a.item.skillId === id) + 1)
      for (const [u, v] of statuses(r.state)) {
        if (!v.evidence || v.evidence.n === 0) continue
        tested++
        if (v.status !== 'notYet') continue
        notYet++
        const misses = r.state.responses.filter(x => skillUnit(x.item.skillId, x.item.rungId) === u && (x.idk || !x.correct)).length
        expect([seed, u, misses >= CONFIG.notYetMinMisses]).toEqual([seed, u, true])
      }
    }
    const max = Math.max(...counts), min = Math.min(...counts)
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.DATA_FIGURES) {
      console.log(`seed 17 ${counts[16]}; mean ${mean.toFixed(2)}; max ${max}; min ${min}; not yet ${notYet} of ${tested} (${((100 * notYet) / tested).toFixed(2)}%); data questions per run ${(dataAsked / 20).toFixed(2)}`)
      for (const [id, qs] of Object.entries(first)) console.log(`${id} first asked: mean Q${(qs.reduce((a, b) => a + b, 0) / qs.length).toFixed(1)}; max Q${Math.max(...qs)}; min Q${Math.min(...qs)}`)
    }
    // All are reached in every run (0 would mean never asked).
    for (const [id, qs] of Object.entries(first)) expect([id, Math.min(...qs) > 0]).toEqual([id, true])
    expect(dataAsked).toBeGreaterThan(0)
    expect(max).toBeLessThanOrEqual(KNOWS_EVERYTHING_BOUND)
    expect(notYet / tested).toBeLessThanOrEqual(0.02)
  }, 120_000)
})
