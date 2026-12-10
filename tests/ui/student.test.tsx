import { answerText, parseFraction } from '../../src/domain/answers'
// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { ANSWER_GUARD_MS, App } from '../../src/ui/app'
import { Question } from '../../src/ui/student/Question'
import { Visual } from '../../src/ui/student/Visual'
import { speakMath } from '../../src/domain/speakMath'
import { fracValueEq } from '../../src/domain/fractions'
import { BLOCK_TEXT, contrastRatio, fadedColor } from '../../src/ui/blocks/Block'
import { openDb } from '../../src/storage/db'
import type { Profile, Repo } from '../../src/storage/db'
import { nextStep, recordResponse, skillStatuses } from '../../src/domain/engine/engine'
import type { EngineState } from '../../src/domain/engine/engine'
import { generateItem, registerAllTemplates } from '../../src/domain/items'
import { SKILLS, STRANDS } from '../../src/domain/skillmap'
import type { Item, Response } from '../../src/domain/types'
import { buildResponse, engineState } from '../../src/ui/student/session'
import { applyImport, parseImport } from '../../src/storage/exportImport'
import type { ExportFile } from '../../src/storage/exportImport'
import { baselineEvidence, pctOf } from '../../src/ui/teacher/view'
import fixture from '../fixtures/stage1-backup.json'
import { dbName, mkProfile } from '../storage/helpers'
import { advanceClock, freezeClock, installClock, passAnswerGuard } from './clock'

registerAllTemplates()
installClock()

const pendingItem = async (repo: Repo): Promise<Item> => (await repo.getProfile())!.pending!.item

/** Waits until the screen shows the stored pending item (optionally a different one from `prev`). */
async function shownItem(repo: Repo, prev?: string): Promise<Item> {
  let item: Item | undefined
  await waitFor(async () => {
    const p = await repo.getProfile()
    item = p?.pending?.item
    if (!item || item.id === prev) throw new Error('no new pending item yet')
    const el = document.querySelector('[data-item-id]')
    if (el?.getAttribute('data-item-id') !== item.id) throw new Error('screen not showing pending item')
    if ((el as HTMLElement).dataset.busy === 'true') throw new Error('still busy')
  })
  return item!
}

async function launch(over: Partial<Profile> = {}, seedResponses: Response[] = []): Promise<Repo> {
  const repo = await openDb(dbName())
  await repo.replaceAll(mkProfile({ settings: { ...mkProfile().settings, speechAvailable: false }, ...over }), seedResponses)
  render(<App repo={repo} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Start' }))
  await shownItem(repo)
  return repo
}

/** Taps "I don't know this yet" after the double-tap guard has passed. */
function idk(): void {
  passAnswerGuard()
  fireEvent.click(screen.getByRole('button', { name: 'I don’t know this yet' }))
}

const choiceEl = (id: string): HTMLElement => document.querySelector(`[data-choice="${id}"]`) as HTMLElement

/** Answers the current item through the UI, right or wrong. */
function answer(item: Item, right: boolean): void {
  passAnswerGuard()
  const a = item.answer
  if (a.kind === 'choice') {
    const id = right ? a.choiceId : item.choices!.find(c => c.id !== a.choiceId)!.id
    fireEvent.click(choiceEl(id))
    return
  }
  if (a.kind === 'fraction') {
    typeFraction(right ? answerText(item) : fracValueEq(a.value, { whole: 1, num: 0, den: 1 }) ? '2' : '1')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    return
  }
  // The digit pad cannot type money or time yet (Task 13), so press "I don't know this yet" for those (Ruling R7).
  if (a.kind === 'money' || a.kind === 'time') { idk(); return }
  const truth = answerText(item)
  const typed = right ? truth : truth === '1' ? '2' : '1'
  for (const d of typed) fireEvent.click(screen.getByRole('button', { name: d }))
  fireEvent.click(screen.getByRole('button', { name: 'Done' }))
}

const box = (name: string): HTMLElement => screen.getByRole('button', { name: new RegExp(`^${name}`) })
const keys = (digits: string): void => { for (const d of digits) fireEvent.click(screen.getByRole('button', { name: d })) }

/** Types a fraction on the fraction pad by tapping its boxes: "1 3/4", "6/8", or a whole number ("2"; as 2/1 if there is no whole box). */
function typeFraction(text: string): void {
  const f = parseFraction(text)!
  const hasWhole = screen.queryByRole('button', { name: /^Whole number/ }) !== null
  if (f.whole > 0 && hasWhole) { fireEvent.click(box('Whole number')); keys(String(f.whole)) }
  if (f.num === 0 && f.den === 1) {
    if (hasWhole) return
    fireEvent.click(box('Top number')); keys(String(f.whole))
    fireEvent.click(box('Bottom number')); keys('1')
    return
  }
  fireEvent.click(box('Top number')); keys(String(f.num))
  fireEvent.click(box('Bottom number')); keys(String(f.den))
}

const FORBIDDEN = /%|wrong|incorrect|correct|timer|seconds|minutes left|\d+:\d\d/i

test('student screen never renders %, "wrong", "incorrect", or a timer', async () => {
  const repo = await launch()
  const check = () => expect(document.body.textContent ?? '').not.toMatch(FORBIDDEN)
  check()
  let item = await pendingItem(repo)
  answer(item, true)
  item = await shownItem(repo, item.id)
  check()
  answer(item, false)
  item = await shownItem(repo, item.id)
  check()
  idk()
  await shownItem(repo, item.id)
  check()
  const rs = await repo.responses()
  expect(rs.map(r => r.correct)).toEqual([true, false, false])
  expect(rs[1].error).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: 'Stop for today' }))
  await screen.findByText(/You built 3 blocks today/)
  check()
})

