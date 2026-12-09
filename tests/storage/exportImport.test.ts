import 'fake-indexeddb/auto'
import { describe, expect, test } from 'vitest'
import { openDb } from '../../src/storage/db'
import { applyImport, exportData, MSG_NEWER, MSG_NOT_BACKUP, MSG_WRONG_PASSWORD, parseImport } from '../../src/storage/exportImport'
import { dbName, mkProfile, mkResp } from './helpers'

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
