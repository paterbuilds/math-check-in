import { describe, expect, test } from 'vitest'
import { buildGraph } from '../../src/domain/skillmap/graph'
import { SKILLS, STRANDS } from '../../src/domain/skillmap'
import type { Skill } from '../../src/domain/types'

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
  test('entry skill of each strand exists in that strand', () => {
    const g = buildGraph(SKILLS)
    expect(STRANDS.map(s => s.entrySkillId)).toEqual(['place-value', 'mul-facts'])
    for (const st of STRANDS) expect(g.get(st.entrySkillId).strand).toBe(st.id)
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