test('double-tap records one response', async () => {
  const repo = await launch()
  // Find a choice item quickly by answering "I don't know" until one shows up.
  let item = await pendingItem(repo)
  for (let i = 0; i < 20 && item.answer.kind !== 'choice'; i++) {
    idk()
    item = await shownItem(repo, item.id)
  }
  expect(item.answer.kind).toBe('choice')
  const before = (await repo.responses()).length
  const el = choiceEl(item.choices![0].id)
  passAnswerGuard()
  fireEvent.click(el)
  fireEvent.click(el)
  fireEvent.click(screen.getByRole('button', { name: 'I don’t know this yet' }))
  await shownItem(repo, item.id)
  await new Promise(r => setTimeout(r, 50))
  expect((await repo.responses()).length).toBe(before + 1)
})

test('a second tap that lands on the next question within the guard is ignored; a later tap answers (R32)', async () => {
  expect(ANSWER_GUARD_MS).toBe(400)
  const repo = await launch()
  // Find a choice item, so the second tap is a real choice tap on the next question.
  let item = await pendingItem(repo)
  for (let i = 0; i < 20 && item.answer.kind !== 'choice'; i++) {
    idk()
    item = await shownItem(repo, item.id)
  }
  const before = (await repo.responses()).length
  passAnswerGuard()
  fireEvent.click(choiceEl(item.choices![0].id))
  const next = await shownItem(repo, item.id)
  // The next question is on screen; the student's finger comes down again ~150 ms later.
  freezeClock()
  advanceClock(150)
  const second = next.answer.kind === 'choice' ? choiceEl(next.choices![0].id) : screen.getByRole('button', { name: 'I don’t know this yet' })
  fireEvent.click(second)
  fireEvent.click(screen.getByRole('button', { name: 'I don’t know this yet' }))
  await new Promise(r => setTimeout(r, 50))
  expect((await repo.responses()).length).toBe(before + 1)
  expect((await repo.getProfile())!.pending!.item.id).toBe(next.id)
  // After the guard, a tap answers as usual.
  advanceClock(ANSWER_GUARD_MS)
  fireEvent.click(screen.getByRole('button', { name: 'I don’t know this yet' }))
  await shownItem(repo, next.id)
  const rs = await repo.responses()
  expect(rs).toHaveLength(before + 2)
  expect(rs[rs.length - 1]).toMatchObject({ itemId: next.id, idk: true })
})

test('the number pad Done is also ignored within the guard (R32)', async () => {
  const repo = await launch()
  let item = await pendingItem(repo)
  for (let i = 0; i < 30 && item.answer.kind === 'choice'; i++) {
    idk()
    item = await shownItem(repo, item.id)
  }
  expect(item.answer.kind).not.toBe('choice')
  freezeClock()
  fireEvent.click(screen.getByRole('button', { name: '1' }))
  fireEvent.click(screen.getByRole('button', { name: 'Done' }))
  await new Promise(r => setTimeout(r, 50))
  const n = (await repo.responses()).length
  expect((await repo.getProfile())!.pending!.item.id).toBe(item.id)
  advanceClock(ANSWER_GUARD_MS)
  fireEvent.click(screen.getByRole('button', { name: 'Done' }))
  await shownItem(repo, item.id)
  expect(await repo.responses()).toHaveLength(n + 1)
})

