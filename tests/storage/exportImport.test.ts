import 'fake-indexeddb/auto'
import { describe, expect, test } from 'vitest'
import { openDb } from '../../src/storage/db'
import { applyImport, exportData, MSG_NEWER, MSG_NOT_BACKUP, MSG_WRONG_PASSWORD, parseImport } from '../../src/storage/exportImport'
import { dbName, mkProfile, mkResp } from './helpers'
import type { ExportFile } from '../../src/storage/exportImport'
import fixture from '../fixtures/stage1-backup.json'
import fixture2 from '../fixtures/stage2-backup.json'
import fixture3 from '../fixtures/stage3-backup.json'
import fixture4 from '../fixtures/stage4-backup.json'
import { nextStep, recordResponse, skillUnit, statuses } from '../../src/domain/engine/engine'
import type { EngineState } from '../../src/domain/engine/engine'
import { registerAllTemplates } from '../../src/domain/items'
import { SKILLS, STRANDS } from '../../src/domain/skillmap'
import { engineState, seedFor } from '../../src/ui/student/session'
import { baselineEvidence, ERROR_LABEL, pctOf } from '../../src/ui/teacher/view'
import type { Response } from '../../src/domain/types'

async function seeded() {
  const repo = await openDb(dbName())
  await repo.saveProfile(mkProfile({ notes: [{ id: 'n', at: 1, text: 'hi', skillIds: ['a'] }] }))
  await repo.addResponse(mkResp('r1'))
  await repo.addResponse(mkResp('r2'))
  return repo
}
const blob = (s: string) => new Blob([s])

