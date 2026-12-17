// @vitest-environment jsdom
import { answerText } from '../../src/domain/answers'
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact'
import { App } from '../../src/ui/app'
import { hashPin, openDb } from '../../src/storage/db'
import { applyImport, exportData, MSG_NOT_BACKUP, parseImport } from '../../src/storage/exportImport'
import type { ExportFile } from '../../src/storage/exportImport'
import type { Profile, Repo } from '../../src/storage/db'
import { generateItem, registerAllTemplates } from '../../src/domain/items'
import type { Format, Item, Response } from '../../src/domain/types'
import { engineState, responseId, withBaseline, withSkillBaselines } from '../../src/ui/student/session'
import { diagnosticComplete, nextStep, recordResponse, skillStatuses, statuses } from '../../src/domain/engine/engine'
import type { EngineState } from '../../src/domain/engine/engine'
import { SkillDetail } from '../../src/ui/teacher/SkillDetail'
import { baselineEvidence, pctOf, teacherView } from '../../src/ui/teacher/view'
import { SKILLS, STRANDS } from '../../src/domain/skillmap'
import fixture from '../fixtures/stage1-backup.json'
import { dbName, mkProfile } from '../storage/helpers'
import { installClock, passAnswerGuard } from './clock'

registerAllTemplates()
installClock()

const PIN = '1234'
const settings = { ...mkProfile().settings, speechAvailable: false }

async function seed(over: Partial<Profile> = {}, rs: Response[] = []): Promise<Repo> {
  const repo = await openDb(dbName())
  await repo.replaceAll(mkProfile({ pinHash: await hashPin(PIN), settings, ...over }), rs)
  return repo
}

async function enterPin(pin: string): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: 'Teacher' }))
  fireEvent.input(await screen.findByLabelText('Teacher PIN'), { target: { value: pin } })
  fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
}

async function openTeacher(repo: Repo): Promise<void> {
  render(<App repo={repo} />)
  await enterPin(PIN)
  await screen.findByRole('navigation', { name: 'Teacher' })
}

const tab = (name: string) => fireEvent.click(within(screen.getByRole('navigation', { name: 'Teacher' })).getByRole('button', { name }))
const zoneOf = (skillId: string) => document.querySelector(`[data-skill="${skillId}"]`)?.closest('[data-zone-column]')?.getAttribute('data-zone-column')

/** Answers the current student item, right or wrong. */
function answer(item: Item, right: boolean): void {
  passAnswerGuard()
  const a = item.answer
  if (a.kind === 'choice') {
    const id = right ? a.choiceId : item.choices!.find(c => c.id !== a.choiceId)!.id
    fireEvent.click(document.querySelector(`[data-choice="${id}"]`) as HTMLElement)
    return
  }
  // Whole numbers, money, decimals and percents all go in on the number pad: digits, the point and the "−" key ($, % and commas are
  // shown by the pad, not typed). Only mul-facts items reach this helper today (playRecheck); fractions and times would
  // need their own pads.
  const truth = answerText(item).replace(/[$%,]/g, '')
  for (const d of right ? truth : truth === '1' ? '2' : '1') fireEvent.click(screen.getByRole('button', { name: d === '.' ? 'Decimal point' : d === '−' ? 'Negative sign' : d }))
  fireEvent.click(screen.getByRole('button', { name: 'Done' }))
}

async function shownItem(repo: Repo, prev?: string): Promise<Item> {
  let item: Item | undefined
  await waitFor(async () => {
    item = (await repo.getProfile())?.pending?.item
    if (!item || item.id === prev) throw new Error('no new pending item yet')
    const el = document.querySelector('[data-item-id]')
    if (el?.getAttribute('data-item-id') !== item.id || (el as HTMLElement).dataset.busy === 'true') throw new Error('not shown yet')
  })
  return item!
}

