import { ANSWER_GUARD_MS } from '../../src/ui/app'

/**
 * Ruling R32: the app ignores answers within ANSWER_GUARD_MS of a question being shown. Tests answer instantly, so this
 * skews Date.now forward past the guard before each answer instead of waiting in real time. freeze() stops real time
 * from moving, so a test can land a click inside the guard window for certain.
 */
const realNow = Date.now.bind(Date)
let skew = 0
let frozenAt: number | null = null

export function installClock(): void {
  beforeEach(() => {
    skew = 0
    frozenAt = null
    vi.spyOn(Date, 'now').mockImplementation(() => (frozenAt ?? realNow()) + skew)
  })
  afterEach(() => { vi.mocked(Date.now).mockRestore() })
}

/** Moves the app's clock past the double-tap guard, as a student taking a moment to read would. */
export const passAnswerGuard = (): void => { skew += ANSWER_GUARD_MS }
export const advanceClock = (ms: number): void => { skew += ms }
export const freezeClock = (): void => { frozenAt = realNow() }
