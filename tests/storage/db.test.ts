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
