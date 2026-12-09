import { SKILLS } from '../domain/skillmap'
import type { Zone } from '../domain/profile/derive'
import type { ErrorType, Format, Response } from '../domain/types'
import type { Profile, Repo } from './db'

export const APP_ID = 'ged-math-diagnostic'
export const MSG_NOT_BACKUP = "This file isn't a backup from this app."
export const MSG_NEWER = 'This backup is from a newer version. Update the app first.'
export const MSG_WRONG_PASSWORD = "That password doesn't match."
export const MSG_NEEDS_PASSWORD = 'This backup is locked. Enter its password.'

export interface ExportFile {
  app: typeof APP_ID
  schema: 1
  exportedAt: number
  studentId: string
  profile: Profile
  responses: Response[]
}

interface EncryptedFile { app: typeof APP_ID; schema: 1; encrypted: true; salt: string; iv: string; data: string }

const PBKDF2_ITERATIONS = 250_000

const b64 = (b: Uint8Array): string => {
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return btoa(s)
}
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function exportData(repo: Repo, password?: string): Promise<Blob> {
  const profile = await repo.getProfile()
  if (!profile) throw new Error('No profile to export')
  const file: ExportFile = {
    app: APP_ID, schema: 1, exportedAt: Date.now(), studentId: profile.studentId,
    profile, responses: await repo.responses(),
  }
  const json = JSON.stringify(file)
  if (!password) return new Blob([json], { type: 'application/json' })
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(password, salt)
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json)))
  const enc: EncryptedFile = { app: APP_ID, schema: 1, encrypted: true, salt: b64(salt), iv: b64(iv), data: b64(data) }
  return new Blob([JSON.stringify(enc)], { type: 'application/json' })
}

type Parsed = { ok: true; data: ExportFile } | { ok: false; reason: string }
const fail = (reason: string): Parsed => ({ ok: false, reason })
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

type Env = { err: Parsed } | { body: Record<string, unknown> }
function checkEnvelope(x: unknown): Env {
  if (!isObj(x) || x.app !== APP_ID || !('schema' in x)) return { err: fail(MSG_NOT_BACKUP) }
  if (typeof x.schema !== 'number') return { err: fail(MSG_NOT_BACKUP) }
  if (x.schema > 1) return { err: fail(MSG_NEWER) }
  if (x.schema !== 1) return { err: fail(MSG_NOT_BACKUP) }
  return { body: x }
}

const str = (v: unknown): boolean => typeof v === 'string'
const num = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v)
const bool = (v: unknown): boolean => typeof v === 'boolean'
const numOrNull = (v: unknown): boolean => v === null || num(v)

const every = (v: unknown, ok: (x: unknown) => boolean): boolean => Array.isArray(v) && v.every(ok)

/** Every Format value; the check below fails to compile if the Format union gains a member missing here. */
const FORMATS = ['visual', 'symbolic', 'word', 'spotMistake', 'spokenToTyped', 'writtenToSpoken'] as const satisfies readonly Format[]
const allFormatsListed: [Exclude<Format, (typeof FORMATS)[number]>] extends [never] ? true : false = true
void allFormatsListed
/** Every ErrorType value (checked like FORMATS): teacher screens label each one, so an unknown tag is refused. */
const ERROR_TYPES = ['fact', 'regrouping', 'placeValue', 'lostTrack', 'concept', 'wholeNumberThinking', 'unitConversion', 'unknown'] as const satisfies readonly ErrorType[]
const allErrorTypesListed: [Exclude<ErrorType, (typeof ERROR_TYPES)[number]>] extends [never] ? true : false = true
void allErrorTypesListed
const CONTEXTS: readonly string[] = ['diagnostic', 'recheck', 'spotCheck']
const ZONES: readonly Zone[] = ['canDo', 'learningNow', 'readyNext', 'notYet']
const SKILL_BY_ID = new Map(SKILLS.map(s => [s.id, s]))

/** A skill this app knows (and, when given, one of its ladder rungs). Unknown ids would crash the engine and teacher views. */
const knownSkill = (skillId: unknown, rungId?: unknown): boolean => {
  if (!str(skillId)) return false
  const s = SKILL_BY_ID.get(skillId as string)
  if (!s) return false
  return rungId === undefined || (str(rungId) && !!s.ladder?.some(r => r.id === rungId))
}
const knownSkillId = (v: unknown): boolean => knownSkill(v)

function validItem(i: unknown): boolean {
  return isObj(i) && str(i.id) && knownSkill(i.skillId, i.rungId) && str(i.templateId) && (FORMATS as readonly string[]).includes(i.format as string) && isObj(i.answer)
}

function validResponse(r: unknown): boolean {
  return (
    isObj(r) && str(r.id) && str(r.itemId) && validItem(r.item) && (r.given === null || str(r.given)) &&
    bool(r.idk) && bool(r.correct) && num(r.ms) && num(r.at) && str(r.sessionId) && CONTEXTS.includes(r.context as string) &&
    (r.error === undefined || (ERROR_TYPES as readonly string[]).includes(r.error as string)) &&
    (r.note === undefined || r.note === 'unsimplified')
  )
}

const validQueueEntry = (e: unknown): boolean =>
  isObj(e) && (e.kind === 'recheck' || e.kind === 'spotCheck') && knownSkill(e.skillId, e.rungId) && num(e.remaining)