/** Plays the 4 recheck questions in student mode (right or "I don't know"), stops, and opens teacher mode. */
async function playRecheck(repo: Repo, right: boolean): Promise<void> {
  render(<App repo={repo} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Start' }))
  let item = await shownItem(repo)
  for (let i = 0; i < 4; i++) {
    const p = (await repo.getProfile())!
    expect(p.pending!.context).toBe('recheck')
    expect(item.skillId).toBe('mul-facts')
    if (right) answer(item, true)
    else { passAnswerGuard(); fireEvent.click(screen.getByRole('button', { name: 'I don’t know this yet' })) }
    item = await shownItem(repo, item.id)
  }
  expect((await repo.getProfile())!.queue.filter(e => e.kind === 'recheck')).toEqual([])
  fireEvent.click(screen.getByRole('button', { name: 'Stop for today' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Done for today' }))
  await enterPin(PIN)
  await screen.findByRole('navigation', { name: 'Teacher' })
}

afterEach(() => cleanup())

test('wrong PIN keeps teacher mode locked', async () => {
  const repo = await seed()
  render(<App repo={repo} />)
  await enterPin('9999')
  await screen.findByText('That PIN doesn’t match.')
  expect(screen.queryByRole('navigation', { name: 'Teacher' })).toBeNull()
  expect(screen.getByLabelText('Teacher PIN')).toBeTruthy()
})

test('student mode cannot reach notes', async () => {
  const secret = 'Counts on fingers for sevens'
  const repo = await seed({ notes: [{ id: 'n1', at: Date.now(), text: secret, skillIds: ['mul-facts'] }] })
  render(<App repo={repo} />)
  await screen.findByRole('button', { name: 'Start' })
  const clean = () => {
    expect(document.body.textContent).not.toContain(secret)
    expect(screen.queryByRole('navigation', { name: 'Teacher' })).toBeNull()
  }
  clean()
  fireEvent.click(screen.getByRole('button', { name: 'My progress' }))
  await screen.findByRole('heading', { name: 'My progress' })
  clean()
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Teacher' }))
  await screen.findByLabelText('Teacher PIN')
  clean()
  // With the PIN the note is there; leaving teacher mode locks it again.
  fireEvent.input(screen.getByLabelText('Teacher PIN'), { target: { value: PIN } })
  fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
  await screen.findByRole('navigation', { name: 'Teacher' })
  tab('Notes')
  await screen.findByText(secret)
  fireEvent.click(screen.getByRole('button', { name: 'Leave teacher mode' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Teacher' }))
  await screen.findByLabelText('Teacher PIN')
  clean()
})

test('tapping a Ready skill moves it to Learning now and persists', async () => {
  const repo = await seed()
  await openTeacher(repo)
  expect(zoneOf('add-facts')).toBe('readyNext')
  fireEvent.click(screen.getByRole('button', { name: 'Move Addition facts to Learning now' }))
  await waitFor(() => expect(zoneOf('add-facts')).toBe('learningNow'))
  expect((await repo.getProfile())!.learningNow).toEqual(['add-facts'])
  cleanup()
  await openTeacher(repo)
  expect(zoneOf('add-facts')).toBe('learningNow')
})

test('mastering recheck shows the moved notice', async () => {
  const repo = await seed({ queue: [{ kind: 'recheck', skillId: 'mul-facts', remaining: 4 }], learningNow: ['mul-facts'], manualZones: { 'mul-facts': 'learningNow' } })
  await playRecheck(repo, true)
  await screen.findByText('Multiplication facts moved to Can do')
  expect(zoneOf('mul-facts')).toBe('canDo')
  const p = (await repo.getProfile())!
  expect(p.learningNow).toEqual([])
  expect(p.manualZones).toEqual({})
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss: Multiplication facts moved to Can do' }))
  await waitFor(() => expect(screen.queryByText('Multiplication facts moved to Can do')).toBeNull())
  expect((await repo.getProfile())!.notices).toEqual([])
})

const FORMATS: Format[] = ['symbolic', 'word', 'visual']
function masteredHistory(): Response[] {
  const start = Date.now() - 3_600_000
  return [0, 1, 2, 3, 4].map(i => {
    const item = generateItem('mul-facts', { seed: 300 + i, format: FORMATS[i % 3], choices: 4 })
    const a = item.answer
    return {
      id: responseId(i), itemId: item.id, item, given: a.kind === 'choice' ? a.choiceId : answerText(item), idk: false, correct: true,
      ms: 1500, at: start + i * 1000, sessionId: 'old', context: 'diagnostic' as const,
    }
  })
}

test('failed recheck on a mastered skill shows slipped and keeps it in Can do', async () => {
  const repo = await seed({ queue: [{ kind: 'recheck', skillId: 'mul-facts', remaining: 4 }] }, masteredHistory())
  await playRecheck(repo, false)
  await screen.findByText('Multiplication facts slipped — review')
  expect(zoneOf('mul-facts')).toBe('canDo')
  const block = document.querySelector('[data-skill="mul-facts"]') as HTMLElement
  expect(block.textContent).toContain('slipped — review')
  expect((await repo.getProfile())!.slipped).toEqual(['mul-facts'])
  fireEvent.click(screen.getByRole('button', { name: 'Open Multiplication facts' }))
  const history = await screen.findByRole('region', { name: 'Rechecks' })
  expect(history.querySelectorAll('li')).toHaveLength(1)
  expect(history.textContent).toContain('slipped — review')
  fireEvent.click(screen.getByRole('button', { name: 'Back to profile' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Clear slipped flag for Multiplication facts' }))
  await waitFor(async () => expect((await repo.getProfile())!.slipped).toEqual([]))
  expect(zoneOf('mul-facts')).toBe('canDo')
})

test('note tagged to mul-facts appears in its skill detail', async () => {
  const repo = await seed()
  await openTeacher(repo)
  tab('Notes')
  fireEvent.input(await screen.findByLabelText('New note'), { target: { value: 'Skip-counts by 7 on paper' } })
  fireEvent.click(within(screen.getByRole('group', { name: 'Tag skills' })).getByLabelText('Multiplication facts'))
  fireEvent.click(screen.getByRole('button', { name: 'Add note' }))
  await waitFor(async () => expect((await repo.getProfile())!.notes.map(n => [n.text, n.skillIds])).toEqual([['Skip-counts by 7 on paper', ['mul-facts']]]))
  tab('Profile')
  fireEvent.click(await screen.findByRole('button', { name: 'Open Multiplication facts' }))
  await screen.findByRole('heading', { name: 'Multiplication facts' })
  expect(within(screen.getByRole('region', { name: 'Notes' })).getByText('Skip-counts by 7 on paper')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Back to profile' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Open Addition facts' }))
  await screen.findByRole('heading', { name: 'Addition facts' })
  expect(document.body.textContent).not.toContain('Skip-counts by 7 on paper')
})

test('fact grid shades 7×8 as slow when answered correctly in 6 s', async () => {
  const item: Item = {
    id: 'mul-facts.symbolic:1', skillId: 'mul-facts', templateId: 'mul-facts.symbolic', format: 'symbolic', prompt: '7 × 8 = ?',
    speak: 'What is 7 times 8?', answer: { kind: 'number', value: 56 }, factKey: '7×8', operands: { a: 7, b: 8, op: '×' }, seed: 1,
  }
  const r: Response = { id: responseId(0), itemId: item.id, item, given: '56', idk: false, correct: true, ms: 6000, at: Date.now() - 1000, sessionId: 's', context: 'diagnostic' }
  const repo = await seed({}, [r])
  await openTeacher(repo)
  fireEvent.click(await screen.findByRole('button', { name: 'Open Multiplication facts' }))
  const grid = await screen.findByRole('table', { name: 'Multiplication facts grid' })
  expect(grid.querySelector('[data-fact="7×8"]')!.getAttribute('data-state')).toBe('slow')
  expect(grid.querySelector('[data-fact="8×7"]')!.getAttribute('data-state')).toBe('untested')
  expect(grid.querySelectorAll('[data-fact]')).toHaveLength(144)
})

function chooseFile(blob: Blob, name = 'backup.json'): void {
  const input = screen.getByLabelText('Backup file') as HTMLInputElement
  Object.defineProperty(input, 'files', { value: [new File([blob], name, { type: 'application/json' })], configurable: true })
  fireEvent.change(input)
}

test('import refuses a bad file, and asks before replacing with a different student’s backup', async () => {
  const other = await seed({ studentId: 'stu2', name: 'Ana' })
  const backup = await exportData(other)
  const repo = await seed()
  await openTeacher(repo)
  tab('Export')
  chooseFile(new Blob(['not json']))
  fireEvent.click(screen.getByRole('button', { name: 'Import' }))
  await screen.findByText(MSG_NOT_BACKUP)
  chooseFile(backup)
  fireEvent.click(screen.getByRole('button', { name: 'Import' }))
  await screen.findByText("Replace this Chromebook's data with Ana's backup?")
  expect((await repo.getProfile())!.name).toBe('Sam')
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect((await repo.getProfile())!.name).toBe('Sam')
  chooseFile(backup)
  fireEvent.click(screen.getByRole('button', { name: 'Import' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Replace' }))
  await screen.findByText('Welcome, Ana.')
  expect((await repo.getProfile())!.studentId).toBe('stu2')
  expect(screen.queryByRole('navigation', { name: 'Teacher' })).toBeNull()
})

test('export warns about a lost password and records lastExportAt after the download (R22)', async () => {
  const urls = { create: vi.fn(() => 'blob:x'), revoke: vi.fn() }
  Object.assign(URL, { createObjectURL: urls.create, revokeObjectURL: urls.revoke })
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const repo = await seed({ createdAt: Date.now() - 20 * 86_400_000 })
  await openTeacher(repo)
  expect(screen.getByText('This student’s data has never been backed up.')).toBeTruthy()
  tab('Export')
  fireEvent.input(screen.getByLabelText('Password (optional)'), { target: { value: 'pw' } })
  screen.getByText('If this password is lost, the backup can’t be opened. There is no way to recover it.')
  fireEvent.click(screen.getByRole('button', { name: 'Download backup' }))
  await screen.findByText(/Backup downloaded/)
  expect(click).toHaveBeenCalledTimes(1)
  expect((await repo.getProfile())!.lastExportAt).toBeGreaterThan(Date.now() - 60_000)
  tab('Profile')
  expect(screen.queryByText('This student’s data has never been backed up.')).toBeNull()
  click.mockRestore()
})

test('recheck screen queues a 4-question recheck for the next session', async () => {
  const repo = await seed()
  await openTeacher(repo)
  tab('Recheck a skill')
  fireEvent.click(screen.getByLabelText('Multiplication facts'))
  fireEvent.click(screen.getByRole('button', { name: 'Queue rechecks' }))
  await screen.findByText('Queued 1 check for the next session.')
  expect((await repo.getProfile())!.queue).toEqual([{ kind: 'recheck', skillId: 'mul-facts', remaining: 4 }])
})

test('teacher checks list the §7.3 defaults plus read-numbers, with dates, and custom checks', async () => {
  const repo = await seed()
  await openTeacher(repo)
  tab('Teacher checks')
  const ids = [...document.querySelectorAll('[data-check]')].map(e => e.getAttribute('data-check'))
  expect(ids).toEqual(['writes-numbers', 'writes-steps', 'lines-up-columns', 'uses-scratch-paper', 'read-numbers'])
  fireEvent.click(screen.getByLabelText('Reads multi-digit numbers aloud correctly'))
  await screen.findByText(/Checked /)
  fireEvent.input(screen.getByLabelText('New teacher check'), { target: { value: 'Checks answers by estimating' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  await waitFor(async () => {
    const cs = (await repo.getProfile())!.teacherChecks
    expect(cs.find(c => c.id === 'read-numbers')!.checkedAt).not.toBeNull()
    expect(cs.find(c => c.custom)!.label).toBe('Checks answers by estimating')
  })
})

describe('change PIN', () => {
  const fill = (current: string, next: string, again: string): void => {
    fireEvent.input(screen.getByLabelText('Current PIN'), { target: { value: current } })
    fireEvent.input(screen.getByLabelText('New PIN (4 digits)'), { target: { value: next } })
    fireEvent.input(screen.getByLabelText('Type the new PIN again'), { target: { value: again } })
    fireEvent.click(screen.getByRole('button', { name: 'Change PIN' }))
  }

  test('a wrong current PIN is refused', async () => {
    const repo = await seed()
    const before = (await repo.getProfile())!.pinHash
    await openTeacher(repo)
    tab('Settings')
    fill('9999', '5678', '5678')
    await screen.findByText('That isn’t the current PIN.')
    expect((await repo.getProfile())!.pinHash).toBe(before)
  })

  test('a mismatched or short new PIN is refused', async () => {
    const repo = await seed()
    const before = (await repo.getProfile())!.pinHash
    await openTeacher(repo)
    tab('Settings')
    fill(PIN, '5678', '5687')
    await screen.findByText('The two new PINs don’t match.')
    fill(PIN, '56', '56')
    await screen.findByText('The new PIN must be 4 digits.')
    expect((await repo.getProfile())!.pinHash).toBe(before)
  })

  test('after a change the new PIN unlocks and the old one does not', async () => {
    const repo = await seed()
    await openTeacher(repo)
    tab('Settings')
    fill(PIN, '5678', '5678')
    await screen.findByText('PIN changed.')
    expect(document.body.textContent).not.toMatch(/!/)
    await waitFor(async () => expect((await repo.getProfile())!.pinHash).not.toContain(PIN))
    fireEvent.click(screen.getByRole('button', { name: 'Leave teacher mode' }))
    await enterPin(PIN)
    await screen.findByText('That PIN doesn’t match.')
    expect(screen.queryByRole('navigation', { name: 'Teacher' })).toBeNull()
    fireEvent.input(screen.getByLabelText('Teacher PIN'), { target: { value: '5678' } })
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    await screen.findByRole('navigation', { name: 'Teacher' })
    // A fresh start (reload) uses the stored PIN too.
    cleanup()
    render(<App repo={repo} />)
    await enterPin('5678')
    await screen.findByRole('navigation', { name: 'Teacher' })
  })
})

test('settings note that fact times include read-aloud time', async () => {
  await openTeacher(await seed())
  tab('Settings')
  const select = screen.getByLabelText('Fact time allowance')
  const note = document.getElementById(select.getAttribute('aria-describedby') ?? '')
  expect(note?.textContent).toMatch(/includes? .*read.* aloud/i)
})

test('recheck copy does not promise the very start of the next session', async () => {
  await openTeacher(await seed())
  tab('Recheck a skill')
  expect(document.body.textContent).not.toMatch(/at the start of the/)
  expect(document.body.textContent).toMatch(/early in the student’s next session/)
})

test('settings save at once', async () => {
  const repo = await seed()
  await openTeacher(repo)
  tab('Settings')
  fireEvent.change(screen.getByLabelText('Text size'), { target: { value: 'large' } })
  fireEvent.change(screen.getByLabelText('Break reminder'), { target: { value: '10' } })
  fireEvent.change(screen.getByLabelText('Fact time allowance'), { target: { value: '2' } })
  await waitFor(async () => expect((await repo.getProfile())!.settings).toMatchObject({ textSize: 'large', breakEveryMinutes: 10, fluencyMultiplier: 2 }))
  expect(document.body.classList.contains('text-large')).toBe(true)
})

test('the baseline is set by the answer that completes the diagnostic, and only once (R27)', () => {
  let state: EngineState = { responses: [], queue: [], flaggedTemplates: [], settings, now: 1_000 }
  let p = mkProfile({ settings })
  for (let i = 0; i < 500 && !diagnosticComplete(state); i++) {
    const step = nextStep(state, 3)!
    const r: Response = { id: responseId(i), itemId: step.item.id, item: step.item, given: null, idk: true, correct: false, ms: 900, at: 1_000 + i, sessionId: 's', context: step.context }
    state = recordResponse(state, r)
    const done = diagnosticComplete(state)
    p = withBaseline(p, state, r)
    expect(p.baselineAt).toBe(done ? r.at : null)
  }
  expect(diagnosticComplete(state)).toBe(true)
  const later = state.responses[state.responses.length - 1]
  expect(withBaseline(p, state, { ...later, at: 99_999 }).baselineAt).toBe(p.baselineAt)
  // A recheck answer (served before diagnostic units) can be the one that completes the diagnostic.
  expect(withBaseline(mkProfile({ settings }), state, { ...later, context: 'recheck' }).baselineAt).toBe(later.at)
})

test('“at the start” does not change when now moves forward a year (R27)', () => {
  const rs = masteredHistory()
  const p = mkProfile({ settings, baselineAt: rs[rs.length - 1].at })
  const confidence = (now: number): string => {
    render(<SkillDetail profile={p} responses={rs} view={teacherView(p, rs, now)} skillId="mul-facts" onUpdate={() => {}} onBack={() => {}} />)
    const text = screen.getByRole('region', { name: 'Confidence' }).textContent ?? ''
    cleanup()
    return text
  }
  const start = (t: string) => /At the start: (\d+)%/.exec(t)?.[1]
  const nowPct = (t: string) => /Now: (\d+)%/.exec(t)?.[1]
  const today = confidence(Date.now())
  const nextYear = confidence(Date.now() + 365 * 86_400_000)
  expect(start(today)).toBeDefined()
  expect(start(nextYear)).toBe(start(today))
  expect(nowPct(nextYear)).not.toBe(nowPct(today))
  // While baselineAt is still null, the diagnostic answers are judged at the last one's time, not now.
  const q = mkProfile({ settings })
  render(<SkillDetail profile={q} responses={rs} view={teacherView(q, rs, Date.now() + 365 * 86_400_000)} skillId="mul-facts" onUpdate={() => {}} onBack={() => {}} />)
  expect(start(screen.getByRole('region', { name: 'Confidence' }).textContent ?? '')).toBe(start(today))
})

describe('per-skill start-of-year baseline (spec §9a)', () => {
  const { backup, expectedBaselinePct, now: fixtureNow } = fixture as unknown as { backup: ExportFile; expectedBaselinePct: Record<string, number | undefined>; now: number }

  /** A diagnostic answer to a fresh item of `skillId`, right or wrong (the engine reads `correct`). */
  const answered = (skillId: string, i: number, at: number, correct: boolean): Response => {
    const item = generateItem(skillId, { seed: 700 + i, format: FORMATS[i % 3], choices: 4 })
    const a = item.answer
    return {
      id: responseId(i), itemId: item.id, item, given: correct ? (a.kind === 'choice' ? a.choiceId : answerText(item)) : null,
      idk: !correct, correct, ms: 1500, at, sessionId: 's', context: 'diagnostic',
    }
  }
  const emptyState = (): EngineState => ({ responses: [], queue: [], flaggedTemplates: [], settings, now: 1_000 })

  test('after import of the Stage 1 fixture, Stage 1 baseline figures equal those computed by the fixture script', async () => {
    const parsed = await parseImport(new Blob([JSON.stringify(backup)]))
    if (!parsed.ok) throw new Error(parsed.reason)
    const repo = await openDb(dbName())
    await applyImport(repo, parsed.data, 'replace')
    const p = (await repo.getProfile())!
    const rs = await repo.responses()
    expect(p.skillBaselineAt).toBeUndefined()
    const got = Object.fromEntries(Object.keys(expectedBaselinePct).map(k => [k, pctOf(baselineEvidence(p, rs, k))]))
    expect(got).toEqual(expectedBaselinePct)
  })

  test('first time frac-equivalent is resolved, skillBaselineAt records that answer time; later answers do not move it', () => {
    let state = emptyState()
    let p = mkProfile({ settings })
    let resolvedAt: number | undefined
    for (let i = 0; i < 12 && resolvedAt === undefined; i++) {
      const r = answered('frac-equivalent', i, 2_000 + i * 1000, true)
      state = recordResponse({ ...state, now: r.at }, r)
      const hadEntry = p.skillBaselineAt?.['frac-equivalent'] !== undefined
      p = withSkillBaselines(p, state, r)
      expect(hadEntry).toBe(false)
      if (p.skillBaselineAt?.['frac-equivalent'] !== undefined) resolvedAt = r.at
      else expect(skillStatuses(state).get('frac-equivalent')).not.toBe('mastered')
    }
    expect(resolvedAt).toBeDefined()
    expect(skillStatuses(state).get('frac-equivalent')).toBe('mastered')
    expect(p.skillBaselineAt).toEqual({ 'frac-equivalent': resolvedAt })
    for (let i = 20; i < 24; i++) {
      const r = answered('frac-equivalent', i, 50_000 + i * 1000, false)
      state = recordResponse({ ...state, now: r.at }, r)
      p = withSkillBaselines(p, state, r)
    }
    expect(p.skillBaselineAt).toEqual({ 'frac-equivalent': resolvedAt })
    // Skill detail's start-of-year figure is judged at that time, not at baselineAt (still null here).
    const upToThen = state.responses.filter(r => r.at <= resolvedAt!)
    expect(baselineEvidence(p, state.responses, 'frac-equivalent')).toEqual(statuses({ ...state, responses: upToThen, now: resolvedAt! }).get('frac-equivalent')!.evidence)
  })

  test('a skill resolved only by assumption gets no entry', () => {
    let state = emptyState()
    let p = mkProfile({ settings })
    for (let i = 0; i < 12 && skillStatuses(state).get('frac-compare') !== 'mastered'; i++) {
      const r = answered('frac-compare', i, 2_000 + i * 1000, true)
      state = recordResponse({ ...state, now: r.at }, r)
      p = withSkillBaselines(p, state, r)
    }
    expect(skillStatuses(state).get('frac-compare')).toBe('mastered')
    expect(skillStatuses(state).get('frac-equivalent')).toBe('assumed')
    expect(Object.keys(p.skillBaselineAt ?? {})).toEqual(['frac-compare'])
  })

  test('skills already resolved when an imported Stage 1 baseline was set never get an entry', () => {
    const p0 = backup.profile
    const pending = p0.pending!
    const r: Response = {
      id: responseId(backup.responses.length), itemId: pending.item.id, item: pending.item, given: null, idk: true, correct: false,
      ms: 900, at: fixtureNow + 20_000, sessionId: 's2', context: 'diagnostic',
    }
    const state = recordResponse({ ...engineState(p0, backup.responses, r.at) }, r)
    const p = withSkillBaselines(p0, state, r)
    const stage1 = SKILLS.filter(s => s.strand === 'numberSense' || s.strand === 'wholeOps').map(s => s.id)
    expect(Object.keys(p.skillBaselineAt ?? {}).filter(id => stage1.includes(id))).toEqual([])
  })
})

describe('fraction skill detail (spec §9)', () => {
  const fracItem = (n: number): Item => ({
    id: `frac-equivalent.symbolic:${n}`, skillId: 'frac-equivalent', templateId: 'frac-equivalent.symbolic', seed: n, format: 'symbolic',
    prompt: 'Write a fraction equal to 3/4.', speak: 'Write a fraction equal to three fourths.', answer: { kind: 'fraction', value: { whole: 0, num: 3, den: 4 } },
  })
  const resp = (n: number, over: Partial<Response>): Response => ({
    id: responseId(n), itemId: fracItem(n).id, item: fracItem(n), given: '3/4', idk: false, correct: true, ms: 3000, at: 10_000 + n * 1000,
    sessionId: 's', context: 'diagnostic', ...over,
  })
  const rs: Response[] = [
    resp(0, { given: '6/8', note: 'unsimplified' }),
    resp(1, {}),
    resp(2, { given: '9/12', note: 'unsimplified' }),
    resp(3, { given: '3/8', correct: false, error: 'wholeNumberThinking' }),
  ]
  const show = (skillId: string): void => {
    const p = mkProfile({ settings })
    render(<SkillDetail profile={p} responses={rs} view={teacherView(p, rs, 20_000)} skillId={skillId} onUpdate={() => {}} onBack={() => {}} />)
  }

  test('skill detail shows "Answers not simplified: 2"', () => {
    show('frac-equivalent')
    expect(screen.getByText('Answers not simplified: 2')).toBeTruthy()
    // Counted apart from the errors: only the one wrong answer is sorted.
    expect(within(screen.getByRole('region', { name: 'Error types' })).queryByText(/not simplified/)).toBeNull()
  })

  test('error mix shows "Whole-number thinking"', () => {
    show('frac-equivalent')
    const mix = within(screen.getByRole('region', { name: 'Error types' }))
    expect(mix.getByText('Whole-number thinking')).toBeTruthy()
  })

  test('a non-fraction skill has no simplified count', () => {
    show('mul-facts')
    expect(screen.queryByText(/Answers not simplified/)).toBeNull()
  })

  test('a skill outside Fractions shows the count when its answers carry the unsimplified note (Stage 5 §13.1)', () => {
    const other = (n: number): Response => {
      const r = resp(n, { given: '2/4', note: 'unsimplified' })
      return { ...r, item: { ...r.item, id: `ratio-meaning.symbolic:${n}`, skillId: 'ratio-meaning', templateId: 'ratio-meaning.symbolic' }, itemId: `ratio-meaning.symbolic:${n}` }
    }
    const rs2 = [other(10), other(11), other(12)]
    const p = mkProfile({ settings })
    render(<SkillDetail profile={p} responses={rs2} view={teacherView(p, rs2, 30_000)} skillId="ratio-meaning" onUpdate={() => {}} onBack={() => {}} />)
    expect(screen.getByText('Answers not simplified: 3')).toBeTruthy()
  })
})

test('profile levels, struggle list and recheck list skip strands with no measurable skills (Stage 5 §13.1)', async () => {
  expect(STRANDS).toHaveLength(10)
  const empty = STRANDS.filter(st => !SKILLS.some(s => s.strand === st.id && !s.teacherCheckOnly))
  const withSkills = STRANDS.filter(st => !empty.includes(st))
  const repo = await seed()
  await openTeacher(repo)
  tab('Profile')
  const summary = (await screen.findByRole('heading', { name: 'Level' })).closest('section')!
  for (const st of withSkills) expect(within(summary).getAllByText(new RegExp(`^${st.name}:`))).toHaveLength(2)
  for (const st of empty) expect(within(summary).queryAllByText(new RegExp(`^${st.name}:`))).toHaveLength(0)
  tab('Recheck a skill')
  const legends = [...document.querySelectorAll('.recheck legend')].map(l => l.textContent)
  expect(legends).toEqual(withSkills.map(st => st.name))
})
