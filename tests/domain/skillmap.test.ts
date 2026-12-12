import { describe, expect, test } from 'vitest'
import { buildGraph } from '../../src/domain/skillmap/graph'
import { SKILLS, STRANDS } from '../../src/domain/skillmap'
import { GEOMETRY_ENTRIES } from '../../src/domain/skillmap/geometry'
import { DATA_ENTRIES } from '../../src/domain/skillmap/data'
import { BLOCK_TEXT, contrastRatio, fadedColor } from '../../src/ui/blocks/Block'
import type { Skill } from '../../src/domain/types'

/** Strands of Stages 1–4 (order 1–8): later strands' skills may take their skills as prerequisites, never the reverse. */
const UP_TO_STAGE4 = new Set(STRANDS.filter(s => s.order <= 8).map(s => s.id))

const sk = (id: string, prereqs: string[]): Skill => ({
  id, strand: 'numberSense', name: id, prereqs, formats: ['symbolic'], calculator: false,
})

describe('skill map', () => {
  test('stage-1 graph builds with no cycles and no unknown prereqs', () => {
    expect(() => buildGraph(SKILLS)).not.toThrow()
  })
  test('cycle is rejected', () => {
    expect(() => buildGraph([sk('a', ['b']), sk('b', ['a'])])).toThrow(/cycle/)
  })
  test('unknown prereq is rejected', () => {
    expect(() => buildGraph([sk('a', ['zzz'])])).toThrow(/zzz/)
  })
  test('every measurable skill has ≥3 formats', () => {
    for (const s of SKILLS.filter(s => !s.teacherCheckOnly)) {
      expect(s.formats.length, s.id).toBeGreaterThanOrEqual(3)
    }
    const r = SKILLS.find(s => s.id === 'read-numbers')!
    expect(r.teacherCheckOnly).toBe(true)
    expect(r.formats).toEqual([])
  })
  test('mul-multidigit ladder runs 2x1 → 5x4 in order', () => {
    const s = SKILLS.find(s => s.id === 'mul-multidigit')!
    expect(s.ladder!.map(r => r.id)).toEqual(['2x1', '2x2', '3x2', '3x3', '4x3', '5x4'])
  })
  test('all ladders use AxB ids matching digit counts', () => {
    for (const s of SKILLS) for (const r of s.ladder ?? []) {
      expect(r.id).toBe(`${r.digitsA}x${r.digitsB}`)
    }
    const ids = (id: string) => SKILLS.find(s => s.id === id)!.ladder!.map(r => r.id)
    expect(ids('add-multidigit')).toEqual(['2x2', '3x3', '4x4', '5x5'])
    expect(ids('sub-multidigit')).toEqual(['2x2', '3x3', '4x4', '5x5'])
    expect(ids('div-long')).toEqual(['2x1', '3x1', '4x1', '3x2', '4x2'])
  })
  test('ancestors of div-long include mul-facts and place-value', () => {
    const a = buildGraph(SKILLS).ancestors('div-long')
    expect(a).toContain('mul-facts')
    expect(a).toContain('place-value')
  })
  test('every strand entry skill exists in its strand', () => {
    const g = buildGraph(SKILLS)
    expect(STRANDS.map(s => s.entrySkillIds)).toEqual([['place-value'], ['mul-facts'], ['frac-equivalent'], ['time-elapsed', 'money-change', 'units-customary', 'read-scale-gauge'], ['dec-add-sub'], ['proportion', 'pct-of-number'], ['neg-add'], ['exp-evaluate'], GEOMETRY_ENTRIES, DATA_ENTRIES])
    for (const st of STRANDS) for (const id of st.entrySkillIds) expect(g.get(id).strand).toBe(st.id)
  })
  test('fractions strand: order 3, colour #1D9E75', () => {
    const f = STRANDS.find(s => s.id === 'fractions')!
    expect(f).toMatchObject({ name: 'Fractions', color: '#1D9E75', order: 3 })
  })
  test('fraction skills match spec 7.1: ids, prereqs, formats', () => {
    const table: [string, string[], string[]][] = [
      ['frac-meaning', ['compare-order', 'div-facts'], ['visual', 'symbolic', 'word']],
      ['frac-of-amount', ['frac-meaning', 'div-facts', 'mul-facts'], ['visual', 'symbolic', 'word']],
      ['frac-equivalent', ['frac-meaning', 'mul-facts'], ['visual', 'symbolic', 'word']],
      ['frac-simplify', ['frac-equivalent', 'div-facts'], ['symbolic', 'word', 'spotMistake']],
      ['frac-compare', ['frac-equivalent'], ['visual', 'symbolic', 'word']],
      ['frac-add-sub-like', ['frac-meaning', 'add-facts', 'sub-facts'], ['visual', 'symbolic', 'word']],
      ['frac-mixed-improper', ['frac-meaning', 'mul-facts', 'div-facts'], ['visual', 'symbolic', 'word']],
      ['frac-add-sub-unlike', ['frac-add-sub-like', 'frac-equivalent'], ['symbolic', 'word', 'spotMistake']],
      ['frac-add-sub-mixed', ['frac-add-sub-unlike', 'frac-mixed-improper'], ['symbolic', 'word', 'spotMistake']],
      ['frac-multiply', ['frac-simplify', 'mul-facts'], ['visual', 'symbolic', 'word']],
      ['frac-divide', ['frac-multiply'], ['symbolic', 'word', 'spotMistake']],
    ]
    const fr = SKILLS.filter(s => s.strand === 'fractions')
    expect(fr.map(s => s.id)).toEqual(table.map(t => t[0]))
    for (const [id, prereqs, formats] of table) {
      const s = fr.find(x => x.id === id)!
      expect(s.prereqs, id).toEqual(prereqs)
      expect(s.formats, id).toEqual(formats)
      expect(s.calculator, id).toBe(false)
    }
  })
  test('measurement strand: order 4, colour #D85A30, one entry skill per cluster', () => {
    const m = STRANDS.find(s => s.id === 'measurement')!
    expect(m).toEqual({ id: 'measurement', name: 'Measurement', color: '#D85A30', order: 4, entrySkillIds: ['time-elapsed', 'money-change', 'units-customary', 'read-scale-gauge'] })
    for (const id of m.entrySkillIds) expect(SKILLS.find(s => s.id === id)?.strand, id).toBe('measurement')
  })
  test('measurement skills match spec 7.2: ids, prereqs, formats, no calculator', () => {
    const table: [string, string[], string[]][] = [
      ['time-read', ['number-line'], ['visual', 'symbolic', 'word']],
      ['time-elapsed', ['time-read', 'add-multidigit', 'sub-multidigit'], ['visual', 'symbolic', 'word']],
      ['money-count', ['add-multidigit', 'place-value'], ['visual', 'symbolic', 'word']],
      ['money-change', ['money-count', 'sub-across-zeros'], ['visual', 'word', 'spotMistake']],
      ['units-choose', ['compare-order'], ['visual', 'symbolic', 'word']],
      ['units-customary', ['units-choose', 'mul-facts', 'div-facts'], ['symbolic', 'word', 'spotMistake']],
      ['units-metric', ['units-choose', 'place-value'], ['symbolic', 'word', 'spotMistake']],
      ['read-ruler', ['frac-meaning', 'frac-simplify', 'number-line'], ['visual', 'word', 'spotMistake']],
      ['read-scale-gauge', ['frac-meaning', 'number-line'], ['visual', 'word', 'symbolic']],
    ]
    const ms = SKILLS.filter(s => s.strand === 'measurement')
    expect(ms.map(s => s.id)).toEqual(table.map(t => t[0]))
    for (const [id, prereqs, formats] of table) {
      const s = ms.find(x => x.id === id)!
      expect(s.prereqs, id).toEqual(prereqs)
      expect(s.formats, id).toEqual(formats)
      expect(s.calculator, id).toBe(false)
      expect(s.ladder, id).toBeUndefined()
    }
    // 20 Stage 2 skills in all (spec 7.2).
    expect(SKILLS.filter(s => s.strand === 'fractions' || s.strand === 'measurement')).toHaveLength(20)
  })
  test('decimals strand: order 5, colour #C9A227, entry dec-add-sub', () => {
    const d = STRANDS.find(s => s.id === 'decimals')!
    expect(d).toEqual({ id: 'decimals', name: 'Decimals', color: '#C9A227', order: 5, entrySkillIds: ['dec-add-sub'] })
  })
  test('decimal skills match spec 7.1: ids, prereqs, formats, no calculator', () => {
    const table: [string, string[], string[]][] = [
      ['dec-meaning', ['place-value', 'frac-meaning'], ['visual', 'symbolic', 'word']],
      ['dec-compare', ['dec-meaning', 'compare-order'], ['visual', 'symbolic', 'word']],
      ['dec-round', ['dec-meaning', 'rounding'], ['symbolic', 'word', 'spotMistake']],
      ['dec-add-sub', ['dec-meaning', 'add-multidigit', 'sub-multidigit', 'money-count'], ['symbolic', 'word', 'spotMistake']],
      ['dec-multiply', ['dec-meaning', 'mul-multidigit'], ['symbolic', 'word', 'spotMistake']],
      ['dec-divide', ['dec-multiply', 'div-long'], ['symbolic', 'word', 'spotMistake']],
      ['dec-frac-convert', ['dec-meaning', 'frac-simplify'], ['visual', 'symbolic', 'word']],
    ]
    const ds = SKILLS.filter(s => s.strand === 'decimals')
    expect(ds.map(s => s.id)).toEqual(table.map(t => t[0]))
    for (const [id, prereqs, formats] of table) {
      const s = ds.find(x => x.id === id)!
      expect(s.prereqs, id).toEqual(prereqs)
      expect(s.formats, id).toEqual(formats)
      expect(s.calculator, id).toBe(false)
      expect(s.ladder, id).toBeUndefined()
    }
  })
  test('ratios and percent strand: order 6, colour #D4537E, one entry skill per cluster', () => {
    const r = STRANDS.find(s => s.id === 'ratiosPercent')!
    expect(r).toEqual({ id: 'ratiosPercent', name: 'Ratios and percent', color: '#D4537E', order: 6, entrySkillIds: ['proportion', 'pct-of-number'] })
    for (const id of r.entrySkillIds) expect(SKILLS.find(s => s.id === id)?.strand, id).toBe('ratiosPercent')
    expect(STRANDS.map(s => s.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })
  test('ratio and percent skills match spec 7.2: ids, prereqs, formats; calculator only on pct-applications and pct-change', () => {
    const table: [string, string[], string[], boolean][] = [
      ['ratio-meaning', ['frac-equivalent'], ['visual', 'symbolic', 'word'], false],
      ['unit-rate', ['ratio-meaning', 'dec-divide'], ['symbolic', 'word', 'spotMistake'], false],
      ['proportion', ['ratio-meaning', 'mul-multidigit', 'div-facts'], ['symbolic', 'word', 'spotMistake'], false],
      ['pct-meaning', ['dec-meaning'], ['visual', 'symbolic', 'word'], false],
      ['pct-convert', ['pct-meaning', 'dec-frac-convert'], ['symbolic', 'word', 'spotMistake'], false],
      ['pct-of-number', ['pct-convert', 'dec-multiply'], ['visual', 'symbolic', 'word'], false],
      ['pct-find', ['pct-of-number', 'dec-divide'], ['symbolic', 'word', 'spotMistake'], false],
      ['pct-applications', ['pct-of-number', 'dec-add-sub'], ['word', 'symbolic', 'spotMistake'], true],
      ['pct-change', ['pct-find', 'dec-add-sub'], ['word', 'symbolic', 'spotMistake'], true],
    ]
    const rs = SKILLS.filter(s => s.strand === 'ratiosPercent')
    expect(rs.map(s => s.id)).toEqual(table.map(t => t[0]))
    for (const [id, prereqs, formats, calculator] of table) {
      const s = rs.find(x => x.id === id)!
      expect(s.prereqs, id).toEqual(prereqs)
      expect(s.formats, id).toEqual(formats)
      expect(s.calculator, id).toBe(calculator)
      expect(s.ladder, id).toBeUndefined()
      expect(s.teacherCheckOnly, id).toBeUndefined()
    }
    expect(SKILLS.filter(s => s.calculator && UP_TO_STAGE4.has(s.strand)).map(s => s.id)).toEqual(['pct-applications', 'pct-change'])
  })
  test('no Stage 1-2 skill has a Stage 3 prerequisite', () => {
    const stage3 = new Set(SKILLS.filter(s => s.strand === 'decimals' || s.strand === 'ratiosPercent').map(s => s.id))
    for (const s of SKILLS.filter(s => !stage3.has(s.id) && UP_TO_STAGE4.has(s.strand) && s.strand !== 'negatives' && s.strand !== 'exponents')) for (const p of s.prereqs) expect([s.id, p, stage3.has(p)]).toEqual([s.id, p, false])
  })
  test('negatives strand: order 7, colour distinct from the other strands, entry neg-add', () => {
    const n = STRANDS.find(s => s.id === 'negatives')!
    expect(n).toEqual({ id: 'negatives', name: 'Negative numbers', color: '#3CB4C8', order: 7, entrySkillIds: ['neg-add'] })
    expect(STRANDS.filter(s => s.color === n.color)).toHaveLength(1)
  })
  test('negative number skills match spec 7.1: ids, names, prereqs, formats, no calculator', () => {
    const table: [string, string, string[], string[]][] = [
      ['neg-meaning', 'What a negative number means', ['number-line'], ['visual', 'symbolic', 'word']],
      ['neg-compare', 'Compare and order negative numbers', ['neg-meaning', 'compare-order'], ['visual', 'symbolic', 'word']],
      ['abs-value', 'Absolute value and distance', ['neg-meaning'], ['visual', 'symbolic', 'word']],
      ['neg-add', 'Add with negative numbers', ['neg-meaning', 'add-multidigit', 'sub-multidigit'], ['symbolic', 'word', 'spotMistake']],
      ['neg-subtract', 'Subtract with negative numbers', ['neg-add'], ['symbolic', 'word', 'spotMistake']],
      ['neg-dec-add-sub', 'Add and subtract signed decimals and money', ['neg-subtract', 'dec-add-sub'], ['symbolic', 'word', 'spotMistake']],
      ['neg-mul-div', 'Multiply and divide with negative numbers', ['neg-meaning', 'mul-facts', 'div-facts'], ['symbolic', 'word', 'spotMistake']],
    ]
    const ns = SKILLS.filter(s => s.strand === 'negatives')
    expect(ns.map(s => s.id)).toEqual(table.map(t => t[0]))
    for (const [id, name, prereqs, formats] of table) {
      const s = ns.find(x => x.id === id)!
      expect(s.name, id).toBe(name)
      expect(s.prereqs, id).toEqual(prereqs)
      expect(s.formats, id).toEqual(formats)
      expect(s.calculator, id).toBe(false)
      expect(s.ladder, id).toBeUndefined()
      expect(s.teacherCheckOnly, id).toBeUndefined()
    }
  })
  test('exponents strand: order 8, colour distinct from the other strands, entry exp-evaluate', () => {
    const e = STRANDS.find(s => s.id === 'exponents')!
    expect(e).toEqual({ id: 'exponents', name: 'Exponents and roots', color: '#8FAA3C', order: 8, entrySkillIds: ['exp-evaluate'] })
    expect(STRANDS.filter(s => s.color === e.color)).toHaveLength(1)
  })
  test('geometry and data strands: order 9 and 10, entries from their strand files, new colours that pass contrast', () => {
    expect(STRANDS).toHaveLength(10)
    const g = STRANDS.find(s => s.id === 'geometry')!
    const d = STRANDS.find(s => s.id === 'data')!
    expect(g).toMatchObject({ name: 'Geometry', order: 9 })
    expect(d).toMatchObject({ name: 'Data and statistics', order: 10 })
    expect(g.entrySkillIds).toBe(GEOMETRY_ENTRIES)
    expect(d.entrySkillIds).toBe(DATA_ENTRIES)
    expect(STRANDS.filter(s => s.order <= 8).map(s => s.color)).toEqual(['#378ADD', '#7F77DD', '#1D9E75', '#D85A30', '#C9A227', '#D4537E', '#3CB4C8', '#8FAA3C'])
    expect(new Set(STRANDS.map(s => s.color.toUpperCase())).size).toBe(10)
    for (const s of [g, d]) {
      expect(s.color, s.id).toMatch(/^#[0-9A-F]{6}$/)
      expect(contrastRatio(BLOCK_TEXT, s.color), s.id).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(BLOCK_TEXT, fadedColor(s.color)), s.id).toBeGreaterThanOrEqual(4.5)
    }
  })
  test('exponent skills match spec 7.2: ids, names, prereqs, formats, no calculator', () => {
    const table: [string, string, string[], string[]][] = [
      ['exp-meaning', 'What a power means', ['mul-facts'], ['visual', 'symbolic', 'spotMistake']],
      ['exp-evaluate', 'Work out powers', ['exp-meaning', 'mul-multidigit'], ['symbolic', 'word', 'spotMistake']],
      ['sqrt', 'Square roots', ['exp-evaluate'], ['visual', 'symbolic', 'word']],
      ['exp-order-of-ops', 'Order of operations with powers', ['exp-evaluate', 'order-of-ops'], ['symbolic', 'word', 'spotMistake']],
      ['sci-notation', 'Scientific notation', ['exp-evaluate', 'dec-multiply', 'neg-meaning'], ['symbolic', 'word', 'spotMistake']],
    ]
    const es = SKILLS.filter(s => s.strand === 'exponents')
    expect(es.map(s => s.id)).toEqual(table.map(t => t[0]))
    for (const [id, name, prereqs, formats] of table) {
      const s = es.find(x => x.id === id)!
      expect(s.name, id).toBe(name)
      expect(s.prereqs, id).toEqual(prereqs)
      expect(s.formats, id).toEqual(formats)
      expect(s.calculator, id).toBe(false)
      expect(s.ladder, id).toBeUndefined()
      expect(s.teacherCheckOnly, id).toBeUndefined()
    }
  })
  test('no Stage 1-3 skill has a Stage 4 prerequisite', () => {
    const stage4 = new Set(SKILLS.filter(s => s.strand === 'negatives' || s.strand === 'exponents').map(s => s.id))
    for (const s of SKILLS.filter(s => !stage4.has(s.id) && UP_TO_STAGE4.has(s.strand))) for (const p of s.prereqs) expect([s.id, p, stage4.has(p)]).toEqual([s.id, p, false])
  })
  test('strand-level prerequisites stay acyclic (the cross-strand gating guard in navigate.ts would deadlock on a cycle)', () => {
    const strandOf = new Map(SKILLS.map(s => [s.id, s.strand]))
    const edges = new Map<string, Set<string>>(STRANDS.map(s => [s.id, new Set<string>()]))
    for (const s of SKILLS) for (const p of s.prereqs) if (strandOf.get(p) !== s.strand) edges.get(s.strand)!.add(strandOf.get(p)!)
    expect(edges.get('measurement')).toEqual(new Set(['numberSense', 'wholeOps', 'fractions']))
    expect(edges.get('decimals')).toEqual(new Set(['numberSense', 'wholeOps', 'fractions', 'measurement']))
    expect(edges.get('ratiosPercent')).toEqual(new Set(['decimals', 'fractions', 'wholeOps']))
    expect(edges.get('negatives')).toEqual(new Set(['numberSense', 'wholeOps', 'decimals']))
    expect(edges.get('exponents')).toEqual(new Set(['wholeOps', 'decimals', 'negatives']))
    // Spec §7: Geometry and Data have no prerequisites on each other.
    expect(edges.get('geometry')!.has('data')).toBe(false)
    expect(edges.get('data')!.has('geometry')).toBe(false)
    expect([...edges.keys()]).toEqual(['numberSense', 'wholeOps', 'fractions', 'measurement', 'decimals', 'ratiosPercent', 'negatives', 'exponents', 'geometry', 'data'])
    const state = new Map<string, 'visiting' | 'done'>()
    const visit = (st: string, path: string[]): void => {
      if (state.get(st) === 'done') return
      expect(state.get(st), `strand cycle: ${[...path, st].join(' -> ')}`).not.toBe('visiting')
      state.set(st, 'visiting')
      for (const next of edges.get(st)!) visit(next, [...path, st])
      state.set(st, 'done')
    }
    for (const st of edges.keys()) visit(st, [])
  })
  test('ancestors of frac-divide include mul-facts and div-facts', () => {
    const a = buildGraph(SKILLS).ancestors('frac-divide')
    expect(a).toContain('mul-facts')
    expect(a).toContain('div-facts')
  })
  test('topo puts prereqs first; dependents and byStrand work', () => {
    const g = buildGraph(SKILLS)
    const order = g.topo()
    expect(order).toHaveLength(SKILLS.length)
    for (const s of SKILLS) for (const p of s.prereqs) {
      expect(order.indexOf(p)).toBeLessThan(order.indexOf(s.id))
    }
    expect(g.dependents('place-value')).toContain('compare-order')
    expect(g.byStrand('wholeOps')).toContain('order-of-ops')
  })
  test('no skill lists a teacherCheckOnly skill as a prerequisite', () => {
    const teacher = new Set(SKILLS.filter(s => s.teacherCheckOnly).map(s => s.id))
    for (const s of SKILLS) for (const p of s.prereqs) expect(teacher.has(p), `${s.id} -> ${p}`).toBe(false)
  })
  test('measurable skills have enough formats that do not need speech', () => {
    const speech = ['spokenToTyped', 'writtenToSpoken']
    for (const s of SKILLS.filter(s => !s.teacherCheckOnly)) {
      const n = s.formats.filter(f => !speech.includes(f)).length
      expect(n, s.id).toBeGreaterThanOrEqual(s.id === 'type-spoken-numbers' ? 1 : 3)
    }
    expect(SKILLS.find(s => s.id === 'type-spoken-numbers')!.formats).toEqual(['spokenToTyped', 'writtenToSpoken', 'symbolic', 'word'])
  })
})