describe('export/import', () => {
  test('export then import round-trips everything', async () => {
    const src = await seeded()
    const parsed = await parseImport(await exportData(src))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    const dst = await openDb(dbName())
    await applyImport(dst, parsed.data, 'replace')
    expect(await dst.getProfile()).toEqual(await src.getProfile())
    expect((await dst.responses()).map((r) => r.id).sort()).toEqual(['r1', 'r2'])
  })

  test('replace removes responses not in the backup', async () => {
    const src = await seeded()
    const data = await parseImport(await exportData(src))
    if (!data.ok) throw new Error('x')
    const dst = await openDb(dbName())
    await dst.saveProfile(mkProfile({ studentId: 'other' }))
    await dst.addResponse(mkResp('old'))
    await applyImport(dst, data.data, 'replace')
    expect((await dst.responses()).map((r) => r.id).sort()).toEqual(['r1', 'r2'])
  })

  test('encrypted export needs the password; wrong password gives "That password doesn\'t match."', async () => {
    const src = await seeded()
    const file = await exportData(src, 'correct horse')
    const text = await file.text()
    expect(text).not.toContain('Sam')
    expect(await parseImport(file, 'wrong')).toEqual({ ok: false, reason: MSG_WRONG_PASSWORD })
    expect(MSG_WRONG_PASSWORD).toBe("That password doesn't match.")
    const nopw = await parseImport(file)
    expect(nopw.ok).toBe(false)
    const good = await parseImport(file, 'correct horse')
    expect(good.ok).toBe(true)
    if (good.ok) expect(good.data.profile.name).toBe('Sam')
  })

  const good = JSON.stringify({ app: 'ged-math-diagnostic', schema: 1, exportedAt: 1, studentId: 's', profile: mkProfile(), responses: [] })
  test.each([
    ['corrupted JSON', '{"app": "ged-math-diag', MSG_NOT_BACKUP],
    ['empty', '', MSG_NOT_BACKUP],
    ['missing schema', JSON.stringify({ app: 'ged-math-diagnostic', profile: {}, responses: [] }), MSG_NOT_BACKUP],
    ['schema 2', JSON.stringify({ app: 'ged-math-diagnostic', schema: 2 }), MSG_NEWER],
    ['non-app JSON', JSON.stringify({ hello: 'world', schema: 1 }), MSG_NOT_BACKUP],
    ['array JSON', '[1,2]', MSG_NOT_BACKUP],
    ['app but missing profile', JSON.stringify({ app: 'ged-math-diagnostic', schema: 1, exportedAt: 1, responses: [] }), MSG_NOT_BACKUP],
    ['bad responses', good.replace('"responses":[]', '"responses":[5]'), MSG_NOT_BACKUP],
  ])('bad file (%s) is refused and existing data is unchanged', async (_n, text, reason) => {
    const repo = await seeded()
    const before = await repo.getProfile()
    expect(await parseImport(blob(text))).toEqual({ ok: false, reason })
    expect(await repo.getProfile()).toEqual(before)
    expect(await repo.responses()).toHaveLength(2)
  })

  // A file that passes shallow checks but would crash the app after replacing good data (unknown skill in the queue, etc.).
  const withProfile = (over: Record<string, unknown>, responses: unknown[] = []) =>
    JSON.stringify({ app: 'ged-math-diagnostic', schema: 1, exportedAt: 1, studentId: 'stu1', profile: { ...mkProfile(), ...over }, responses })
  const goodItem = mkResp('x').item
  const note = { id: 'n', at: 1, text: 't', skillIds: ['rounding'] }
  const flag = { templateId: 'rounding.symbolic', note: 'odd', at: 1, sampleItem: goodItem }
  const check = { id: 'c', label: 'Reads numbers', checkedAt: null, custom: false }
  test.each([
    ['queue entry with unknown skill', withProfile({ queue: [{ kind: 'recheck', skillId: 'nope', remaining: 1 }] })],
    ['queue entry with unknown rung', withProfile({ queue: [{ kind: 'recheck', skillId: 'add-multidigit', rungId: '9x9', remaining: 1 }] })],
    ['queue entry with bad kind', withProfile({ queue: [{ kind: 'later', skillId: 'rounding', remaining: 1 }] })],
    ['queue entry without remaining', withProfile({ queue: [{ kind: 'recheck', skillId: 'rounding' }] })],
    ['queue entry not an object', withProfile({ queue: ['rounding'] })],
    ['note missing text', withProfile({ notes: [{ ...note, text: undefined }] })],
    ['note with non-string skill tag', withProfile({ notes: [{ ...note, skillIds: [5] }] })],
    ['flag without sample item', withProfile({ flags: [{ ...flag, sampleItem: null }] })],
    ['flag with non-string note', withProfile({ flags: [{ ...flag, note: 3 }] })],
    ['teacher check with bad checkedAt', withProfile({ teacherChecks: [{ ...check, checkedAt: 'yesterday' }] })],
    ['teacher check missing custom', withProfile({ teacherChecks: [{ ...check, custom: undefined }] })],
    ['learningNow with a number', withProfile({ learningNow: [7] })],
    ['learningNow with an unknown skill', withProfile({ learningNow: ['nope'] })],
    ['slipped with an unknown skill', withProfile({ slipped: ['nope'] })],
    ['manualZones with a bad zone', withProfile({ manualZones: { rounding: 'someday' } })],
    ['manualZones with an unknown skill', withProfile({ manualZones: { nope: 'canDo' } })],
    ['recheck history with an unknown skill', withProfile({ recheckHistory: [{ skillId: 'nope', at: 1, result: 'mastered' }] })],
    ['recheck history with an unknown rung', withProfile({ recheckHistory: [{ skillId: 'add-multidigit', rungId: '9x9', at: 1, result: 'mastered' }] })],
    ['pending item with unknown skill', withProfile({ pending: { item: { ...goodItem, skillId: 'nope' }, sessionId: 's' } })],
    ['pending item with bad format', withProfile({ pending: { item: { ...goodItem, format: 'typed' }, sessionId: 's' } })],
    ['pending with bad context', withProfile({ pending: { item: goodItem, sessionId: 's', context: 'quiz' } })],
    ['response item with unknown skill', withProfile({}, [{ ...mkResp('r'), item: { ...goodItem, skillId: 'nope' } }])],
    ['response item with unknown rung', withProfile({}, [{ ...mkResp('r'), item: { ...goodItem, skillId: 'add-multidigit', rungId: '9x9' } }])],
    ['response item with bad format', withProfile({}, [{ ...mkResp('r'), item: { ...goodItem, format: 'typed' } }])],
  ])('deep check: %s is refused and existing data is unchanged', async (_n, text) => {
    const repo = await seeded()
    const before = await repo.getProfile()
    const beforeRs = await repo.responses()
    expect(await parseImport(blob(text))).toEqual({ ok: false, reason: MSG_NOT_BACKUP })
    expect(await repo.getProfile()).toEqual(before)
    expect(await repo.responses()).toEqual(beforeRs)
  })

  test('a file using every optional field with known skills is accepted', async () => {
    const text = withProfile({
      queue: [{ kind: 'spotCheck', skillId: 'add-multidigit', rungId: '3x3', remaining: 2 }, { kind: 'recheck', skillId: 'rounding', remaining: 4 }],
      notes: [note], flags: [flag], teacherChecks: [check], learningNow: ['rounding'], slipped: ['place-value'],
      manualZones: { rounding: 'learningNow' }, recheckHistory: [{ skillId: 'add-multidigit', rungId: '3x3', at: 1, result: 'slipped' }],
      pending: { item: goodItem, sessionId: 's', context: 'spotCheck' },
    }, [mkResp('r1')])
    expect((await parseImport(blob(text))).ok).toBe(true)
  })

  test('different studentId import returns ok with data.studentId so UI can confirm replace', async () => {
    const src = await openDb(dbName())
    await src.saveProfile(mkProfile({ studentId: 'someone-else' }))
    const parsed = await parseImport(await exportData(src))
    expect(parsed.ok).toBe(true)
    if (parsed.ok) expect(parsed.data.studentId).toBe('someone-else')
    const cur = await seeded()
    expect((await cur.getProfile())!.studentId).toBe('stu1')
  })
})

