import { diagnosticComplete, enqueueSpotChecks, nextStep } from '../../domain/engine/engine'
import type { EngineState } from '../../domain/engine/engine'
import { analyze, GRAPH } from '../../domain/engine/analysis'
import { skillDone } from '../../domain/engine/navigate'
import { registerAllTemplates } from '../../domain/items'
import { CONFIG } from '../../domain/model/config'
import type { Item, Response, StudentSettings } from '../../domain/types'
import { classifyError } from '../../domain/errors/classify'
import { answerNote, isCorrect } from '../../domain/answers'
import type { Profile } from '../../storage/db'

export const DEFAULT_SETTINGS: StudentSettings = {
  readAloud: 'button', textSize: 'normal', font: 'default', contrast: 'normal', choices: 4,
  sessionMinutes: CONFIG.sessionMinutes, breakEveryMinutes: null, fluencyMultiplier: 1, reducedMotion: false, speechAvailable: false,
}

/** A full diagnostic is expected to take about this many short sittings (spec §9.4); used only for the session dots. */
export const EXPECTED_SESSIONS = 5

/** Engine seed from stored data only (the engine mixes in responses.length), never Math.random. */
export function seedFor(studentId: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < studentId.length; i++) h = Math.imul(h ^ studentId.charCodeAt(i), 0x01000193)
  return h >>> 0
}

export const engineState = (p: Profile, responses: Response[], now: number): EngineState =>
  ({ responses, queue: p.queue, flaggedTemplates: p.flags.map(f => f.templateId), settings: p.settings, now })

export type Context = Response['context']
export type Pending = NonNullable<Profile['pending']>

/**
 * The profile with the next question saved as pending (null when everything is finished). When the diagnostic is
 * complete, spot-checks are queued once (enqueueSpotChecks is idempotent) and the queue is persisted.
 */
export function advance(p: Profile, state: EngineState, sessionId: string): Profile {
  const seed = seedFor(p.studentId)
  let s = state
  let step = nextStep(s, seed)
  if (!step) {
    s = enqueueSpotChecks(s)
    step = nextStep(s, seed)
  }
  const pending: Pending | null = step ? { item: step.item, sessionId, context: step.context } : null
  return { ...p, queue: s.queue, pending }
}

/**
 * Ruling R27: the start-of-year baseline is fixed at the answer that completes the diagnostic (state includes that answer),
 * whatever its context: a recheck answer can resolve the last open unit. One-shot: only while baselineAt is null.
 */
export function withBaseline(p: Profile, state: EngineState, r: Response): Profile {
  return p.baselineAt === null && diagnosticComplete(state) ? { ...p, baselineAt: r.at } : p
}

const MEASURABLE = GRAPH.topo().filter(id => !GRAPH.get(id).teacherCheckOnly)

/**
 * Spec §9a: records, once per skill, the answer at which a measurable skill with diagnostic answers first became resolved
 * (skillDone), in the same profile write as that answer. A skill that was already resolved when an earlier baselineAt was
 * set (e.g. every Stage 1 skill of a student who finished Stage 1 before the upgrade) first resolved before then, so it gets
 * no entry and keeps the baselineAt figure. Assumed skills have no diagnostic answers and get no entry.
 */
export function withSkillBaselines(p: Profile, state: EngineState, r: Response): Profile {
  registerAllTemplates()
  const rec = p.skillBaselineAt ?? {}
  const a = analyze(state)
  let fresh = MEASURABLE.filter(id => !(id in rec) && a.diagTested.has(id) && skillDone(id, a))
  if (fresh.length > 0 && p.baselineAt !== null) {
    const base = p.baselineAt
    const earlier = state.responses.filter(x => x.id !== r.id && x.at <= base)
    const then = analyze({ ...state, responses: earlier, now: base })
    fresh = fresh.filter(id => !(then.diagTested.has(id) && skillDone(id, then)))
  }
  return fresh.length > 0 ? { ...p, skillBaselineAt: { ...rec, ...Object.fromEntries(fresh.map(id => [id, r.at])) } } : p
}

/** A response for a tap: `given` null means "I don't know this yet". */
export function buildResponse(item: Item, context: Context, given: string | null, ms: number, at: number, sessionId: string, id: string): Response {
  const idk = given === null
  const correct = !idk && isCorrect(item, given)
  const note = correct ? answerNote(item, given) : undefined
  return {
    id, itemId: item.id, item, given, idk, correct, ms, at, sessionId, context,
    ...(!idk && !correct ? { error: classifyError(item, given) } : {}),
    ...(note ? { note } : {}),
  }
}

/** A session ends at CONFIG.sessionMaxQuestions answers or settings.sessionMinutes, whichever comes first. */
export const sessionOver = (answered: number, startedAt: number, now: number, s: StudentSettings): boolean =>
  answered >= CONFIG.sessionMaxQuestions || now - startedAt >= s.sessionMinutes * 60_000

/** Filled and empty session dots: one filled dot per sitting so far. */
export function sessionDots(responses: Response[], currentSession: string, finished: boolean): { filled: number; total: number } {
  const ids = new Set(responses.map(r => r.sessionId))
  ids.add(currentSession)
  const filled = ids.size
  return { filled, total: finished ? filled : Math.max(EXPECTED_SESSIONS, filled + 1) }
}

export const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${performance.now()}`

/** Response ids carry their answer order: a zero-padded sequence number, then a unique suffix (see answerOrder in domain/answerOrder.ts). */
export const responseId = (index: number): string => `r${String(index).padStart(7, '0')}-${newId()}`