test('a clock that jumps backwards while a question is shown does not block answers', async () => {
  const repo = await launch()
  const item = await pendingItem(repo)
  freezeClock()
  // The Chromebook's clock is corrected backwards by an hour while the question is on screen.
  advanceClock(-60 * 60 * 1000)
  fireEvent.click(screen.getByRole('button', { name: 'I don’t know this yet' }))
  await shownItem(repo, item.id)
  const rs = await repo.responses()
  expect(rs[rs.length - 1]).toMatchObject({ itemId: item.id, idk: true })
})

test('a saved question whose template is now flagged is replaced on load (R33)', async () => {
  const repo = await openDb(dbName())
  const item: Item = {
    id: 'place-value.symbolic:42', skillId: 'place-value', templateId: 'place-value.symbolic', seed: 42, format: 'symbolic',
    prompt: 'What is the value of the 7 in 4,705?', speak: 'What is the value of the 7 in 4,705?',
    answer: { kind: 'choice', choiceId: 'v700' }, choices: [{ id: 'v700', label: '700' }, { id: 'v70', label: '70', error: 'placeValue' }],
  }
  const flags = [{ templateId: item.templateId, note: 'odd', at: 1, sampleItem: item }]
  await repo.saveProfile(mkProfile({ settings: { ...mkProfile().settings, speechAvailable: false }, flags, pending: { item, sessionId: 's-old' } }))
  render(<App repo={repo} />)
  const next = await shownItem(repo, item.id)
  expect(next.templateId).not.toBe(item.templateId)
  expect(screen.queryByText('What is the value of the 7 in 4,705?')).toBeNull()
  expect(await repo.responses()).toHaveLength(0)
})

test('when speech unavailable, speaker shows the unavailable message once and no crash', async () => {
  const repo = await launch({ settings: { ...mkProfile().settings, readAloud: 'button' } })
  const speaker = screen.getByRole('button', { name: 'Read aloud' })
  fireEvent.click(speaker)
  await screen.findByText('Read aloud isn’t available on this device.')
  fireEvent.click(speaker)
  fireEvent.click(speaker)
  await new Promise(r => setTimeout(r, 20))
  expect(screen.getAllByText('Read aloud isn’t available on this device.')).toHaveLength(1)
  // Still working: the question is on screen and can be answered.
  const item = await pendingItem(repo)
  answer(item, true)
  await shownItem(repo, item.id)
  expect((await repo.getProfile())!.settings.speechAvailable).toBe(false)
})

test('IDK records idk:true and moves on', async () => {
  const repo = await launch()
  const item = await pendingItem(repo)
  idk()
  const next = await shownItem(repo, item.id)
  const [r] = await repo.responses()
  expect(r).toMatchObject({ idk: true, given: null, correct: false, itemId: item.id, context: 'diagnostic' })
  expect(r.error).toBeUndefined()
  expect(next.id).not.toBe(item.id)
})

test('session ends at 25 questions', async () => {
  const repo = await launch()
  let item = await pendingItem(repo)
  for (let i = 0; i < 25; i++) {
    expect(screen.queryByText(/blocks today/)).toBeNull()
    answer(item, i % 2 === 0)
    if (i < 24) item = await shownItem(repo, item.id)
  }
  await screen.findByText('You built 25 blocks today.')
  expect(document.querySelector('[data-item-id]')).toBeNull()
  const rs = await repo.responses()
  expect(rs).toHaveLength(25)
  expect(new Set(rs.map(r => r.sessionId)).size).toBe(1)
  // The next question is already saved, so the next session starts exactly there.
  expect((await repo.getProfile())!.pending).not.toBeNull()
}, 30_000)

test('choices setting 2 renders 2 choices', async () => {
  const repo = await launch({ settings: { ...mkProfile().settings, choices: 2, speechAvailable: false } })
  let item = await pendingItem(repo)
  let seen = 0
  for (let i = 0; i < 25 && seen < 3; i++) {
    if (item.answer.kind === 'choice') {
      seen++
      // Spot-the-mistake items offer every worked line, whatever the setting.
      const expected = item.visual?.kind === 'worked' ? item.visual.lines.length : 2
      expect(item.choices).toHaveLength(expected)
      expect(document.querySelectorAll('[data-choice]')).toHaveLength(expected)
    }
    answer(item, true)
    item = await shownItem(repo, item.id)
  }
  expect(seen).toBeGreaterThan(0)
}, 30_000)