describe('deep validation', () => {
  const base = () => JSON.parse(JSON.stringify({ app: 'ged-math-diagnostic', schema: 1, exportedAt: 1, studentId: 'stu1', profile: mkProfile(), responses: [mkResp('a')] }))
  const mut = (f: (o: any) => void) => { const o: any = base(); f(o); return JSON.stringify(o) }
  const cases: [string, string][] = [
    ['response with only id', mut((o) => { o.responses = [{ id: 'x' }] })],
    ['response missing correct', mut((o) => { delete o.responses[0].correct })],
    ['response bad context', mut((o) => { o.responses[0].context = 'nope' })],
    ['response item without templateId', mut((o) => { delete o.responses[0].item.templateId })],
    ['response at is string', mut((o) => { o.responses[0].at = 'now' })],
    ['profile createdAt missing', mut((o) => { delete o.profile.createdAt })],
    ['profile lastExportAt string', mut((o) => { o.profile.lastExportAt = 'x' })],
    ['profile pending malformed', mut((o) => { o.profile.pending = { item: 5 } })],
    ['settings empty object', mut((o) => { o.profile.settings = {} })],
    ['settings bad choices', mut((o) => { o.profile.settings.choices = 7 })],
    ['top-level studentId differs from profile', mut((o) => { o.studentId = 'other' })],
    ['top-level studentId missing', mut((o) => { delete o.studentId })],
    ['notices not an array', mut((o) => { o.profile.notices = { text: 'x' } })],
    ['notice missing text', mut((o) => { o.profile.notices = [{ id: 'n', at: 1 }] })],
    ['notice at is string', mut((o) => { o.profile.notices = [{ id: 'n', at: 'today', text: 'x' }] })],
    ['notice is null', mut((o) => { o.profile.notices = [null] })],
    ['recheckHistory not an array', mut((o) => { o.profile.recheckHistory = 'x' })],
    ['recheckHistory bad result', mut((o) => { o.profile.recheckHistory = [{ skillId: 's', at: 1, result: 'great' }] })],
    ['recheckHistory missing skillId', mut((o) => { o.profile.recheckHistory = [{ at: 1, result: 'mastered' }] })],
    ['recheckHistory rungId number', mut((o) => { o.profile.recheckHistory = [{ skillId: 's', rungId: 3, at: 1, result: 'notYet' }] })],
  ]
  test.each(cases)('%s is refused and data unchanged', async (_n, text) => {
    const repo = await seeded()
    const before = await repo.getProfile()
    expect(await parseImport(blob(text))).toEqual({ ok: false, reason: MSG_NOT_BACKUP })
    expect(await repo.getProfile()).toEqual(before)
    expect(await repo.responses()).toHaveLength(2)
  })

  test('a complete valid file still passes', async () => {
    expect((await parseImport(blob(JSON.stringify(base())))).ok).toBe(true)
    expect((await parseImport(blob(mut((o) => { o.profile.notices = [{ id: 'n', at: 1, text: 'x' }] })))).ok).toBe(true)
    expect((await parseImport(blob(mut((o) => { o.profile.recheckHistory = [{ skillId: 'mul-multidigit', rungId: '3x2', at: 1, result: 'slipped' }] })))).ok).toBe(true)
  })

  test('malformed salt in an encrypted envelope is not-a-backup, not wrong-password', async () => {
    const enc = JSON.parse(await (await exportData(await seeded(), 'pw')).text())
    enc.salt = '!!!not base64!!!'
    expect(await parseImport(blob(JSON.stringify(enc)), 'pw')).toEqual({ ok: false, reason: MSG_NOT_BACKUP })
  })

  test('encrypted file with invalid inner data is refused like the plain file', async () => {
    const bad = JSON.parse(mut((o) => { o.responses = [{ id: 'x' }] }))
    const salt = crypto.getRandomValues(new Uint8Array(16))
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode('pw'), 'PBKDF2', false, ['deriveKey'])
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250_000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(bad))))
    const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u))
    const file = JSON.stringify({ app: 'ged-math-diagnostic', schema: 1, encrypted: true, salt: b64(salt), iv: b64(iv), data: b64(data) })
    expect(await parseImport(blob(file), 'pw')).toEqual({ ok: false, reason: MSG_NOT_BACKUP })
  })
})

