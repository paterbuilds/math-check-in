// @vitest-environment jsdom
import { answerText, parseFraction } from '../../src/domain/answers'
import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { ANSWER_GUARD_MS, App } from '../../src/ui/app'
import { Question } from '../../src/ui/student/Question'
import { Visual } from '../../src/ui/student/Visual'
import { renderDataVisual } from '../../src/ui/student/visuals/data'
import { renderGeometryVisual } from '../../src/ui/student/visuals/geometry'
import { decimalEntry, moneyEntry, percentEntry } from '../../src/ui/student/NumberPad'
import { Calculator } from '../../src/ui/student/Calculator'
import { hasSpokenSymbols, speakMath } from '../../src/domain/speakMath'
import { STAGE3_STRANDS } from '../helpers/speakSnapshot'
import { instantiate, templatesFor } from '../../src/domain/items/generator'
import { createRng } from '../../src/domain/rng'
import { fracValueEq } from '../../src/domain/fractions'
import { BLOCK_TEXT, contrastRatio, fadedColor } from '../../src/ui/blocks/Block'
import { openDb } from '../../src/storage/db'
import type { Profile, Repo } from '../../src/storage/db'
import { nextStep, recordResponse, skillStatuses } from '../../src/domain/engine/engine'
import type { EngineState } from '../../src/domain/engine/engine'
import { generateItem, registerAllTemplates } from '../../src/domain/items'
import { SKILLS, STRANDS } from '../../src/domain/skillmap'
import type { DataVisual, GeometryVisual, Item, Response, Shape2d } from '../../src/domain/types'
import { SHAPE2D_LABEL_KEYS } from '../../src/domain/types'
import { buildResponse, engineState } from '../../src/ui/student/session'
import { applyImport, parseImport } from '../../src/storage/exportImport'
import type { ExportFile } from '../../src/storage/exportImport'
import { baselineEvidence, pctOf } from '../../src/ui/teacher/view'
import fixture from '../fixtures/stage1-backup.json'
import fixture2 from '../fixtures/stage2-backup.json'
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
  if (a.kind === 'money') {
    typeMoney(right ? answerText(item).replace('$', '') : String((a.cents + 1) / 100))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    return
  }
  if (a.kind === 'time') {
    typeTime(String(a.hours), String(right ? a.minutes : (a.minutes + 1) % 60).padStart(2, '0'))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    return
  }
  const truth = answerText(item)
  if (a.kind === 'decimal') {
    const digits = truth.replace('%', '')
    typeMoney(right ? digits : digits === '1' ? '2' : '1')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    return
  }
  const typed = right ? truth : truth === '1' ? '2' : '1'
  for (const d of typed) fireEvent.click(screen.getByRole('button', { name: d === '−' ? 'Negative sign' : d }))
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

/** Types an amount on the money pad: digits and the decimal point key. */
function typeMoney(text: string): void {
  for (const ch of text) fireEvent.click(screen.getByRole('button', { name: ch === '.' ? 'Decimal point' : ch === '−' ? 'Negative sign' : ch }))
}