const validNote = (n: unknown): boolean => isObj(n) && str(n.id) && num(n.at) && str(n.text) && every(n.skillIds, str)
const validFlag = (f: unknown): boolean => isObj(f) && str(f.templateId) && str(f.note) && num(f.at) && validItem(f.sampleItem)
const validTeacherCheck = (c: unknown): boolean => isObj(c) && str(c.id) && str(c.label) && numOrNull(c.checkedAt) && bool(c.custom)
const validManualZones = (z: unknown): boolean =>
  isObj(z) && Object.entries(z).every(([k, v]) => knownSkillId(k) && ZONES.includes(v as Zone))
/** Spec §9a: skill id → the time it first became resolved. Absent in Stage 1 backups. */
const validSkillBaselines = (b: unknown): boolean =>
  b === undefined || (isObj(b) && Object.entries(b).every(([k, v]) => knownSkillId(k) && num(v)))
const validPending = (p: unknown): boolean =>
  p === null || (isObj(p) && validItem(p.item) && str(p.sessionId) && (p.context === undefined || CONTEXTS.includes(p.context as string)))

function validSettings(s: unknown): boolean {
  return (
    isObj(s) && ['off', 'button', 'auto'].includes(s.readAloud as string) &&
    ['normal', 'large', 'xl'].includes(s.textSize as string) && ['default', 'dyslexia'].includes(s.font as string) &&
    ['normal', 'high'].includes(s.contrast as string) && [2, 3, 4].includes(s.choices as number) &&
    num(s.sessionMinutes) && numOrNull(s.breakEveryMinutes) && num(s.fluencyMultiplier) &&
    bool(s.reducedMotion) && bool(s.speechAvailable)
  )
}

/** Ruling R28: corrupt notices would break the teacher profile tab (and with it the way back to Import). */
const validNotice = (n: unknown): boolean => isObj(n) && str(n.id) && num(n.at) && str(n.text)

const validRecheck = (h: unknown): boolean =>
  isObj(h) && knownSkill(h.skillId, h.rungId) && num(h.at) &&
  ['mastered', 'slipped', 'notYet'].includes(h.result as string)

function validProfile(p: unknown): boolean {
  if (!isObj(p)) return false
  return (
    p.schema === 1 && str(p.studentId) && str(p.name) && str(p.pinHash) && num(p.createdAt) &&
    numOrNull(p.lastExportAt) && numOrNull(p.baselineAt) && validSettings(p.settings) &&
    validPending(p.pending) &&
    every(p.learningNow, knownSkillId) && every(p.slipped, knownSkillId) && every(p.notes, validNote) &&
    every(p.teacherChecks, validTeacherCheck) && every(p.queue, validQueueEntry) && every(p.flags, validFlag) &&
    validManualZones(p.manualZones) && (p.notices === undefined || every(p.notices, validNotice)) &&
    (p.recheckHistory === undefined || every(p.recheckHistory, validRecheck)) && validSkillBaselines(p.skillBaselineAt)
  )
}

function validData(x: Record<string, unknown>): x is Record<string, unknown> & ExportFile {
  const p = x.profile
  return (
    num(x.exportedAt) && validProfile(p) && str(x.studentId) &&
    x.studentId === (p as Record<string, unknown>).studentId &&
    Array.isArray(x.responses) && x.responses.every(validResponse)
  )
}

/** Validates only; never writes. */
export async function parseImport(file: Blob, password?: string): Promise<Parsed> {
  let outer: unknown
  try { outer = JSON.parse(await file.text()) } catch { return fail(MSG_NOT_BACKUP) }
  const env = checkEnvelope(outer)
  if ('err' in env) return env.err
  let body = env.body
  if (body.encrypted === true) {
    const env2 = body
    if (!password) return fail(MSG_NEEDS_PASSWORD)
    if (typeof env2.salt !== 'string' || typeof env2.iv !== 'string' || typeof env2.data !== 'string') return fail(MSG_NOT_BACKUP)
    let salt: Uint8Array<ArrayBuffer>, iv: Uint8Array<ArrayBuffer>, cipher: Uint8Array<ArrayBuffer>
    try { salt = unb64(env2.salt); iv = unb64(env2.iv); cipher = unb64(env2.data) } catch { return fail(MSG_NOT_BACKUP) }
    if (salt.length === 0 || iv.length !== 12 || cipher.length < 16) return fail(MSG_NOT_BACKUP)
    let plain: string
    try {
      const key = await deriveKey(password, salt)
      plain = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher))
    } catch { return fail(MSG_WRONG_PASSWORD) }
    let inner: unknown
    try { inner = JSON.parse(plain) } catch { return fail(MSG_NOT_BACKUP) }
    const e2 = checkEnvelope(inner)
    if ('err' in e2) return e2.err
    body = e2.body
  }
  if (!validData(body)) return fail(MSG_NOT_BACKUP)
  return { ok: true, data: body as ExportFile }
}

/** The UI confirms with the teacher first when data.studentId differs from the current profile. */
export async function applyImport(repo: Repo, data: ExportFile, mode: 'replace'): Promise<void> {
  if (mode !== 'replace') throw new Error('Unsupported import mode')
  await repo.replaceAll(data.profile, data.responses)
}