describe('Stage 1 backup compatibility (spec §10)', () => {
  const { backup } = fixture as unknown as { backup: ExportFile }

  test('Stage 1 fixture parses, imports and round-trips unchanged', async () => {
    const parsed = await parseImport(blob(JSON.stringify(backup)))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.data).toEqual(backup)
    const repo = await openDb(dbName())
    await applyImport(repo, parsed.data, 'replace')
    expect(await repo.getProfile()).toEqual(backup.profile)
    expect(await repo.responses()).toEqual(backup.responses)
    const again = await parseImport(await exportData(repo))
    expect(again.ok).toBe(true)
    if (!again.ok) return
    expect({ ...again.data, exportedAt: backup.exportedAt }).toEqual(backup)
  })

  test('import rejects skillBaselineAt with an unknown skill id and leaves data untouched', async () => {
    const repo = await seeded()
    const before = await repo.getProfile()
    const beforeRs = await repo.responses()
    const file = (skillBaselineAt: unknown) =>
      blob(JSON.stringify({ ...backup, profile: { ...backup.profile, skillBaselineAt } }))
    for (const bad of [{ nope: 5 }, { 'frac-equivalent': 'today' }, { 'frac-equivalent': null }, [5], 'x', null]) {
      expect(await parseImport(file(bad))).toEqual({ ok: false, reason: MSG_NOT_BACKUP })
    }
    expect(await repo.getProfile()).toEqual(before)
    expect(await repo.responses()).toEqual(beforeRs)
    expect((await parseImport(file({ 'frac-equivalent': 5, 'add-multidigit': 6 }))).ok).toBe(true)
  })

  test('import accepts Stage 2 response notes and error types, and refuses unknown ones', async () => {
    const withResp = (over: Record<string, unknown>) =>
      blob(JSON.stringify({ ...backup, responses: [{ ...backup.responses[0], ...over }] }))
    expect((await parseImport(withResp({ note: 'unsimplified' }))).ok).toBe(true)
    expect((await parseImport(withResp({ correct: false, error: 'wholeNumberThinking' }))).ok).toBe(true)
    expect((await parseImport(withResp({ correct: false, error: 'unitConversion' }))).ok).toBe(true)
    expect(await parseImport(withResp({ note: 'messy' }))).toEqual({ ok: false, reason: MSG_NOT_BACKUP })
    expect(await parseImport(withResp({ correct: false, error: 'typo' }))).toEqual({ ok: false, reason: MSG_NOT_BACKUP })
  })
})