/** Types a time by tapping the hours box, then the minutes box. */
function typeTime(hours: string, minutes: string): void {
  fireEvent.click(box('Hours')); keys(hours)
  fireEvent.click(box('Minutes')); keys(minutes)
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

describe('Stage 2 backup after the Stage 3 upgrade (Stage 3 §11)', () => {
  test('Stage 2 fixture: pending item shown unchanged after import', async () => {
    const { backup } = fixture2 as unknown as { backup: ExportFile }
    const repo = await openDb(dbName())
    const parsed = await parseImport(new Blob([JSON.stringify(backup)]))
    if (!parsed.ok) throw new Error(parsed.reason)
    await applyImport(repo, parsed.data, 'replace')
    const saved = backup.profile.pending!.item
    render(<App repo={repo} />)
    await screen.findByText(saved.prompt)
    expect(document.querySelector('[data-item-id]')?.getAttribute('data-item-id')).toBe(saved.id)
    expect(await pendingItem(repo)).toEqual(saved)
    expect((await repo.getProfile())!.pending?.context).toBe(backup.profile.pending!.context) // a new session id is expected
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

  test('a mixed-form item starts on the whole-number box (Ruling R20)', async () => {
    const prompt = 'Write 7/4 as a mixed number.'
    const mixed: Item = { ...plainFrac, id: 'frac-mixed-improper.word:4', skillId: 'frac-mixed-improper', templateId: 'frac-mixed-improper.word',
      format: 'word', prompt, speak: speakMath(prompt), answer: { kind: 'fraction', value: { whole: 1, num: 3, den: 4 }, form: 'mixed' } }
    await launchWith(mixed)
    expect(box('Whole number').getAttribute('aria-pressed')).toBe('true')
    expect(box('Top number').getAttribute('aria-pressed')).toBe('false')
    keys('1')
    expect(box('Whole number').textContent).toContain('1')
  })

  test('a proper-fraction item starts on the top box (Ruling R20)', async () => {
    await launchWith(fracItem)
    expect(box('Top number').getAttribute('aria-pressed')).toBe('true')
    expect(box('Whole number').getAttribute('aria-pressed')).toBe('false')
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

describe('money pad and time entry (spec §8.2)', () => {
  const moneyItem: Item = {
    id: 'money-change.word:4', skillId: 'money-change', templateId: 'money-change.word', seed: 4, format: 'word',
    prompt: 'A lunch costs $7.50. You pay with $20.00. How much change should you get?', speak: 'How much change should you get?',
    answer: { kind: 'money', cents: 1250 },
  }
  const clockItem: Item = {
    id: 'time-read.visual:2', skillId: 'time-read', templateId: 'time-read.visual', seed: 2, format: 'visual',
    prompt: 'What time does the clock show?', speak: 'What time does the clock show?',
    answer: { kind: 'time', hours: 2, minutes: 45, mode: 'clock' }, visual: { kind: 'clock', hours: 2, minutes: 45 },
  }
  const durationItem: Item = {
    id: 'time-elapsed.word:6', skillId: 'time-elapsed', templateId: 'time-elapsed.word', seed: 6, format: 'word',
    prompt: 'A movie starts at 7:15 in the evening and ends at 8:45 in the evening. How long is the movie?', speak: 'How long is the movie?',
    answer: { kind: 'time', hours: 1, minutes: 30, mode: 'duration' },
  }

  async function launchWith(item: Item): Promise<Repo> {
    const repo = await openDb(dbName())
    await repo.saveProfile(mkProfile({ settings: { ...mkProfile().settings, speechAvailable: false }, pending: { item, sessionId: 's1' } }))
    render(<App repo={repo} />)
    await shownItem(repo)
    return repo
  }
  const done = (): HTMLButtonElement => screen.getByRole('button', { name: 'Done' }) as HTMLButtonElement
  const shownMoney = (): string => document.querySelector('[data-money-entry]')!.textContent ?? ''

  test('money pad has a fixed $ and submits the canonical amount', async () => {
    const repo = await launchWith(moneyItem)
    expect(shownMoney()).toBe('$')
    expect(done().disabled).toBe(true)
    passAnswerGuard()
    typeMoney('12.5')
    expect(shownMoney()).toBe('$12.5')
    fireEvent.click(done())
    await shownItem(repo, moneyItem.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '12.50', correct: true })
  })

  test('money pad refuses a third decimal digit and a second point', async () => {
    const repo = await launchWith(moneyItem)
    typeMoney('12.50')
    expect(shownMoney()).toBe('$12.50')
    typeMoney('5')
    expect(shownMoney()).toBe('$12.50')
    typeMoney('.')
    expect(shownMoney()).toBe('$12.50')
    fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    typeMoney('.')
    expect(shownMoney()).toBe('$12.')
    fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    typeMoney('.75')
    expect(shownMoney()).toBe('$.75')
    expect(done().disabled).toBe(false)
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, moneyItem.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '0.75', correct: false })
  })

  test('money pad: a lone point cannot be sent', async () => {
    await launchWith(moneyItem)
    typeMoney('.')
    expect(done().disabled).toBe(true)
  })

  test('12:60 is sent once, recorded not correct, and tagged unitConversion (Ruling R18)', async () => {
    const repo = await launchWith(clockItem)
    expect(done().disabled).toBe(true)
    typeTime('12', '60')
    expect(box('Hours').textContent).toContain('12')
    expect(box('Minutes').textContent).toContain('60')
    expect(done().disabled).toBe(false)
    passAnswerGuard()
    fireEvent.click(done())
    fireEvent.click(done())
    await shownItem(repo, clockItem.id)
    await new Promise(r => setTimeout(r, 50))
    const rs = await repo.responses()
    expect(rs).toHaveLength(1)
    expect(rs[0]).toMatchObject({ given: '12:60', correct: false, error: 'unitConversion' })
  })

  test('time entry keeps Done disabled for minutes of 100 or more, an hour out of range, and a half-filled entry', async () => {
    const repo = await launchWith(clockItem)
    const clear = (): void => { for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' })) }
    typeTime('2', '100')
    expect(box('Minutes').textContent).toContain('100')
    expect(done().disabled).toBe(true)
    passAnswerGuard()
    fireEvent.click(done())
    // 13:00 and 0:30 are not clock times; one minute digit or an empty hours box cannot be sent.
    fireEvent.click(box('Hours')); clear(); keys('13')
    fireEvent.click(box('Minutes')); clear(); keys('00')
    expect(done().disabled).toBe(true)
    fireEvent.click(box('Hours')); clear(); keys('0')
    fireEvent.click(box('Minutes')); clear(); keys('30')
    expect(done().disabled).toBe(true)
    fireEvent.click(box('Hours')); clear(); keys('2')
    fireEvent.click(box('Minutes')); clear(); keys('5')
    expect(done().disabled).toBe(true)
    fireEvent.click(box('Hours')); clear()
    fireEvent.click(box('Minutes')); keys('5')
    expect(done().disabled).toBe(true)
    await new Promise(r => setTimeout(r, 50))
    expect(await repo.responses()).toHaveLength(0)
    fireEvent.click(box('Hours')); keys('2')
    expect(done().disabled).toBe(false)
  })

  test('the empty clock minutes box shows a quiet "00" hint that is not part of the answer', async () => {
    await launchWith(clockItem)
    const value = (): HTMLElement => box('Minutes').querySelector('.time-box-value') as HTMLElement
    expect(value().getAttribute('data-placeholder')).toBe('00')
    expect(value().textContent).toBe('')
    expect(box('Hours').querySelector('.time-box-value')!.hasAttribute('data-placeholder')).toBe(false)
  })

  test('clock mode: "Next box" moves from hours to minutes and "2:45" is sent', async () => {
    const repo = await launchWith(clockItem)
    expect(box('Hours').getAttribute('aria-pressed')).toBe('true')
    passAnswerGuard()
    keys('2')
    fireEvent.click(screen.getByRole('button', { name: 'Next box' }))
    keys('45')
    fireEvent.click(done())
    await shownItem(repo, clockItem.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '2:45', correct: true })
  })

  test('duration mode shows hours and minutes boxes and sends "1h 30m"', async () => {
    const repo = await launchWith(durationItem)
    expect(document.querySelector('.time-entry')!.textContent).toMatch(/hours.*minutes/)
    expect(done().disabled).toBe(true)
    typeTime('1', '100')
    expect(done().disabled).toBe(true)
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    keys('30')
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, durationItem.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '1h 30m', correct: true })
  })

  test('duration mode: "1h 65m" is sent as typed and tagged unitConversion (Ruling R18)', async () => {
    const repo = await launchWith(durationItem)
    typeTime('1', '65')
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, durationItem.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '1h 65m', correct: false, error: 'unitConversion' })
  })

  test('duration mode: a blank box counts as 0 once the other box is filled', async () => {
    const repo = await launchWith({ ...durationItem, answer: { kind: 'time', hours: 0, minutes: 45, mode: 'duration' } })
    fireEvent.click(box('Minutes')); keys('45')
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, durationItem.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '0h 45m', correct: true })
  })

  test('Enter on a focused money pad key is left to the key: nothing is submitted', async () => {
    const repo = await launchWith(moneyItem)
    typeMoney('12.5')
    passAnswerGuard()
    const zero = screen.getByRole('button', { name: '0' })
    zero.focus()
    fireEvent.keyDown(zero, { key: 'Enter' })
    await new Promise(r => setTimeout(r, 50))
    expect(await repo.responses()).toHaveLength(0)
    expect(shownMoney()).toBe('$12.5')
  })

  test('Enter and Space on a focused time entry key are left to the key: no submit, no box change', async () => {
    const repo = await launchWith(durationItem)
    typeTime('1', '3')
    passAnswerGuard()
    const zero = screen.getByRole('button', { name: '0' })
    zero.focus()
    fireEvent.keyDown(zero, { key: 'Enter' })
    fireEvent.keyDown(zero, { key: ' ' })
    fireEvent.keyDown(done(), { key: ' ' })
    await new Promise(r => setTimeout(r, 50))
    expect(await repo.responses()).toHaveLength(0)
    expect(box('Minutes').getAttribute('aria-pressed')).toBe('true')
    expect(box('Minutes').textContent).toContain('3')
  })

  const decimalItem: Item = {
    id: 'dec-add-sub.symbolic:5', skillId: 'dec-add-sub', templateId: 'dec-add-sub.symbolic', seed: 5, format: 'symbolic',
    prompt: '0.2 + 0.3 = ?', speak: 'zero point two plus zero point three equals what?',
    answer: { kind: 'decimal', units: 5, places: 1 },
  }
  const percentItem: Item = {
    id: 'dec-frac-convert.symbolic:7', skillId: 'dec-frac-convert', templateId: 'dec-frac-convert.symbolic', seed: 7, format: 'symbolic',
    prompt: 'Write 0.125 as a percent.', speak: 'Write zero point one two five as a percent.',
    answer: { kind: 'decimal', units: 125, places: 1, percent: true },
  }
  const shownNumber = (): string => document.querySelector('[data-number-entry]')!.textContent ?? ''

  test('a decimal answer gets the shared pad with a point key, not the whole-number pad', async () => {
    await launchWith(decimalItem)
    expect(document.querySelector('.typed-input')).toBeNull()
    expect(screen.getByRole('button', { name: 'Decimal point' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: ',' })).toBeNull()
    expect(shownNumber()).toBe('')
    expect(document.querySelector('[data-money-entry]')).toBeNull()
  })

  test('decimal pad: no sign, refuses a 4th place and a second point; .5 then Done submits "0.5"', async () => {
    const repo = await launchWith(decimalItem)
    typeMoney('1.234')
    expect(shownNumber()).toBe('1.234')
    typeMoney('5')
    expect(shownNumber()).toBe('1.234')
    typeMoney('.')
    expect(shownNumber()).toBe('1.234')
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    expect(shownNumber()).toBe('')
    expect(done().disabled).toBe(true)
    typeMoney('.')
    expect(done().disabled).toBe(true)
    typeMoney('5')
    expect(shownNumber()).toBe('.5')
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, decimalItem.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '0.5', correct: true })
  })

  test('decimal pad takes typed keys from a keyboard too', async () => {
    const repo = await launchWith(decimalItem)
    const pad = document.querySelector('.number-pad') as HTMLElement
    for (const key of ['0', '.', '5', '0']) fireEvent.keyDown(pad, { key })
    expect(shownNumber()).toBe('0.50')
    fireEvent.keyDown(pad, { key: 'Backspace' })
    expect(shownNumber()).toBe('0.5')
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, decimalItem.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '0.5', correct: true })
  })

  test('percent pad: % after the number, 2 places at most; 12.5 submits "12.5%"', async () => {
    const repo = await launchWith(percentItem)
    expect(shownNumber()).toBe('%')
    expect(done().disabled).toBe(true)
    typeMoney('12.505')
    expect(shownNumber()).toBe('12.50%')
    fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    expect(shownNumber()).toBe('12.5%')
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, percentItem.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '12.5%', correct: true })
  })

  for (const [name, item, type] of [
    ['money pad', moneyItem, () => typeMoney('12.50')],
    ['decimal pad', decimalItem, () => typeMoney('0.5')],
    ['percent pad', percentItem, () => typeMoney('12.5')],
    ['clock entry', clockItem, () => typeTime('2', '45')],
    ['duration entry', durationItem, () => typeTime('1', '30')],
  ] as const) {
    test(`double-tap on Done records one response (${name})`, async () => {
      const repo = await launchWith(item)
      type()
      passAnswerGuard()
      fireEvent.click(done())
      fireEvent.click(done())
      await shownItem(repo, item.id)
      await new Promise(r => setTimeout(r, 50))
      const rs = await repo.responses()
      expect(rs).toHaveLength(1)
      expect(rs[0].correct).toBe(true)
    })
  }

  test('every new picture renders in high-contrast mode with no hard-coded colours', () => {
    document.body.classList.add('contrast-high')
    try {
      const pictures: [string, Item['visual']][] = [
        ['clock', { kind: 'clock', hours: 2, minutes: 45 }],
        ['inch ruler', { kind: 'ruler', unit: 'in', units: 6, ticksPerUnit: 8, mark: 21 }],
        ['cm ruler', { kind: 'ruler', unit: 'cm', units: 12, ticksPerUnit: 10, mark: 57 }],
        ['thermometer', { kind: 'gauge', label: 'Thermometer', min: 20, max: 80, step: 2, labelEvery: 10, value: 46, unit: '°F' }],
        ['gas gauge', { kind: 'gauge', label: 'Gas gauge', min: 0, max: 1, step: 1 / 8, labelEvery: 1 / 2, value: 3 / 8, unit: 'tank' }],
        ['unlabelled dial', { kind: 'gauge', label: 'Bathroom scale', min: 0, max: 300, step: 10, labelEvery: 50, value: 170, unit: '' }],
        ['measuring cup', { kind: 'measuringCup', cups: 3, ticksPerCup: 4, level: 9 }],
        ['money', { kind: 'money', bills: [2000, 500, 100], coins: [25, 10, 5, 1] }],
        ['hundred grid', { kind: 'grid100', shaded: 37 }],
        ['two hundred grids', { kind: 'grid100', shaded: 145, grids: 2 }],
        ['decimal line', { kind: 'decimalLine', min: { units: 23, places: 1 }, max: { units: 24, places: 1 }, ticks: 10, mark: 6 }],
        ['money percent bar', { kind: 'percentBar', parts: 10, shaded: 8, total: 150, money: true }],
        ['plain percent bar', { kind: 'percentBar', parts: 4, shaded: 3, total: 112, money: false }],
      ]
      for (const [name, v] of pictures) {
        const { container, unmount } = render(<Visual v={v!} />)
        const svg = container.querySelector('svg')
        expect(svg, name).not.toBeNull()
        expect(svg!.getAttribute('role'), name).toBe('img')
        const label = svg!.getAttribute('aria-label') ?? ''
        expect(label.length, name).toBeGreaterThan(0)
        // The label never gives the reading away: no numbers, no time, no amount.
        expect(label, name).not.toMatch(/\d|half|quarter|full|empty/i)
        expect(svg!.outerHTML, name).not.toMatch(/(fill|stroke)="#/)
        expect(svg!.outerHTML, name).not.toMatch(/style="[^"]*(#|rgb)/)
        for (const el of svg!.querySelectorAll('*')) {
          for (const attr of ['fill', 'stroke']) {
            const val = el.getAttribute(attr)
            if (val !== null) expect(['currentColor', 'none'], `${name} ${el.tagName} ${attr}`).toContain(val)
          }
        }
        unmount()
      }
    } finally {
      document.body.classList.remove('contrast-high')
    }
  })

  test('pictures draw what the item says', () => {
    const { container } = render(<div>
      <Visual v={{ kind: 'ruler', unit: 'in', units: 6, ticksPerUnit: 8, mark: 21 }} />
      <Visual v={{ kind: 'ruler', unit: 'cm', units: 12, ticksPerUnit: 10, mark: 57 }} />
      <Visual v={{ kind: 'gauge', label: 'Gas gauge', min: 0, max: 1, step: 1 / 8, labelEvery: 1 / 2, value: 3 / 8, unit: 'tank' }} />
      <Visual v={{ kind: 'gauge', label: 'Bathroom scale', min: 0, max: 300, step: 10, labelEvery: 50, value: 170, unit: '' }} />
      <Visual v={{ kind: 'gauge', label: 'Thermometer', min: 20, max: 80, step: 2, labelEvery: 10, value: 46, unit: '°F' }} />
      <Visual v={{ kind: 'measuringCup', cups: 3, ticksPerCup: 4, level: 9 }} />
      <Visual v={{ kind: 'money', bills: [2000, 500, 100], coins: [25, 10, 5, 1] }} />
      <Visual v={{ kind: 'clock', hours: 2, minutes: 45 }} />
    </div>)
    const [inch, cm, gas, bath, thermo, cup, money, clock] = [...container.querySelectorAll('svg')]
    const texts = (svg: Element): string[] => [...svg.querySelectorAll('text')].map(t => t.textContent ?? '')
    expect(inch.querySelectorAll('[data-tick]')).toHaveLength(49)
    expect(texts(inch)).toEqual(['0', '1', '2', '3', '4', '5', '6', 'inches'])
    expect(cm.querySelectorAll('[data-tick]')).toHaveLength(121)
    expect(texts(cm)).toContain('cm')
    expect(gas.querySelectorAll('[data-tick]')).toHaveLength(9)
    expect(texts(gas)).toEqual(expect.arrayContaining(['E', '1/2', 'F']))
    expect(texts(gas).join(' ')).not.toMatch(/tank/)
    // An unlabelled dial shows its numbers but no unit (units-choose asks for the unit).
    expect(texts(bath)).toEqual(expect.arrayContaining(['0', '50', '300']))
    expect(texts(bath).join(' ')).not.toMatch(/pound|lb|kg|gram/i)
    expect(texts(thermo)).toEqual(expect.arrayContaining(['°F', '20', '80']))
    expect(cup.querySelectorAll('[data-tick]')).toHaveLength(12)
    expect(texts(cup).join(' ')).not.toMatch(/\//)
    expect(money.querySelectorAll('[data-bill]')).toHaveLength(3)
    expect(money.querySelectorAll('[data-coin]')).toHaveLength(4)
    expect(texts(money)).toEqual(expect.arrayContaining(['$20', '$5', '$1', '25¢', '10¢', '5¢', '1¢']))
    expect(clock.querySelector('[data-hand="minute"]')!.getAttribute('transform')).toBe('rotate(270 100 100)')
    expect(clock.querySelector('[data-hand="hour"]')!.getAttribute('transform')).toBe('rotate(82.5 100 100)')
  })

  test('decimal pictures draw what the item says', () => {
    const { container } = render(<div>
      <Visual v={{ kind: 'grid100', shaded: 37 }} />
      <Visual v={{ kind: 'grid100', shaded: 145, grids: 2 }} />
      <Visual v={{ kind: 'decimalLine', min: { units: 23, places: 1 }, max: { units: 24, places: 1 }, ticks: 10, mark: 6 }} />
      <Visual v={{ kind: 'decimalLine', min: { units: 1249, places: 0 }, max: { units: 1250, places: 0 }, ticks: 10, mark: 3 }} />
    </div>)
    const [grid, grids, line, big] = [...container.querySelectorAll('svg')]
    const texts = (svg: Element): string[] => [...svg.querySelectorAll('text')].map(t => t.textContent ?? '')
    // Squares shade a column (one tenth) at a time: 37 is three full columns and 7 more squares.
    expect(grid.querySelectorAll('[data-cell]')).toHaveLength(100)
    expect(grid.querySelectorAll('[data-part="shaded"]')).toHaveLength(37)
    const shadedCols = [...grid.querySelectorAll('[data-part="shaded"]')].map(c => c.getAttribute('data-col'))
    expect(shadedCols.filter(c => c === '3')).toHaveLength(7)
    expect(shadedCols.filter(c => c === '4')).toHaveLength(0)
    expect(grids.querySelectorAll('[data-cell]')).toHaveLength(200)
    expect(grids.querySelectorAll('[data-part="shaded"]')).toHaveLength(145)
    // Only the ends are labelled; the marked tick never is.
    expect(line.querySelectorAll('[data-tick]')).toHaveLength(11)
    expect(texts(line)).toEqual(['2.3', '2.4'])
    expect(line.querySelector('[data-arrow]')!.getAttribute('data-arrow')).toBe('6')
    expect(texts(big)).toEqual(['1,249', '1,250'])
  })
})

describe('number pad entries (Stage 3 §8.2)', () => {
  test('canonical text, or null while the entry cannot be sent', () => {
    expect(moneyEntry('12.5')).toBe('12.50')
    expect(moneyEntry('.')).toBeNull()
    expect(decimalEntry('.5')).toBe('0.5')
    expect(decimalEntry('0.50')).toBe('0.5')
    expect(decimalEntry('007.250')).toBe('7.25')
    expect(decimalEntry('3.')).toBe('3')
    expect(decimalEntry('.')).toBeNull()
    expect(decimalEntry('')).toBeNull()
    expect(percentEntry('12.5')).toBe('12.5%')
    expect(percentEntry('.5')).toBe('0.5%')
    expect(percentEntry('')).toBeNull()
    expect(percentEntry('.')).toBeNull()
  })
})

test('the on-screen calculator keys are wired to calcStep and do not clash with the answer pad keys', () => {
  render(<Calculator />)
  const tap = (name: string): boolean => fireEvent.click(screen.getByRole('button', { name }))
  const shown = (): string => document.querySelector('[data-calc-display]')!.textContent ?? ''
  expect(screen.queryByRole('button', { name: '5' })).toBeNull()
  for (const k of ['Calculator 5', 'Calculator divide', 'Calculator 0', 'Calculator equals']) tap(k)
  expect(shown()).toBe('Can’t divide by 0')
  for (const k of ['Calculator 1', 'Calculator point', 'Calculator 2', 'Calculator times', 'Calculator 3', 'Calculator minus', 'Calculator 1', 'Calculator plus', 'Calculator 4', 'Calculator equals']) tap(k)
  expect(shown()).toBe('6.6')
  tap('Calculator clear')
  expect(shown()).toBe('0')
  for (const k of ['Calculator 2', 'Calculator minus', 'Calculator 9', 'Calculator equals']) tap(k)
  expect(shown()).toBe('−7')
})

describe('ratio and percent pictures (Stage 3 §8.4)', () => {
  const table: Item['visual'] = { kind: 'ratioTable', rows: [{ label: 'Cups of rice', values: [2, 8, null, 1200] }, { label: 'Cups of water', values: [3, 12, 30, 1800] }] }

  test('a ratio table is an HTML table: labelled rows, the blank shown as ? and read as "blank", no hard-coded colours', () => {
    document.body.classList.add('contrast-high')
    try {
      const { container } = render(<Visual v={table!} />)
      const t = container.querySelector('table')!
      expect(t).not.toBeNull()
      const rows = [...t.querySelectorAll('tr')]
      expect(rows).toHaveLength(2)
      expect(rows.map(r => r.querySelector('th[scope="row"]')!.textContent)).toEqual(['Cups of rice', 'Cups of water'])
      const cells = (r: Element): string[] => [...r.querySelectorAll('td')].map(c => c.textContent ?? '')
      // Screen readers get every known value, and "blank" (never the answer, 20) for the question mark.
      expect(cells(rows[0])).toEqual(['2', '8', '?blank', '1,200'])
      expect(cells(rows[1])).toEqual(['3', '12', '30', '1,800'])
      const blank = t.querySelector('[data-blank]')!
      expect(blank.querySelector('[aria-hidden="true"]')!.textContent).toBe('?')
      expect(blank.querySelector('.sr-only')!.textContent).toBe('blank')
      expect(t.outerHTML).not.toMatch(/20(?!0)/)
      expect(t.outerHTML).not.toMatch(/style=|#[0-9a-f]{3}|rgb/i)
    } finally {
      document.body.classList.remove('contrast-high')
    }
  })

  test('a ratio table has an accessible name (a screen-reader caption) that never contains the answer', () => {
    const { container } = render(<Visual v={table!} />)
    const caption = container.querySelector('table > caption')!
    expect(caption).not.toBeNull()
    expect(caption.textContent).toBe('Ratio table')
    expect(caption.classList.contains('sr-only')).toBe(true)
    expect(caption.textContent).not.toMatch(/\d/)
  })

  test('a percent bar draws 0% to 100% over 0 to the total, split and shaded as the item says, never labelling the answer', () => {
    const { container } = render(<div>
      <Visual v={{ kind: 'percentBar', parts: 10, shaded: 8, total: 150, money: true }} />
      <Visual v={{ kind: 'percentBar', parts: 4, shaded: 3, total: 112, money: false }} />
    </div>)
    const [money, plain] = [...container.querySelectorAll('svg')]
    const texts = (svg: Element): string[] => [...svg.querySelectorAll('text')].map(t => t.textContent ?? '')
    expect(texts(money)).toEqual(['0%', '80%', '100%', '$0', '$150.00'])
    expect(texts(plain)).toEqual(['0%', '75%', '100%', '0', '112'])
    // Each bar is split into its parts; the same parts are shaded in both bars.
    expect(money.querySelectorAll('[data-bar="percent"] [data-part]')).toHaveLength(10)
    expect(money.querySelectorAll('[data-bar="amount"] [data-part]')).toHaveLength(10)
    expect(money.querySelectorAll('[data-bar="percent"] [data-part="shaded"]')).toHaveLength(8)
    expect(money.querySelectorAll('[data-bar="amount"] [data-part="shaded"]')).toHaveLength(8)
    expect(plain.querySelectorAll('[data-bar="amount"] [data-part="shaded"]')).toHaveLength(3)
    // The answers (120 and 84) are nowhere in the picture.
    expect(money.outerHTML).not.toMatch(/>\$?120/)
    expect(plain.outerHTML).not.toMatch(/>84</)
  })

  test('the Calculator button shows on a pct-applications item and not on a pct-of-number item', () => {
    const show = (skillId: string): boolean => {
      const item = generateItem(skillId, { seed: 3, choices: 3 })
      const { unmount } = render(<Question item={item} settings={mkProfile().settings} busy={false} tower={[]} speechUnavailable={false}
        saveError={false} onSpeak={() => {}} onAnswer={() => {}} onStop={() => {}} />)
      const found = screen.queryByRole('button', { name: 'Calculator' }) !== null
      unmount()
      return found
    }
    expect(show('pct-applications')).toBe(true)
    expect(show('pct-change')).toBe(true)
    expect(show('pct-of-number')).toBe(false)
    expect(show('pct-find')).toBe(false)
  })
})

describe('powers, roots, signs and absolute value on screen (Stage 4 §8.3)', () => {
  const base: Item = {
    id: 'exp-evaluate.symbolic:1', skillId: 'exp-evaluate', templateId: 'exp-evaluate.symbolic', seed: 1, format: 'symbolic',
    prompt: 'What is 3⁴?', speak: speakMath('What is 3⁴?'), answer: { kind: 'number', value: 81 },
  }
  const show = (item: Item) => render(<Question item={item} settings={mkProfile().settings} busy={false} tower={[]} speechUnavailable={false}
    saveError={false} onSpeak={() => {}} onAnswer={() => {}} onStop={() => {}} />)

  test('a power is drawn as a superscript with normal digits; screen readers hear the words', () => {
    show({ ...base, prompt: 'Is 3⁴ more than 10⁻⁴?', speak: speakMath('Is 3⁴ more than 10⁻⁴?') })
    const heading = screen.getByRole('heading', { level: 1 })
    const sups = [...heading.querySelectorAll('sup.math-sup')]
    expect(sups.map(s => s.textContent)).toEqual(['4', '−4'])
    expect(sups[0].previousSibling?.textContent).toMatch(/3$/)
    expect(heading.innerHTML).toContain('3<sup class="math-sup">4</sup>')
    expect(heading.innerHTML).toContain('10<sup class="math-sup">−4</sup>')
    expect(heading.textContent).not.toMatch(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/)
    let name = ''
    screen.getByRole('heading', { level: 1, name: n => { name = n; return true } })
    expect(name).toBe('Is three to the fourth power more than ten to the negative fourth power?')
  })

  test('a root, an absolute value and a sign are read in words by screen readers', () => {
    const prompt = 'What is √49 + |−8|?'
    show({ ...base, prompt, speak: speakMath(prompt) })
    let name = ''
    const heading = screen.getByRole('heading', { level: 1, name: n => { name = n; return true } })
    expect(name).toBe('What is the square root of forty-nine plus the absolute value of negative eight?')
    expect(heading.querySelector('[aria-hidden="true"]')!.textContent).toBe(prompt)
  })

  test('a choice button and a worked line use the same drawing', () => {
    const choiceItem: Item = { ...base, answer: { kind: 'choice', choiceId: 'c1' },
      choices: [{ id: 'c1', label: '3 × 3 × 3 × 3' }, { id: 'c2', label: '2⁵' }] }
    const { unmount } = show(choiceItem)
    const button = document.querySelector('button[data-choice="c2"]')!
    expect(button.innerHTML).toContain('2<sup class="math-sup">5</sup>')
    expect(screen.getByRole('button', { name: 'two to the fifth power' })).toBe(button)
    unmount()
    const lines = ['1. Start: 10⁻² = 0.01', '2. Then: −3 + 5 = 2']
    render(<Visual v={{ kind: 'worked', lines }} />)
    const worked = [...document.querySelectorAll('.worked-text')]
    expect(worked[0].innerHTML).toContain('10<sup class="math-sup">−2</sup>')
    expect(worked[1].querySelector('.sr-only')!.textContent).toBe('Then: negative three plus five equals two')
  })

  test('Stage 1–3 prompts, choices and worked lines have none of these symbols, so they render as before', () => {
    for (const skill of SKILLS.filter(s => STAGE3_STRANDS.includes(s.strand))) {
      for (const tpl of templatesFor(skill.id)) for (let seed = 1; seed <= 40; seed++) {
        const item = instantiate(tpl, createRng(seed), seed, 4)
        const texts = [item.prompt, ...(item.choices ?? []).map(c => c.label), ...(item.visual?.kind === 'worked' ? item.visual.lines : [])]
        for (const t of texts) expect(hasSpokenSymbols(t), t).toBe(false)
      }
    }
  })
})

describe('the "−" key, number-line zero and thermometer (Stage 4 §8.2, §8.5)', () => {
  const signedWhole: Item = {
    id: 'neg-add.symbolic:3', skillId: 'neg-add', templateId: 'neg-add.symbolic', seed: 3, format: 'symbolic',
    prompt: 'What is −8 + 3?', speak: 'What is negative eight plus three?', answer: { kind: 'number', value: -5 }, signed: true,
  }
  const signedPositive: Item = {
    id: 'neg-add.symbolic:4', skillId: 'neg-add', templateId: 'neg-add.symbolic', seed: 4, format: 'symbolic',
    prompt: 'What is −3 + 10?', speak: 'What is negative three plus ten?', answer: { kind: 'number', value: 7 }, signed: true,
  }
  const signedMoney: Item = {
    id: 'neg-dec-add-sub.word:5', skillId: 'neg-dec-add-sub', templateId: 'neg-dec-add-sub.word', seed: 5, format: 'word',
    prompt: 'Your bank balance is $17.50. You pay a $60.00 bill. What is your balance now?',
    speak: 'Your bank balance is seventeen dollars and fifty cents. You pay a sixty dollar bill. What is your balance now?',
    answer: { kind: 'money', cents: 4250, negative: true }, signed: true,
  }
  const signedDecimal: Item = {
    id: 'neg-dec-add-sub.symbolic:6', skillId: 'neg-dec-add-sub', templateId: 'neg-dec-add-sub.symbolic', seed: 6, format: 'symbolic',
    prompt: 'What is 1.5 − 2.75?', speak: 'What is one point five minus two point seven five?',
    answer: { kind: 'decimal', units: 125, places: 2, negative: true }, signed: true,
  }
  const plainWhole: Item = {
    id: 'add-2d.symbolic:1', skillId: 'add-2d', templateId: 'add-2d.symbolic', seed: 1, format: 'symbolic',
    prompt: '23 + 45 = ?', speak: 'twenty-three plus forty-five equals what?', answer: { kind: 'number', value: 68 },
  }
  const plainMoney: Item = {
    id: 'money-change.word:4', skillId: 'money-change', templateId: 'money-change.word', seed: 4, format: 'word',
    prompt: 'A lunch costs $7.50. You pay with $20.00. How much change should you get?', speak: 'How much change should you get?',
    answer: { kind: 'money', cents: 1250 },
  }
  const plainDecimal: Item = {
    id: 'dec-add-sub.symbolic:5', skillId: 'dec-add-sub', templateId: 'dec-add-sub.symbolic', seed: 5, format: 'symbolic',
    prompt: '0.2 + 0.3 = ?', speak: 'zero point two plus zero point three equals what?', answer: { kind: 'decimal', units: 5, places: 1 },
  }

  async function launchWith(item: Item): Promise<Repo> {
    const repo = await openDb(dbName())
    await repo.saveProfile(mkProfile({ settings: { ...mkProfile().settings, speechAvailable: false }, pending: { item, sessionId: 's1' } }))
    render(<App repo={repo} />)
    await shownItem(repo)
    return repo
  }
  const done = (): HTMLButtonElement => screen.getByRole('button', { name: 'Done' }) as HTMLButtonElement
  const minus = (): HTMLElement => screen.getByRole('button', { name: 'Negative sign' })
  const input = (): HTMLInputElement => document.querySelector('.typed-input') as HTMLInputElement
  const shownNumber = (): string => document.querySelector('[data-number-entry]')!.textContent ?? ''
  const tap = (keys: string[]): void => { for (const k of keys) fireEvent.click(k === '−' ? minus() : screen.getByRole('button', { name: k === '.' ? 'Decimal point' : k })) }

  test('the key shows on every signed item, a positive answer too, and on no item outside Negatives', async () => {
    for (const item of [signedPositive, signedWhole, signedMoney, signedDecimal]) {
      const { unmount } = render(<Question item={item} settings={mkProfile().settings} busy={false} tower={[]} speechUnavailable={false}
        saveError={false} onSpeak={() => {}} onAnswer={() => {}} onStop={() => {}} />)
      expect(screen.getAllByRole('button', { name: 'Negative sign' }), item.id).toHaveLength(1)
      expect(minus().textContent).toBe('−')
      unmount()
    }
    for (const item of [plainWhole, plainMoney, plainDecimal]) {
      const { unmount } = render(<Question item={item} settings={mkProfile().settings} busy={false} tower={[]} speechUnavailable={false}
        saveError={false} onSpeak={() => {}} onAnswer={() => {}} onStop={() => {}} />)
      expect(screen.queryByRole('button', { name: 'Negative sign' }), item.id).toBeNull()
      expect(screen.queryByRole('button', { name: '−' }), item.id).toBeNull()
      unmount()
    }
  })

  test('whole-number pad: one key adds and takes away the sign, always first', async () => {
    await launchWith(signedPositive)
    tap(['−', '−'])
    expect(input().value).toBe('')
    tap(['−', '5', '−'])
    expect(input().value).toBe('5')
    tap(['−'])
    expect(input().value).toBe('−5')
    fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    tap(['1', '2', '−'])
    expect(input().value).toBe('−12')
  })

  test('whole-number pad: the physical - key toggles the sign; typed text keeps a sign only first', async () => {
    await launchWith(signedPositive)
    fireEvent.input(input(), { target: { value: '5' } })
    fireEvent.keyDown(input(), { key: '-' })
    expect(input().value).toBe('−5')
    fireEvent.keyDown(input(), { key: '-' })
    expect(input().value).toBe('5')
    fireEvent.input(input(), { target: { value: '5-3' } })
    expect(input().value).toBe('53')
    fireEvent.input(input(), { target: { value: '-12' } })
    expect(input().value).toBe('−12')
    fireEvent.input(input(), { target: { value: '−−12' } })
    expect(input().value).toBe('−12')
  })

  test('whole-number pad: a lone sign cannot be sent; "−5" is sent as "-5" and graded right', async () => {
    const repo = await launchWith(signedWhole)
    tap(['−'])
    expect(done().disabled).toBe(true)
    tap(['5'])
    expect(done().disabled).toBe(false)
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, signedWhole.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '-5', correct: true })
  })

  test('outside Negatives the whole-number pad still strips a typed "-"', async () => {
    await launchWith(plainWhole)
    fireEvent.input(input(), { target: { value: '-68' } })
    expect(input().value).toBe('68')
    fireEvent.keyDown(input(), { key: '-' })
    expect(input().value).toBe('68')
  })

  test('money pad: the sign shows before $, toggles, and "−42.50" is sent as "-42.50"', async () => {
    const repo = await launchWith(signedMoney)
    expect(shownNumber()).toBe('$')
    tap(['−', '−'])
    expect(shownNumber()).toBe('$')
    tap(['−', '5', '−'])
    expect(shownNumber()).toBe('$5')
    tap(['−'])
    expect(shownNumber()).toBe('−$5')
    fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    expect(shownNumber()).toBe('−$')
    expect(done().disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Delete last digit' }))
    expect(shownNumber()).toBe('$')
    tap(['−', '4', '2', '.', '5'])
    expect(shownNumber()).toBe('−$42.5')
    // Screen readers hear the sign as "negative".
    expect(document.querySelector('[data-number-entry] [aria-label="negative"]')!.textContent).toBe('−')
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, signedMoney.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '-42.50', correct: true })
  })

  test('number pad: the physical - key toggles the sign; "5" then "−" gives "−5"', async () => {
    const repo = await launchWith(signedDecimal)
    const pad = document.querySelector('.number-pad') as HTMLElement
    for (const key of ['1', '.', '2', '5']) fireEvent.keyDown(pad, { key })
    fireEvent.keyDown(pad, { key: '-' })
    expect(shownNumber()).toBe('−1.25')
    fireEvent.keyDown(pad, { key: '-' })
    expect(shownNumber()).toBe('1.25')
    fireEvent.keyDown(pad, { key: '-' })
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, signedDecimal.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '-1.25', correct: true })
  })

  for (const [name, item, keys] of [
    ['whole number', signedWhole, ['−', '5']],
    ['money', signedMoney, ['−', '4', '2', '.', '5']],
  ] as const) {
    test(`double-tap on Done records one response on a signed item (${name})`, async () => {
      const repo = await launchWith(item)
      tap([...keys])
      passAnswerGuard()
      fireEvent.click(done())
      fireEvent.click(done())
      await shownItem(repo, item.id)
      await new Promise(r => setTimeout(r, 50))
      const rs = await repo.responses()
      expect(rs).toHaveLength(1)
      expect(rs[0].correct).toBe(true)
    })
  }

  test('a number line through zero labels zero too, with "−" on negative labels; a line from 0 shows only its ends', () => {
    const { container } = render(<div>
      <Visual v={{ kind: 'numberLine', min: -10, max: 10, marks: [-4] }} />
      <Visual v={{ kind: 'numberLine', min: 0, max: 10, marks: [4] }} />
      <Visual v={{ kind: 'numberLine', min: -30, max: 20, marks: [-15, 5] }} />
    </div>)
    const [through, plain, two] = [...container.querySelectorAll('svg')]
    const texts = (svg: Element): string[] => [...svg.querySelectorAll('text')].map(t => t.textContent ?? '').sort()
    expect(texts(through)).toEqual(['0', '10', '−10'].sort())
    expect(texts(plain)).toEqual(['0', '10'])
    expect(plain.getAttribute('aria-label')).toBe('Number line with an arrow')
    expect(texts(two)).toEqual(['0', '20', '−30'].sort())
    expect(two.getAttribute('aria-label')).not.toMatch(/\d/)
  })

  test('a thermometer is a vertical scale in currentColor, readable in high contrast, and its label never gives the reading', () => {
    document.body.classList.add('contrast-high')
    try {
      for (const [unit, word] of [['F', 'Fahrenheit'], ['C', 'Celsius']] as const) {
        const { container, unmount } = render(<Visual v={{ kind: 'thermometer', unit, min: -20, max: 40, step: 2, labelEvery: 10, value: -14 }} />)
        const svg = container.querySelector('svg')!
        expect(svg.getAttribute('role')).toBe('img')
        const label = svg.getAttribute('aria-label') ?? ''
        expect(label).toMatch(/^Thermometer/)
        expect(label).toContain(word)
        expect(label).not.toMatch(/\d|−|-|minus|negative|below|above/i)
        expect(svg.outerHTML).not.toMatch(/(fill|stroke)="#/)
        expect(svg.outerHTML).not.toMatch(/style="[^"]*(#|rgb)/)
        for (const el of svg.querySelectorAll('*')) {
          for (const attr of ['fill', 'stroke']) {
            const val = el.getAttribute(attr)
            if (val !== null) expect(['currentColor', 'none'], `${el.tagName} ${attr}`).toContain(val)
          }
        }
        const texts = [...svg.querySelectorAll('text')].map(t => t.textContent ?? '')
        expect(texts).toEqual(expect.arrayContaining([`°${unit}`, '−20', '−10', '0', '10', '20', '30', '40']))
        // Every tick from −20 to 40 in steps of 2, and the reading is not written anywhere.
        expect(svg.querySelectorAll('[data-tick]')).toHaveLength(31)
        expect(texts).not.toContain('−14')
        // The liquid reaches the tick for −14 (tick 3).
        const tick = svg.querySelector('[data-tick="3"]')!
        expect(svg.querySelector('[data-level]')!.getAttribute('y')).toBe(tick.getAttribute('y1'))
        unmount()
      }
    } finally {
      document.body.classList.remove('contrast-high')
    }
  })
})