test('session end names only mastered skills', async () => {
  // Build history with the engine: answer place-value and type-spoken-numbers right, everything else "I don't know".
  const settings = { ...mkProfile().settings, speechAvailable: false }
  let state: EngineState = { responses: [], queue: [], flaggedTemplates: [], settings, now: 1_000 }
  const good = new Set(['type-spoken-numbers', 'place-value'])
  for (let i = 0; i < 40; i++) {
    const step = nextStep(state, 7)
    if (!step) break
    const { item } = step
    const right = good.has(item.skillId)
    const a = item.answer
    const given = a.kind === 'choice' ? a.choiceId : answerText(item)
    state = recordResponse(state, {
      id: `r${i}`, itemId: item.id, item, given: right ? given : null, idk: !right, correct: right, ms: 1500,
      at: 1_000 + i, sessionId: 'old', context: step.context,
    })
  }
  const st = skillStatuses(state)
  const mastered = SKILLS.filter(s => st.get(s.id) === 'mastered').map(s => s.name)
  const others = SKILLS.filter(s => st.get(s.id) !== 'mastered').map(s => s.name)
  expect(mastered.length).toBeGreaterThan(0)

  render(<App repo={await (async () => {
    const repo = await openDb(dbName())
    await repo.replaceAll(mkProfile({ settings }), state.responses)
    return repo
  })()} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Start' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Stop for today' }))
  await screen.findByText(/You built 0 blocks today/)
  const text = document.body.textContent ?? ''
  for (const n of mastered) expect(text).toContain(n)
  for (const n of others) expect(text).not.toContain(n)
})