describe('Stage 2 backup compatibility (Stage 3 §11)', () => {
  registerAllTemplates()
  const { backup, expectedStatuses, expectedBaselinePct, oneMissNotYet, now } = fixture2 as unknown as {
    backup: ExportFile; expectedStatuses: Record<string, string>; expectedBaselinePct: Record<string, number | undefined>
    oneMissNotYet: string[]; now: number
  }
  const imported = async () => {
    const parsed = await parseImport(blob(JSON.stringify(backup)))
    if (!parsed.ok) throw new Error(parsed.reason)
    const repo = await openDb(dbName())
    await applyImport(repo, parsed.data, 'replace')
    return { profile: (await repo.getProfile())!, responses: await repo.responses() }
  }
  const missesOf = (rs: Response[], unit: string): number =>
    rs.filter(r => skillUnit(r.item.skillId, r.item.rungId) === unit && (r.idk || !r.correct)).length

  test('Stage 2 fixture: every unit keeps its status except oneMissNotYet units, which become unsure', async () => {
    const { profile, responses } = await imported()
    const all = [...statuses(engineState(profile, responses, now))].map(([k, v]) => [k, v.status] as const)
    // Units the Stage 2 fixture lists are compared in full; every other unit is from a later stage (strand order 5 and up) and is untested.
    const got = Object.fromEntries(all.filter(([k]) => k in expectedStatuses))
    const extra = all.filter(([k]) => !(k in expectedStatuses))
    const later = new Set(STRANDS.filter(st => st.order >= 5).map(st => st.id))
    const laterStrands = new Set(SKILLS.filter(s => later.has(s.strand)).map(s => s.id))
    for (const [k, status] of extra) expect([k, laterStrands.has(k.split('#')[0]), status]).toEqual([k, true, 'untested'])
    const want = { ...expectedStatuses }
    for (const u of oneMissNotYet) {
      expect([u, expectedStatuses[u], missesOf(responses, u)]).toEqual([u, 'notYet', 1])
      want[u] = 'unsure'
    }
    expect(got).toEqual(want)
  })

  test('Stage 2 fixture: baseline figures unchanged', async () => {
    const { profile, responses } = await imported()
    const got = Object.fromEntries(Object.keys(expectedBaselinePct).map(k => [k, pctOf(baselineEvidence(profile, responses, k))]))
    expect(got).toEqual(expectedBaselinePct)
  })

  test.skipIf(oneMissNotYet.length === 0)('Stage 2 fixture: a one-miss unit is offered again by the walk', async () => {
    // (Skipped only if the fixture had no one-miss "not yet"; it has ["frac-compare"].)
    const { profile, responses } = await imported()
    const seed = seedFor(profile.studentId)
    let state: EngineState = engineState(profile, responses, now)
    const offered = new Set<string>()
    for (let i = 0; i < 200 && !oneMissNotYet.every(u => offered.has(u)); i++) {
      const step = nextStep(state, seed)
      if (!step) break
      const unit = skillUnit(step.item.skillId, step.item.rungId)
      if (step.context === 'diagnostic') offered.add(unit)
      const at = state.now + 20_000
      const r: Response = { id: `walk${i}`, itemId: step.item.id, item: step.item, given: 'right', idk: false, correct: true, ms: 4000, at, sessionId: 's2', context: step.context }
      state = recordResponse({ ...state, now: at }, r)
    }
    for (const u of oneMissNotYet) expect([u, offered.has(u)]).toEqual([u, true])
  })

  test('Stage 2 fixture: pending item shown unchanged after import', async () => {
    const { profile } = await imported()
    expect(backup.profile.pending).not.toBeNull()
    expect(profile.pending).toEqual(backup.profile.pending)
    expect(profile.queue).toEqual(backup.profile.queue)
  })
})

describe('Stage 3 backup compatibility (Stage 4 §11)', () => {
  registerAllTemplates()
  const { backup, expectedStatuses, expectedBaselinePct, now } = fixture3 as unknown as {
    backup: ExportFile; expectedStatuses: Record<string, string>; expectedBaselinePct: Record<string, number | undefined>; now: number
  }
  const imported = async () => {
    const parsed = await parseImport(blob(JSON.stringify(backup)))
    if (!parsed.ok) throw new Error(parsed.reason)
    expect(parsed.data).toEqual(backup)
    const repo = await openDb(dbName())
    await applyImport(repo, parsed.data, 'replace')
    return { profile: (await repo.getProfile())!, responses: await repo.responses() }
  }

  test('Stage 3 fixture: every unit keeps its status; any other unit is from a later stage, untested', async () => {
    const { profile, responses } = await imported()
    const all = [...statuses(engineState(profile, responses, now))].map(([k, v]) => [k, v.status] as const)
    const later = new Set(STRANDS.filter(st => st.order >= 7).map(st => st.id))
    const laterSkills = new Set(SKILLS.filter(s => later.has(s.strand)).map(s => s.id))
    for (const [k, status] of all.filter(([k]) => !(k in expectedStatuses))) expect([k, laterSkills.has(k.split('#')[0]), status]).toEqual([k, true, 'untested'])
    expect(Object.fromEntries(all.filter(([k]) => k in expectedStatuses))).toEqual(expectedStatuses)
  })

  test('Stage 3 fixture: baseline figures unchanged', async () => {
    const { profile, responses } = await imported()
    const got = Object.fromEntries(Object.keys(expectedBaselinePct).map(k => [k, pctOf(baselineEvidence(profile, responses, k))]))
    expect(got).toEqual(expectedBaselinePct)
  })

  test('Stage 3 fixture: pending item shown unchanged after import', async () => {
    const { profile } = await imported()
    expect(profile.pending).toEqual(backup.profile.pending)
  })

  test('import accepts the sign error type and negative signed answers', async () => {
    const r0 = backup.responses[0]
    const signedItem = (answer: Record<string, unknown>) => ({ ...r0.item, signed: true, answer })
    const withResp = (over: Record<string, unknown>) => blob(JSON.stringify({ ...backup, responses: [{ ...r0, ...over }] }))
    const ok = async (over: Record<string, unknown>) => {
      const parsed = await parseImport(withResp(over))
      expect(parsed.ok).toBe(true)
      if (parsed.ok) expect(parsed.data.responses[0]).toEqual({ ...r0, ...over })
    }
    await ok({ correct: false, error: 'sign', given: '17.50', item: signedItem({ kind: 'money', cents: 1750, negative: true }) })
    await ok({ correct: true, given: '-5', item: signedItem({ kind: 'number', value: -5 }) })
    await ok({ correct: true, given: '-1.25', item: signedItem({ kind: 'decimal', units: 125, places: 2, negative: true }) })
    expect(ERROR_LABEL.sign).toBe('Sign error')
  })
})