describe('thermometer size (Task 7 review)', () => {
  test('every generated thermometer fits a Chromebook screen: at 13rem (208 px) wide it is at most 460 px tall', () => {
    const tpl = templatesFor('neg-meaning').find(t => t.format === 'visual')!
    let seen = 0
    let tallest = 0
    for (let seed = 1; seed <= 600; seed++) {
      const item = instantiate(tpl, createRng(seed), seed, 4)
      if (item.visual?.kind !== 'thermometer') continue
      seen++
      const { container, unmount } = render(<Visual v={item.visual} />)
      const [, , w, h] = container.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number)
      tallest = Math.max(tallest, (h * 208) / w)
      // Ticks stay at least 8 px apart on screen.
      const ys = [...container.querySelectorAll('[data-tick]')].map(t => Number(t.getAttribute('y1')))
      expect(((ys[0] - ys[1]) * 208) / w, JSON.stringify(item.visual)).toBeGreaterThanOrEqual(8)
      unmount()
    }
    expect(seen).toBeGreaterThan(100)
    expect(tallest).toBeLessThanOrEqual(460)
  })
})

describe('scientific notation pad (Stage 4 §8.2: 6 places for small numbers)', () => {
  const smallSci: Item = {
    id: 'sci-notation.toStandard:9', skillId: 'sci-notation', templateId: 'sci-notation.toStandard', seed: 9, format: 'symbolic',
    prompt: 'Write 3.2 × 10⁻⁵ as a regular number.', speak: 'Write three point two times ten to the negative fifth power as a regular number.',
    answer: { kind: 'decimal', units: 32, places: 6 }, padPlaces: 6, expOperands: { mantissa: { units: 32, places: 1 }, exp: -5 },
  }
  const largeSci: Item = {
    id: 'sci-notation.toStandard:10', skillId: 'sci-notation', templateId: 'sci-notation.toStandard', seed: 10, format: 'symbolic',
    prompt: 'Write 4.5 × 10⁶ as a regular number.', speak: 'Write four point five times ten to the sixth power as a regular number.',
    answer: { kind: 'number', value: 4_500_000 }, expOperands: { mantissa: { units: 45, places: 1 }, exp: 6 },
  }
  async function launchWith(item: Item): Promise<Repo> {
    const repo = await openDb(dbName())
    await repo.saveProfile(mkProfile({ settings: { ...mkProfile().settings, speechAvailable: false }, pending: { item, sessionId: 's1' } }))
    render(<App repo={repo} />)
    await shownItem(repo)
    return repo
  }
  const done = (): HTMLButtonElement => screen.getByRole('button', { name: 'Done' }) as HTMLButtonElement
  const shownNumber = (): string => document.querySelector('[data-number-entry]')!.textContent ?? ''

  test('a small-number item opens the decimal pad with 6 places: a 7th is refused; 0.000032 submits and is right', async () => {
    const repo = await launchWith(smallSci)
    expect(document.querySelector('.typed-input')).toBeNull()
    typeMoney('0.000032')
    expect(shownNumber()).toBe('0.000032')
    typeMoney('5')
    expect(shownNumber()).toBe('0.000032')
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, smallSci.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '0.000032', correct: true })
  })

  test('a large-number item uses the whole-number pad; 4,500,000 is right', async () => {
    const repo = await launchWith(largeSci)
    const box = document.querySelector('.typed-input') as HTMLInputElement
    expect(box).not.toBeNull()
    fireEvent.input(box, { target: { value: '4,500,000' } })
    passAnswerGuard()
    fireEvent.click(done())
    await shownItem(repo, largeSci.id)
    expect((await repo.responses())[0]).toMatchObject({ given: '4,500,000', correct: true })
  })

  test('the prompt shows the power of ten as a superscript', async () => {
    await launchWith(smallSci)
    expect([...document.querySelectorAll('sup')].some(s => s.textContent === '−5')).toBe(true)
  })
})