test('first run: setup saves the name and a hashed PIN, then shows the start screen', async () => {
  const repo = await openDb(dbName())
  render(<App repo={repo} />)
  fireEvent.input(await screen.findByLabelText('Student’s first name'), { target: { value: 'Ana' } })
  fireEvent.input(screen.getByLabelText('Teacher PIN (4 digits)'), { target: { value: '1234' } })
  fireEvent.input(screen.getByLabelText('Type the PIN again'), { target: { value: '1243' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await screen.findByText('The two PINs don’t match.')
  expect(await repo.getProfile()).toBeNull()
  fireEvent.input(screen.getByLabelText('Type the PIN again'), { target: { value: '1234' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await screen.findByRole('button', { name: 'Start' })
  const p = (await repo.getProfile())!
  expect(p.name).toBe('Ana')
  expect(p.pinHash).toMatch(/^[0-9a-f]+:[0-9a-f]{64}$/)
  expect(p.pinHash).not.toContain('1234')
})

test('a pending item is shown exactly, never regenerated', async () => {
  const repo = await openDb(dbName())
  const item: Item = {
    id: 'place-value.symbolic:42', skillId: 'place-value', templateId: 'place-value.symbolic', seed: 42, format: 'symbolic',
    prompt: 'What is the value of the 7 in 4,705?', speak: 'What is the value of the 7 in 4,705?',
    answer: { kind: 'choice', choiceId: 'v700' }, choices: [{ id: 'v700', label: '700' }, { id: 'v70', label: '70', error: 'placeValue' }],
  }
  await repo.saveProfile(mkProfile({ pending: { item, sessionId: 's-old' } }))
  render(<App repo={repo} />)
  await screen.findByText('What is the value of the 7 in 4,705?')
  expect(document.querySelectorAll('[data-choice]')).toHaveLength(2)
  passAnswerGuard()
  fireEvent.click(choiceEl('v70'))
  await shownItem(repo, item.id)
  const [r] = await repo.responses()
  expect(r).toMatchObject({ itemId: item.id, given: 'v70', correct: false, error: 'placeValue' })
})

test('settings map to body classes', async () => {
  await launch({ settings: { ...mkProfile().settings, textSize: 'large', font: 'dyslexia', contrast: 'high', reducedMotion: true } })
  for (const c of ['text-large', 'font-dyslexia', 'contrast-high', 'reduced-motion']) expect(document.body.classList).toContain(c)
})

test('block text meets 4.5:1 on every strand color, solid and faded', () => {
  for (const s of STRANDS) {
    expect(contrastRatio(BLOCK_TEXT, s.color)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(BLOCK_TEXT, fadedColor(s.color))).toBeGreaterThanOrEqual(4.5)
  }
})

test('progress shows Can do and Learning now blocks with no percentages', async () => {
  const repo = await openDb(dbName())
  await repo.saveProfile(mkProfile({ learningNow: ['rounding'] }))
  render(<App repo={repo} />)
  fireEvent.click(await screen.findByRole('button', { name: 'My progress' }))
  await screen.findByRole('heading', { name: 'Can do' })
  screen.getByRole('heading', { name: 'Learning now' })
  screen.getByText('Rounding')
  expect(document.body.textContent).not.toMatch(FORBIDDEN)
  expect(document.body.textContent).not.toMatch(/not yet/i)
})

test('a failed save shows the retry message and retrying records exactly one response (R24)', async () => {
  const repo = await openDb(dbName())
  await repo.saveProfile(mkProfile({ settings: { ...mkProfile().settings, speechAvailable: false } }))
  let failNext = true
  const flaky: Repo = {
    ...repo,
    async commitAnswer(r, p) { if (failNext) { failNext = false; throw new Error('disk full') } return repo.commitAnswer(r, p) },
  }
  render(<App repo={flaky} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Start' }))
  const item = await shownItem(repo)
  idk()
  await screen.findByText('That answer didn’t save. Please answer again.')
  expect(await repo.responses()).toHaveLength(0)
  expect((await repo.getProfile())!.pending!.item.id).toBe(item.id)
  expect(document.querySelector('[data-item-id]')!.getAttribute('data-item-id')).toBe(item.id)
  idk()
  await shownItem(repo, item.id)
  const rs = await repo.responses()
  expect(rs).toHaveLength(1)
  expect(rs[0].itemId).toBe(item.id)
})

test('a pending speech item is replaced when this device has no voices (R25)', async () => {
  const repo = await openDb(dbName())
  const item: Item = {
    id: 'type-spoken-numbers.spokenToTyped:5', skillId: 'type-spoken-numbers', templateId: 'type-spoken-numbers.spokenToTyped', seed: 5,
    format: 'spokenToTyped', prompt: 'Type the number you hear.', speak: 'Type the number you hear. four hundred six.',
    answer: { kind: 'digits', value: '406' },
  }
  await repo.saveProfile(mkProfile({ settings: { ...mkProfile().settings, speechAvailable: true }, pending: { item, sessionId: 's1' } }))
  render(<App repo={repo} />)
  const next = await shownItem(repo, item.id)
  expect(next.format).not.toBe('spokenToTyped')
  expect(next.format).not.toBe('writtenToSpoken')
  const p = (await repo.getProfile())!
  expect(p.settings.speechAvailable).toBe(false)
  expect(await repo.responses()).toHaveLength(0)
})

describe('buildResponse fraction notes', () => {
  const simplifyItem: Item = {
    id: 'i', skillId: 'frac-simplify', format: 'symbolic', prompt: '', speak: '', seed: 1, templateId: 't',
    answer: { kind: 'fraction', value: { whole: 0, num: 3, den: 4 } },
  }
  test('a correct unreduced answer is noted', () => {
    const r = buildResponse(simplifyItem, 'diagnostic', '6/8', 1000, 1, 's', 'r1')
    expect(r.correct).toBe(true)
    expect(r.note).toBe('unsimplified')
  })
  test('lowest terms and wrong answers carry no note', () => {
    expect(buildResponse(simplifyItem, 'diagnostic', '3/4', 1000, 1, 's', 'r1').note).toBeUndefined()
    expect(buildResponse(simplifyItem, 'diagnostic', '1/2', 1000, 1, 's', 'r1').note).toBeUndefined()
  })
})

describe('Stage 1 backup after the upgrade (spec §10, Review Focus #1)', () => {
  const { backup, expectedBaselinePct } = fixture as unknown as { backup: ExportFile; expectedBaselinePct: Record<string, number | undefined> }

  test('pending Stage 1 item from the fixture is shown after upgrade with the same prompt, and answering it commits once', async () => {
    const repo = await openDb(dbName())
    const parsed = await parseImport(new Blob([JSON.stringify(backup)]))
    if (!parsed.ok) throw new Error(parsed.reason)
    await applyImport(repo, parsed.data, 'replace')
    const saved = backup.profile.pending!.item
    render(<App repo={repo} />)
    await screen.findByText(saved.prompt)
    expect(document.querySelector('[data-item-id]')?.getAttribute('data-item-id')).toBe(saved.id)
    expect((await pendingItem(repo))).toEqual(saved)
    answer(saved, true)
    const next = await shownItem(repo, saved.id)
    await new Promise(r => setTimeout(r, 50))
    const rs = await repo.responses()
    expect(rs).toHaveLength(backup.responses.length + 1)
    expect(rs.filter(r => r.itemId === saved.id && !backup.responses.some(b => b.id === r.id))).toHaveLength(1)
    expect(rs[rs.length - 1]).toMatchObject({ itemId: saved.id, item: saved, correct: true, context: 'diagnostic' })
    expect(next.id).not.toBe(saved.id)
    // The answer committed after the upgrade leaves the Stage 1 start-of-year figures as they were.
    const p = (await repo.getProfile())!
    expect(p.baselineAt).toBe(backup.profile.baselineAt)
    const stage1 = SKILLS.filter(s => s.strand === 'numberSense' || s.strand === 'wholeOps').map(s => s.id)
    expect(Object.keys(p.skillBaselineAt ?? {}).filter(id => stage1.includes(id))).toEqual([])
    const got = Object.fromEntries(Object.keys(expectedBaselinePct).map(k => [k, pctOf(baselineEvidence(p, rs, k))]))
    expect(got).toEqual(expectedBaselinePct)
  })

  test('the answer that first resolves a skill stores its skillBaselineAt with that answer', async () => {
    const start = Date.now() - 600_000
    const formats = ['symbolic', 'word', 'visual'] as const
    const seeded: Response[] = [0, 1, 2].map(i => {
      const item = generateItem('place-value', { seed: 900 + i, format: formats[i], choices: 4 })
      const a = item.answer
      return { id: `r000000${i}-seed`, itemId: item.id, item, given: a.kind === 'choice' ? a.choiceId : answerText(item), idk: false, correct: true, ms: 1500, at: start + i * 1000, sessionId: 'old', context: 'diagnostic' }
    })
    const item = generateItem('place-value', { seed: 950, format: 'symbolic', choices: 4 })
    const repo = await openDb(dbName())
    await repo.replaceAll(mkProfile({ settings: { ...mkProfile().settings, speechAvailable: false }, pending: { item, sessionId: 'old', context: 'diagnostic' } }), seeded)
    const before = (await repo.getProfile())!
    expect(skillStatuses(engineState(before, seeded, Date.now())).get('place-value')).not.toBe('mastered')
    render(<App repo={repo} />)
    await screen.findByText(item.prompt)
    answer(item, true)
    await shownItem(repo, item.id)
    const rs = await repo.responses()
    const mine = rs.find(r => r.itemId === item.id)!
    const p = (await repo.getProfile())!
    expect(skillStatuses(engineState(p, rs, mine.at)).get('place-value')).toBe('mastered')
    expect(p.skillBaselineAt).toEqual({ 'place-value': mine.at })
  })
})

describe('fraction pad (Review Focus #2)', () => {
  const plainFrac: Item = {
    id: 'frac-meaning.visual:7', skillId: 'frac-meaning', templateId: 'frac-meaning.visual', seed: 7, format: 'visual',
    prompt: 'What fraction of the bar is shaded?', speak: 'What fraction of the bar is shaded?',
    answer: { kind: 'fraction', value: { whole: 0, num: 3, den: 4 } },
  }
  const fracItem: Item = { ...plainFrac, visual: { kind: 'fractionBar', parts: 4, shaded: 3 } }

  async function launchWith(item: Item): Promise<Repo> {
    const repo = await openDb(dbName())
    await repo.saveProfile(mkProfile({ settings: { ...mkProfile().settings, speechAvailable: false }, pending: { item, sessionId: 's1' } }))
    render(<App repo={repo} />)
    await shownItem(repo)
    return repo
  }
  const done = (): HTMLButtonElement => screen.getByRole('button', { name: 'Done' }) as HTMLButtonElement
  const nextBox = (): boolean => fireEvent.click(screen.getByRole('button', { name: 'Next box' }))

  test('Done stays disabled for 3/ and 3/0', async () => {
    const repo = await launchWith(fracItem)
    expect(done().disabled).toBe(true)
    keys('3')
    expect(box('Top number').textContent).toContain('3')
    expect(done().disabled).toBe(true)
    nextBox()
    keys('0')
    expect(box('Bottom number').textContent).toContain('0')
    expect(done().disabled).toBe(true)
    passAnswerGuard()
    fireEvent.click(done())
    // An empty top over a filled bottom cannot be sent either.
    fireEvent.click(box('Top number'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    fireEvent.click(box('Bottom number'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    keys('4')
    expect(done().disabled).toBe(true)
    await new Promise(r => setTimeout(r, 50))
    expect(await repo.responses()).toHaveLength(0)
    fireEvent.click(box('Top number'))
    keys('3')
    expect(done().disabled).toBe(false)
  })

  test('typing 6 next-box 8 submits "6/8" and records correct with note', async () => {
    const repo = await launchWith(fracItem)
    passAnswerGuard()
    keys('6')
    nextBox()
    keys('8')
    fireEvent.click(done())
    await shownItem(repo, fracItem.id)
    const rs = await repo.responses()
    expect(rs).toHaveLength(1)
    expect(rs[0]).toMatchObject({ itemId: fracItem.id, given: '6/8', correct: true, note: 'unsimplified' })
  })

  test('a proper-fraction answer still shows the whole-number box, so the box gives nothing away (Ruling R13)', async () => {
    const repo = await launchWith(fracItem)
    expect(box('Whole number')).toBeTruthy()
    // The top box is selected first; the whole box stays empty and "3/4" is sent.
    passAnswerGuard()
    keys('3')
    nextBox()
    keys('4')
    fireEvent.click(done())
    await shownItem(repo, fracItem.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '3/4', correct: true })
  })

  test('a mixed-form item shows the whole-number box and submits "1 3/4"', async () => {
    const prompt = 'Write 7/4 as a mixed number.'
    const mixed: Item = { ...plainFrac, id: 'frac-mixed-improper.word:3', skillId: 'frac-mixed-improper', templateId: 'frac-mixed-improper.word',
      format: 'word', prompt, speak: speakMath(prompt), answer: { kind: 'fraction', value: { whole: 1, num: 3, den: 4 }, form: 'mixed' } }
    const repo = await launchWith(mixed)
    passAnswerGuard()
    fireEvent.click(box('Whole number'))
    keys('1')
    nextBox()
    keys('3')
    nextBox()
    keys('4')
    fireEvent.click(done())
    await shownItem(repo, mixed.id)
    const [r] = await repo.responses()
    expect(r).toMatchObject({ given: '1 3/4', correct: true })
    expect(r.note).toBeUndefined()
  })

  test('a "write as an improper fraction" item has no whole-number box (Rulings R12, R13)', async () => {
    const prompt = 'Write 2 1/4 as an improper fraction.'
    const improper: Item = { ...plainFrac, id: 'frac-mixed-improper.word:5', skillId: 'frac-mixed-improper', templateId: 'frac-mixed-improper.word',
      format: 'word', prompt, speak: speakMath(prompt), answer: { kind: 'fraction', value: { whole: 0, num: 9, den: 4 }, form: 'improper' } }
    const repo = await launchWith(improper)
    expect(screen.queryByRole('button', { name: /^Whole number/ })).toBeNull()
    passAnswerGuard()
    keys('9')
    nextBox()
    keys('4')
    fireEvent.click(done())
    await shownItem(repo, improper.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '9/4', correct: true })
  })

  test('double-tap on Done records one response', async () => {
    const repo = await launchWith(fracItem)
    typeFraction('3/4')
    passAnswerGuard()
    fireEvent.click(done())
    fireEvent.click(done())
    await shownItem(repo, fracItem.id)
    await new Promise(r => setTimeout(r, 50))
    const rs = await repo.responses()
    expect(rs).toHaveLength(1)
    expect(rs[0]).toMatchObject({ given: '3/4', correct: true })
  })

  test('student screen never shows "not simplified"', async () => {
    const repo = await launchWith(fracItem)
    const check = (): void => expect(document.body.textContent ?? '').not.toMatch(/simplified|correct|wrong|%/i)
    check()
    typeFraction('6/8')
    check()
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, fracItem.id)
    check()
    expect((await repo.responses())[0].note).toBe('unsimplified')
  })

  test('fraction prompt renders stacked, read-aloud says "three fourths"', () => {
    const prompt = 'Ana used 3/4 of a can of paint, then 1 1/2 more cans. How much paint did she use?'
    const item: Item = { ...plainFrac, prompt, speak: speakMath(prompt) }
    const spoken: string[] = []
    render(<Question item={item} settings={{ ...mkProfile().settings, readAloud: 'button' }} busy={false} tower={[]} speechUnavailable={false}
      saveError={false} onSpeak={t => spoken.push(t)} onAnswer={() => {}} onStop={() => {}} />)
    const fracs = [...document.querySelectorAll('[data-prompt] .frac')]
    expect([...document.querySelectorAll('[data-prompt] .sr-only')].map(s => s.textContent)).toEqual(['three fourths', 'one and a half'])
    expect(fracs[0].querySelector('.frac-num')!.textContent).toBe('3')
    expect(fracs[0].querySelector('.frac-den')!.textContent).toBe('4')
    expect(fracs[1].querySelector('.frac-whole')!.textContent).toBe('1')
    expect(document.querySelector('[data-prompt]')!.textContent).not.toContain('/')
    fireEvent.click(screen.getByRole('button', { name: 'Read aloud' }))
    expect(spoken[0]).toContain('three fourths')
    expect(spoken[0]).not.toContain('/')
  })

  test('screen readers hear a stacked fraction in words: the heading says "five and a half", not "512"', () => {
    const prompt = 'A board is 5 1/2 feet long. Cut off 3/4 of a foot. How long is it now?'
    render(<Question item={{ ...plainFrac, prompt, speak: speakMath(prompt) }} settings={mkProfile().settings} busy={false} tower={[]}
      speechUnavailable={false} saveError={false} onSpeak={() => {}} onAnswer={() => {}} onStop={() => {}} />)
    let name = ''
    const heading = screen.getByRole('heading', { level: 1, name: n => { name = n; return true } })
    expect(name).toContain('five and a half feet')
    expect(name).toContain('three fourths of a foot')
    expect(name).not.toMatch(/\d/)
    // The digits drawn on screen are hidden from screen readers; the spoken words are hidden from sight.
    for (const f of heading.querySelectorAll('.frac')) expect(f.getAttribute('aria-hidden')).toBe('true')
    expect([...heading.querySelectorAll('.sr-only')].map(s => s.textContent)).toEqual(['five and a half', 'three fourths'])
  })

  test('fraction pictures are drawn in currentColor and do not give the answer away', () => {
    const { container } = render(<div>
      <Visual v={{ kind: 'fractionBar', parts: 4, shaded: 3 }} />
      <Visual v={{ kind: 'fractionCircle', parts: 6, shaded: 7, circles: 2 }} />
      <Visual v={{ kind: 'fractionLine', max: 2, parts: 3, mark: 4 }} />
    </div>)
    const [bar, circle, line] = [...container.querySelectorAll('svg')]
    expect(bar.getAttribute('aria-label')).toBe('A bar split into equal parts, some shaded')
    expect(bar.querySelectorAll('[data-part]')).toHaveLength(4)
    expect(bar.querySelectorAll('[data-part="shaded"]')).toHaveLength(3)
    expect(circle.querySelectorAll('[data-part]')).toHaveLength(12)
    expect(circle.querySelectorAll('[data-part="shaded"]')).toHaveLength(7)
    expect(line.querySelectorAll('[data-tick]')).toHaveLength(7)
    for (const svg of [bar, circle, line]) {
      expect(svg.getAttribute('aria-label')).not.toMatch(/\d/)
      for (const el of svg.querySelectorAll('*')) {
        for (const attr of ['fill', 'stroke']) {
          const v = el.getAttribute(attr)
          if (v !== null) expect(['currentColor', 'none']).toContain(v)
        }
      }
    }
  })
})

describe('spot-the-mistake worked lines', () => {
  test('a 5-line item at the 4-choice setting shows five tappable lines and no plain line', async () => {
    const lines = ['1. 2 in the ten-thousands place = 20,000', '2. 8 in the thousands place = 8,000', '3. 0 in the hundreds place = 0', '4. 0 in the tens place = 0', '5. 9 in the ones place = 90']
    const item: Item = {
      id: 'place-value.spotMistake:5', skillId: 'place-value', templateId: 'place-value.spotMistake', seed: 5, format: 'spotMistake',
      prompt: 'Each line gives the value of one digit in 28,009. One line has a mistake. Which line is it?', speak: 'Which line is it?',
      answer: { kind: 'choice', choiceId: 'line5' },
      choices: lines.map((_, i) => ({ id: `line${i + 1}`, label: `Line ${i + 1}`, ...(i === 4 ? {} : { error: 'unknown' as const }) })),
      visual: { kind: 'worked', lines },
    }
    const repo = await openDb(dbName())
    await repo.saveProfile(mkProfile({ settings: { ...mkProfile().settings, choices: 4, speechAvailable: false }, pending: { item, sessionId: 's1' } }))
    render(<App repo={repo} />)
    await shownItem(repo)
    expect(document.querySelectorAll('ol.worked button[data-choice]')).toHaveLength(5)
    expect(document.querySelectorAll('ol.worked div.worked-line')).toHaveLength(0)
  })
})