describe('Stage 4 backup compatibility (Stage 5 §11)', () => {
  registerAllTemplates()
  const { backup, expectedStatuses, expectedBaselinePct, now } = fixture4 as unknown as {
    backup: ExportFile; expectedStatuses: Record<string, string>; expectedBaselinePct: Record<string, number | undefined>; now: number
  }
  const imported = async () => {
    const parsed = await parseImport(blob(JSON.stringify(backup)))
    if (!parsed.ok) throw new Error(parsed.reason)
    expect(parsed.data).toEqual(backup)
    const repo = await openDb(dbName())
    await applyImport(repo, parsed.data, 'replace')
    return { profile: (await repo.getProfile())!, responses: await repo.responses() }
  }

  test('Stage 4 fixture: every unit keeps its status; any other unit is a Stage 5 one, untested', async () => {
    const { profile, responses } = await imported()
    const all = [...statuses(engineState(profile, responses, now))].map(([k, v]) => [k, v.status] as const)
    const upToStage4 = new Set(STRANDS.filter(st => st.order <= 8).map(st => st.id))
    const stage5 = new Set(SKILLS.filter(s => !upToStage4.has(s.strand)).map(s => s.id))
    for (const [k, status] of all.filter(([k]) => !(k in expectedStatuses))) expect([k, stage5.has(k.split('#')[0]), status]).toEqual([k, true, 'untested'])
    expect(Object.fromEntries(all.filter(([k]) => k in expectedStatuses))).toEqual(expectedStatuses)
  })

  test('Stage 4 fixture: baseline figures unchanged', async () => {
    const { profile, responses } = await imported()
    const got = Object.fromEntries(Object.keys(expectedBaselinePct).map(k => [k, pctOf(baselineEvidence(profile, responses, k))]))
    expect(got).toEqual(expectedBaselinePct)
  })

  test('Stage 4 fixture: pending item shown unchanged after import', async () => {
    const { profile } = await imported()
    expect(profile.pending).toEqual(backup.profile.pending)
  })

  test('import accepts the formula and misread error types and a decimal answer with alsoAccept', async () => {
    const r0 = backup.responses[0]
    const withResp = (over: Record<string, unknown>) => blob(JSON.stringify({ ...backup, responses: [{ ...r0, ...over }] }))
    const ok = async (over: Record<string, unknown>) => {
      const parsed = await parseImport(withResp(over))
      expect(parsed.ok).toBe(true)
      if (parsed.ok) expect(parsed.data.responses[0]).toEqual({ ...r0, ...over })
    }
    const decItem = { ...r0.item, answer: { kind: 'decimal', units: 314, places: 2, alsoAccept: [{ units: 3142, places: 3 }] } }
    await ok({ correct: false, error: 'formula', given: '6.28', item: decItem })
    await ok({ correct: false, error: 'misread', given: '40' })
    await ok({ correct: true, given: '3.142', item: decItem })
  })
})
