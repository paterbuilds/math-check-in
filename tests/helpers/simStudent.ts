/**
 * Simulated students and the engine driver loop, shared by engine.test.ts and the per-strand engine tests (Stage 5 F4,
 * design §13.1 item 11). Moved out of engine.test.ts unchanged.
 */
import { createRng } from '../../src/domain/rng'
import { SKILLS } from '../../src/domain/skillmap'
import { enqueueSpotChecks, nextStep, recordResponse, skillUnit } from '../../src/domain/engine/engine'
import type { EngineState } from '../../src/domain/engine/engine'
import type { Item, Response, StudentSettings } from '../../src/domain/types'

export const T0 = Date.UTC(2026, 11, 8, 15)

export const SETTINGS: StudentSettings = {
  readAloud: 'button', textSize: 'normal', font: 'default', contrast: 'normal', choices: 4,
  sessionMinutes: 20, breakEveryMinutes: null, fluencyMultiplier: 1, reducedMotion: false, speechAvailable: true,
}

export function emptyState(over: Partial<EngineState> = {}): EngineState {
  return { responses: [], queue: [], flaggedTemplates: [], settings: SETTINGS, now: T0, ...over }
}

/** Every measurable unit of SKILLS at call time: plain skills by id, ladder skills by rung. */
export function allUnits(): string[] {
  return SKILLS.filter(s => !s.teacherCheckOnly)
    .flatMap(s => (s.ladder ? s.ladder.map(r => skillUnit(s.id, r.id)) : [skillUnit(s.id)]))
}

export type Student = (item: Item, context: Response['context'], at: number) => Response

/** Simulated student: answers a known unit correctly except for slips; guesses on unknown units (1/choices, or 2% typed). */
export function simStudent(knows: Set<string>, slip = 0.05, seed = 1): Student {
  const rng = createRng(seed)
  let n = 0
  return (item, context, at) => {
    const known = knows.has(skillUnit(item.skillId, item.rungId))
    const guess = item.choices && item.choices.length > 0 ? 1 / item.choices.length : 0.02
    const correct = rng.next() < (known ? 1 - slip : guess)
    n++
    return { id: `r${n}`, itemId: item.id, item, given: correct ? 'right' : 'wrong', idk: false, correct, ms: 4000, at, sessionId: 's1', context }
  }
}

export interface Run { state: EngineState; asked: { item: Item; context: Response['context'] }[]; diagnosticState: EngineState; finished: boolean }

/** Drives the engine to completion (diagnostic, then the spot-checks it asks for, then any reopened skills). */
export function run(student: Student, start: EngineState = emptyState(), seed = 7, max = 400): Run {
  let state = start
  let diagnosticState: EngineState | undefined
  let finished = false
  const asked: Run['asked'] = []
  for (let i = 0; i < max; i++) {
    const step = nextStep(state, seed + i)
    if (!step) {
      diagnosticState ??= state
      const withSpot = enqueueSpotChecks(state)
      state = withSpot
      if (withSpot.queue.length === 0) { finished = true; break }
      continue
    }
    asked.push(step)
    const at = state.now + 20_000
    state = recordResponse({ ...state, now: at }, student(step.item, step.context, at))
  }
  return { state, asked, diagnosticState: diagnosticState ?? state, finished }
}