describe('tile-square picture (Stage 4 §8.5, Task 11)', () => {
  const pictures: [string, Item['visual'], string, number][] = [
    ['square 3', { kind: 'tileSquare', side: 3 }, 'Square made of tiles', 9],
    ['square 7', { kind: 'tileSquare', side: 7 }, 'Square made of tiles', 49],
    ['square 10', { kind: 'tileSquare', side: 10 }, 'Square made of tiles', 100],
    // A cube shows its three visible faces, each side × side blocks.
    ['cube 2', { kind: 'tileSquare', side: 2, cube: true }, 'Cube made of blocks', 12],
    ['cube 5', { kind: 'tileSquare', side: 5, cube: true }, 'Cube made of blocks', 75],
  ]

  test('it draws in currentColor in high contrast, prints no numbers, and its label never gives the count', () => {
    document.body.classList.add('contrast-high')
    try {
      for (const [name, v, label, tiles] of pictures) {
        const { container, unmount } = render(<Visual v={v!} />)
        const svg = container.querySelector('svg')
        expect(svg, name).not.toBeNull()
        expect(svg!.getAttribute('role'), name).toBe('img')
        expect(svg!.getAttribute('aria-label'), name).toBe(label)
        expect(svg!.getAttribute('aria-label'), name).not.toMatch(/\d/)
        expect(svg!.outerHTML, name).not.toMatch(/#[0-9a-f]{3,8}\b|rgb|hsl/i)
        for (const el of svg!.querySelectorAll('*')) {
          for (const attr of ['fill', 'stroke']) {
            const val = el.getAttribute(attr)
            if (val !== null) expect(['currentColor', 'none'], `${name} ${el.tagName} ${attr}`).toContain(val)
          }
        }
        // No numbers or labels beyond the tiles: "7² = 7 × ?" must not be answered by the picture's text.
        expect(svg!.querySelectorAll('text'), name).toHaveLength(0)
        expect(svg!.textContent ?? '', name).toBe('')
        expect(svg!.querySelectorAll('[data-tile]'), name).toHaveLength(tiles)
        unmount()
      }
    } finally {
      document.body.classList.remove('contrast-high')
    }
  })

  test('every generated square and cube fits a Chromebook screen: at 15rem (240 px) wide it is at most 260 px tall', () => {
    const heights = new Map<string, number>()
    const measure = (v: NonNullable<Item['visual']>): number => {
      const { container, unmount } = render(<Visual v={v} />)
      const [, , w, h] = container.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number)
      unmount()
      return (h * 240) / w
    }
    let seen = 0
    for (const skill of ['exp-meaning', 'sqrt']) {
      const tpl = templatesFor(skill).find(t => t.format === 'visual')!
      for (let seed = 1; seed <= 200; seed++) {
        const item = instantiate(tpl, createRng(seed), seed, 4)
        if (item.visual?.kind !== 'tileSquare') continue
        seen++
        const key = `${item.visual.cube ? 'cube' : 'square'} ${item.visual.side}`
        if (!heights.has(key)) heights.set(key, measure(item.visual))
      }
    }
    expect(seen).toBeGreaterThan(200)
    // The largest of each kind (squares 3–10, cubes 2–5) is among those drawn.
    expect(heights.has('square 10')).toBe(true)
    expect(heights.has('cube 5')).toBe(true)
    for (const [key, h] of heights) expect(h, key).toBeLessThanOrEqual(260)
    // Tiles on the largest square stay big enough to see and count: at least 18 px each.
    const { container, unmount } = render(<Visual v={{ kind: 'tileSquare', side: 10 }} />)
    const [, , w] = container.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number)
    const tile = Number(container.querySelector('[data-tile]')!.getAttribute('width'))
    expect((tile * 240) / w).toBeGreaterThanOrEqual(18)
    unmount()
  })
})

