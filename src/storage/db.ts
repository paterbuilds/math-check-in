import { openDB } from 'idb'
import type { QueueEntry } from '../domain/engine/engine'
import type { Zone } from '../domain/profile/derive'
import { CONFIG } from '../domain/model/config'
import type { Item, Response, StudentSettings } from '../domain/types'

export interface Note { id: string; at: number; text: string; skillIds: string[] }
export interface TeacherCheck { id: string; label: string; checkedAt: number | null; custom: boolean }
/** A message for the teacher (e.g. a recheck result), shown on the profile until dismissed. */
export interface TeacherNotice { id: string; at: number; text: string }
/** One finished recheck (Ruling R30), stored when its last answer is committed. */
export interface RecheckRecord { skillId: string; rungId?: string; at: number; result: 'mastered' | 'slipped' | 'notYet' }
export interface Flag { templateId: string; note: string; at: number; sampleItem: Item }

export interface Profile {
  schema: 1
  studentId: string
  name: string
  createdAt: number
  pinHash: string
  settings: StudentSettings
  learningNow: string[]
  manualZones: Record<string, Zone>
  slipped: string[]
  notes: Note[]
  teacherChecks: TeacherCheck[]
  queue: QueueEntry[]
  flags: Flag[]
  baselineAt: number | null
  lastExportAt: number | null
  /** Recheck results waiting for the teacher (absent in older data = none). */
  notices?: TeacherNotice[]
  /** Finished rechecks, oldest first (absent in older data = none). */
  recheckHistory?: RecheckRecord[]
  /** The next question, saved before it is shown. context is the engine's step context (absent = 'diagnostic'). */
  pending: { item: Item; sessionId: string; context?: Response['context'] } | null
}

export interface Repo {
  getProfile(): Promise<Profile | null>
  saveProfile(p: Profile): Promise<void>
  /** Saves the response and clears profile.pending in one transaction (both or neither). */
  addResponse(r: Response): Promise<void>
  /** Ruling R24: saves the response and the whole updated profile (queue, next pending) in one transaction (both or neither). */
  commitAnswer(r: Response, p: Profile): Promise<void>
  /** In answer order (see answerOrder). */
  responses(): Promise<Response[]>
  /** Replaces the profile and all responses in one transaction. */
  replaceAll(p: Profile, rs: Response[]): Promise<void>
}

const DB_NAME = 'ged-math-diagnostic'
const PROFILE_KEY = 'profile'
const DAY_MS = 86_400_000

export async function openDb(name: string = DB_NAME): Promise<Repo> {
  const db = await openDB(name, 1, {
    upgrade(d) {
      d.createObjectStore('profile')
      d.createObjectStore('responses', { keyPath: 'id' })
    },
  })
  try { void Promise.resolve(navigator?.storage?.persist?.()).catch(() => {}) } catch { /* ignore */ }

  return {
    async getProfile() {
      return ((await db.get('profile', PROFILE_KEY)) as Profile | undefined) ?? null
    },
    async saveProfile(p) {
      await db.put('profile', p, PROFILE_KEY)
    },
    async addResponse(r) {
      const tx = db.transaction(['profile', 'responses'], 'readwrite')
      try {
        const profiles = tx.objectStore('profile')
        const p = (await profiles.get(PROFILE_KEY)) as Profile | undefined
        if (p && p.pending) await profiles.put({ ...p, pending: null }, PROFILE_KEY)
        await tx.objectStore('responses').add(r)
        await tx.done
      } catch (e) {
        try { tx.abort() } catch { /* already finished */ }
        await tx.done.catch(() => {})
        throw e
      }
    },
    async commitAnswer(r, p) {
      const tx = db.transaction(['profile', 'responses'], 'readwrite')
      try {
        await tx.objectStore('responses').add(r)
        await tx.objectStore('profile').put(p, PROFILE_KEY)
        await tx.done
      } catch (e) {
        try { tx.abort() } catch { /* already finished */ }
        await tx.done.catch(() => {})
        throw e
      }
    },
    async responses() {
      return ((await db.getAll('responses')) as Response[]).sort(answerOrder)
    },
    async replaceAll(p, rs) {
      const tx = db.transaction(['profile', 'responses'], 'readwrite')
      try {
        await tx.objectStore('responses').clear()
        for (const r of rs) await tx.objectStore('responses').put(r)
        await tx.objectStore('profile').put(p, PROFILE_KEY)
        await tx.done
      } catch (e) {
        try { tx.abort() } catch { /* already finished */ }
        await tx.done.catch(() => {})
        throw e
      }
    },
  }
}

const SEQ = /^r(\d{7})-/

/**
 * Ruling R25: answer order. Ids made by the student screens start with a sequence number (r0000012-…), which wins
 * when both ids have one, so a clock that moved backwards can't reorder answers. Otherwise by time, then id.
 */
export function answerOrder(a: Response, b: Response): number {
  const sa = SEQ.exec(a.id), sb = SEQ.exec(b.id)
  if (sa && sb && sa[1] !== sb[1]) return Number(sa[1]) - Number(sb[1])
  return a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

export function needsBackupReminder(p: Profile, now: number): boolean {
  // Never exported: count from when the profile was created.
  const since = p.lastExportAt ?? p.createdAt
  return now - since >= CONFIG.exportReminderDays * DAY_MS
}

const hex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const sha = async (s: string): Promise<string> =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))

/** Salted SHA-256, stored as `salt:hex`. Casual protection only. */
export async function hashPin(pin: string): Promise<string> {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)))
  return `${salt}:${await sha(salt + pin)}`
}

export async function checkPin(pin: string, hash: string): Promise<boolean> {
  const i = hash.indexOf(':')
  if (i < 0) return false
  return (await sha(hash.slice(0, i) + pin)) === hash.slice(i + 1)
}
