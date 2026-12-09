import type { Profile } from '../../src/storage/db'
import type { Item, Response } from '../../src/domain/types'

let n = 0
export const dbName = () => `t-${++n}-${Math.random()}`
export const item: Item = { id: 'i1', skillId: 'place-value', templateId: 'place-value.symbolic', seed: 1, prompt: 'p', speak: 'p', format: 'symbolic', answer: { kind: 'number', value: 4 } }
export const mkProfile = (over: Partial<Profile> = {}): Profile => ({
  schema: 1, studentId: 'stu1', name: 'Sam', createdAt: 1000, pinHash: 'x:y',
  settings: { readAloud: 'off', textSize: 'normal', font: 'default', contrast: 'normal', choices: 4, sessionMinutes: 20,
    breakEveryMinutes: null, fluencyMultiplier: 1, reducedMotion: false, speechAvailable: true },
  learningNow: [], manualZones: {}, slipped: [], notes: [], teacherChecks: [], queue: [], flags: [],
  baselineAt: null, lastExportAt: null, pending: null, ...over,
})
export const mkResp = (id: string): Response => ({
  id, itemId: 'i1', item, given: '4', idk: false, correct: true, ms: 900, at: 5, sessionId: 'sess', context: 'diagnostic',
})