describe('superscripts at extra-large text in the dyslexia font (Review Focus #5)', () => {
  test('a prompt with 10⁻⁴ and a choice with 3⁴ draw real superscripts', async () => {
    const item: Item = {
      id: 'sci-notation.compare:4', skillId: 'sci-notation', templateId: 'sci-notation.compare', seed: 4, format: 'symbolic',
      prompt: 'Which is more than 10⁻⁴?', speak: speakMath('Which is more than 10⁻⁴?'),
      answer: { kind: 'choice', choiceId: 'c1' }, choices: [{ id: 'c1', label: '3⁴' }, { id: 'c2', label: '10⁻⁵' }],
    }
    const repo = await openDb(dbName())
    await repo.saveProfile(mkProfile({
      settings: { ...mkProfile().settings, speechAvailable: false, textSize: 'xl', font: 'dyslexia' }, pending: { item, sessionId: 's1' },
    }))
    render(<App repo={repo} />)
    await shownItem(repo)
    await waitFor(() => { for (const c of ['text-xl', 'font-dyslexia']) expect(document.body.classList).toContain(c) })
    const heading = screen.getByRole('heading', { level: 1 })
    expect([...heading.querySelectorAll('sup.math-sup')].map(s => s.textContent)).toEqual(['−4'])
    expect(heading.innerHTML).toContain('10<sup class="math-sup">−4</sup>')
    const button = document.querySelector('button[data-choice="c1"]')!
    expect(button.innerHTML).toContain('3<sup class="math-sup">4</sup>')
    expect(screen.getByRole('button', { name: 'three to the fourth power' })).toBe(button)
  })
})

