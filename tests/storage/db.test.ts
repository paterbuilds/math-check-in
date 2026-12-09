import 'fake-indexeddb/auto'
import { describe, expect, test } from 'vitest'
import { checkPin, hashPin, needsBackupReminder, openDb } from '../../src/storage/db'
import { dbName, item, mkProfile, mkResp } from './helpers'

describe('storage', () => {
  test('response and pending-clear are atomic', async () => {
    const repo = await openDb(dbName())
    await repo.saveProfile(mkProfile({ pending: { item, sessionId: 'sess' } }))
    await repo.addResponse(mkResp('r1'))
    expect((await repo.getProfile())!.pending).toBeNull()
    expect(await repo.responses()).toHaveLength(1)

    // Second write (duplicate response id) fails after the pending-clear: neither may persist.
    await repo.saveProfile(mkProfile({ pending: { item, sessionId: 'sess' } }))
    await expect(repo.addResponse(mkResp('r1'))).rejects.toBeTruthy()
    expect((await repo.getProfile())!.pending).not.toBeNull()
    expect(await repo.responses()).toHaveLength(1)
  })

  test('pending item survives reopen', async () => {
    const name = dbName()
    const a = await openDb(name)
    await a.saveProfile(mkProfile({ pending: { item, sessionId: 'sess' } }))
    const b = await openDb(name)
    expect((await b.getProfile())!.pending).toEqual({ item, sessionId: 'sess' })
  })

  test('answers persist across reopen', async () => {
    const name = dbName()
    await (await openDb(name)).addResponse(mkResp('r9'))
    expect((await (await openDb(name)).responses()).map((r) => r.id)).toEqual(['r9'])
  })

  test('PIN hash is salted and checkable', async () => {
    const h1 = await hashPin('1234')
    const h2 = await hashPin('1234')
    expect(h1).not.toBe(h2)
    expect(await checkPin('1234', h1)).toBe(true)
    expect(await checkPin('1235', h1)).toBe(false)
  })

  test('needsBackupReminder at 13 vs 15 days', () => {
    const day = 86_400_000
    const p = mkProfile({ lastExportAt: 0 })
    expect(needsBackupReminder(p, 13 * day)).toBe(false)
    expect(needsBackupReminder(p, 15 * day)).toBe(true)
    expect(needsBackupReminder(mkProfile({ createdAt: 0, lastExportAt: null }), 15 * day)).toBe(true)
  })
})

describe('commitAnswer (R24)', () => {
  test('saves the response and the profile together', async () => {
    const repo = await openDb(dbName())
    await repo.saveProfile(mkProfile({ pending: { item, sessionId: 'sess' } }))
    const next = mkProfile({ queue: [{ kind: 'recheck', skillId: 'rounding', remaining: 1 }], pending: { item: { ...item, id: 'i2' }, sessionId: 'sess' } })
    await repo.commitAnswer(mkResp('r1'), next)
    expect((await repo.responses()).map(r => r.id)).toEqual(['r1'])
    expect(await repo.getProfile()).toEqual(next)
  })

  test('is atomic: a failure changes neither the responses nor the profile', async () => {
    const repo = await openDb(dbName())
    const before = mkProfile({ pending: { item, sessionId: 'sess' } })
    await repo.saveProfile(before)
    await repo.addResponse(mkResp('r1'))
    await repo.saveProfile(before)
    // Same id again: the response add fails, so the profile write in the same transaction must roll back.
    await expect(repo.commitAnswer(mkResp('r1'), mkProfile({ name: 'Changed', pending: null }))).rejects.toBeTruthy()
    expect(await repo.getProfile()).toEqual(before)
    expect(await repo.responses()).toHaveLength(1)
  })
})

describe('responses() order (R25)', () => {
  const at = (id: string, t: number) => ({ ...mkResp(id), at: t })
  test('sequence-prefixed ids keep answer order even when the clock moved backwards', async () => {
    const repo = await openDb(dbName())
    await repo.replaceAll(mkProfile(), [at('r0000002-b', 500), at('r0000000-z', 900), at('r0000001-a', 100)])
    expect((await repo.responses()).map(r => r.id)).toEqual(['r0000000-z', 'r0000001-a', 'r0000002-b'])
  })
  test('ids without a sequence prefix fall back to time order', async () => {
    const repo = await openDb(dbName())
    await repo.replaceAll(mkProfile(), [at('b', 300), at('a', 200), at('c', 100)])
    expect((await repo.responses()).map(r => r.id)).toEqual(['c', 'a', 'b'])
  })
})