describe('Stage 5 pictures go through their strand files (F3)', () => {
  const data: DataVisual[] = [
    { kind: 'dataTable', title: 'Bills', columns: ['Bill', 'Jan'], rows: [['Rent', '$1,200']] },
    { kind: 'barGraph', title: 'Hours worked', valueLabel: 'Hours', categories: ['Mon', 'Tue'], values: [15, 25], max: 30, step: 10 },
    { kind: 'barGraph', title: 'Hours worked', valueLabel: 'Hours', categories: ['Mon', 'Tue'], values: [15, 25], max: 30, step: 10, horizontal: true },
    { kind: 'lineGraph', title: 'Sales', valueLabel: 'Cars', categories: ['Week 1', 'Week 2'], series: [{ label: 'Lot A', values: [4, 6] }], min: 0, max: 8, step: 2 },
    { kind: 'pieChart', title: 'Budget', slices: [{ label: 'Food', percent: 25 }, { label: 'Rent', percent: 75 }] },
    { kind: 'pieChart', title: 'Budget', slices: [{ label: 'Food', percent: 25 }, { label: 'Rent', percent: 75 }], show: 'fraction' },
    { kind: 'dotPlot', label: 'Shifts per week', min: 0, max: 5, values: [1, 1, 3] },
  ]
  const geometry: GeometryVisual[] = [
    ...(Object.keys(SHAPE2D_LABEL_KEYS) as Shape2d[])
      .map(shape => ({ kind: 'shape2d' as const, shape, labels: { width: '12 ft', a: '3 m' } })),
    { kind: 'circle', show: 'radius', label: '7 in' },
    { kind: 'circle', show: 'diameter', label: '10 cm', part: 'half' },
    ...(['box', 'cylinder', 'cone', 'pyramid', 'sphere'] as const).map(solid => ({ kind: 'solid' as const, solid, labels: { height: '4 ft' } })),
    { kind: 'unitGrid', cols: 4, rows: 3 },
    { kind: 'unitGrid', cols: 4, rows: 3, layers: 2 },
  ]
  const html = (el: preact.JSX.Element): string => { const { container, unmount } = render(el); const s = container.innerHTML; unmount(); return s }

  for (const [v, draw] of [...data.map(v => [v, () => renderDataVisual(v)] as const), ...geometry.map(v => [v, () => renderGeometryVisual(v)] as const)]) {
    it(`draws ${v.kind} ${JSON.stringify(v).slice(0, 60)} with a digit-free label`, () => {
      expect(html(<Visual v={v} />)).toBe(html(draw()))
      const { container, unmount } = render(<Visual v={v} />)
      const fig = container.querySelector('figure')
      expect(fig).not.toBeNull()
      expect(fig!.getAttribute('role')).toBe('img')
      const label = fig!.getAttribute('aria-label') ?? ''
      expect(label.length).toBeGreaterThan(0)
      expect(label).not.toMatch(/\d|half|quarter/i)
      unmount()
    })
  }
})

describe('shape label keys (F3 fix round 1)', () => {
  it('lists label keys for every Shape2d', () => {
    const all: Record<Shape2d, true> = { rectangle: true, square: true, triangle: true, rightTriangle: true, parallelogram: true, trapezoid: true, lShape: true, houseShape: true, rectangleWithHole: true }
    expect(Object.keys(SHAPE2D_LABEL_KEYS).sort()).toEqual(Object.keys(all).sort())
    for (const keys of Object.values(SHAPE2D_LABEL_KEYS)) expect(keys.length).toBeGreaterThan(0)
  })
})
