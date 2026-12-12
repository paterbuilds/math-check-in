// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact'
import { afterEach, expect, test, vi } from 'vitest'
import { App } from '../../src/ui/app'
import { hashPin, openDb } from '../../src/storage/db'
import type { Profile, Repo } from '../../src/storage/db'
import { generateItem, registerAllTemplates } from '../../src/domain/items'
import { nextStep } from '../../src/domain/engine/engine'
import { seedFor, engineState } from '../../src/ui/student/session'
import { SKILLS, STRANDS } from '../../src/domain/skillmap'
import { answerText } from '../../src/domain/answers'
import type { Format } from '../../src/domain/types'
import { dbName, mkProfile } from '../storage/helpers'

registerAllTemplates()

const PIN = '1234'
const settings = { ...mkProfile().settings, speechAvailable: false }

async function open(over: Partial<Profile> = {}): Promise<Repo> {
  const repo = await openDb(dbName())
  await repo.replaceAll(mkProfile({ pinHash: await hashPin(PIN), settings, ...over }), [])
  render(<App repo={repo} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Teacher' }))
  fireEvent.input(await screen.findByLabelText('Teacher PIN'), { target: { value: PIN } })
  fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
  await screen.findByRole('navigation', { name: 'Teacher' })
  return repo
}

const tab = (name: string) => fireEvent.click(within(screen.getByRole('navigation', { name: 'Teacher' })).getByRole('button', { name }))
const choose = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const shown = () => document.querySelector('[data-item-id]')!.getAttribute('data-item-id')!
const templateShown = () => document.querySelector('[data-template-id]')!.getAttribute('data-template-id')!

/** Previews the skill and format the engine would serve first, so the template is one a student can be given. */
function previewFirstStepSkill(p: Profile): { skillId: string; format: string; rungId?: string } {
  const step = nextStep(engineState(p, [], Date.now()), seedFor(p.studentId))!
  const skill = SKILLS.find(s => s.id === step.item.skillId)!
  fireEvent.change(screen.getByLabelText('Strand'), { target: { value: skill.strand } })
  choose('Skill', skill.id)
  if (step.item.rungId) choose('Rung', step.item.rungId)
  choose('Format', step.item.format)
  return { skillId: skill.id, format: step.item.format, rungId: step.item.rungId }
}

function servedTemplates(p: Profile, n: number): Set<string> {
  const out = new Set<string>()
  for (let s = 1; s <= n; s++) out.add(nextStep(engineState(p, [], Date.now()), s)!.item.templateId)
  return out
}

async function flagShown(note: string): Promise<string> {
  const t = templateShown()
  fireEvent.click(screen.getByRole('button', { name: 'Flag' }))
  fireEvent.input(screen.getByLabelText('What is wrong with this question?'), { target: { value: note } })
  fireEvent.click(screen.getByRole('button', { name: 'Save flag' }))
  await screen.findByText('This template is flagged.')
  return t
}

afterEach(() => cleanup())

test('preview answers do not add responses', async () => {
  const repo = await open()
  tab('Preview')
  const before = JSON.stringify(await repo.getProfile())
  const id = shown()
  const choice = document.querySelector('[data-choice]') as HTMLElement | null
  if (choice) fireEvent.click(choice)
  else {
    for (const d of '7') fireEvent.click(screen.getByRole('button', { name: d }))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
  }
  await waitFor(() => expect(screen.getByLabelText('Teacher feedback').textContent).toMatch(/Correct answer: .+/))
  expect(screen.getByLabelText('Teacher feedback').textContent).toMatch(/correct\.|Error type: \w+/)
  expect(shown()).toBe(id)
  expect(await repo.responses()).toEqual([])
  expect(JSON.stringify(await repo.getProfile())).toBe(before)
  expect(screen.queryByRole('button', { name: 'I don’t know this yet' })).toBeNull()
  // New numbers gives another question and clears the feedback.
  fireEvent.click(screen.getByRole('button', { name: 'New numbers' }))
  await waitFor(() => expect(shown()).not.toBe(id))
  expect(await repo.responses()).toEqual([])
})

test('flagging excludes that template from nextItem', async () => {
  const p = mkProfile({ pinHash: await hashPin(PIN), settings })
  const repo = await open()
  tab('Preview')
  previewFirstStepSkill(p)
  const t = await flagShown('Numbers look odd')
  const saved = (await repo.getProfile())!
  expect(saved.flags.map(f => f.templateId)).toEqual([t])
  expect(saved.flags[0].note).toBe('Numbers look odd')
  expect(servedTemplates(p, 300).has(t)).toBe(true)
  expect(servedTemplates(saved, 300).has(t)).toBe(false)
})

test('unflag restores it', async () => {
  const p = mkProfile({ pinHash: await hashPin(PIN), settings })
  const repo = await open()
  tab('Preview')
  previewFirstStepSkill(p)
  const t = await flagShown('Bad')
  tab('Flags')
  const row = document.querySelector(`[data-template="${t}"]`) as HTMLElement
  fireEvent.click(within(row).getByRole('button', { name: 'Unflag' }))
  await waitFor(async () => expect((await repo.getProfile())!.flags).toEqual([]))
  expect(servedTemplates((await repo.getProfile())!, 300).has(t)).toBe(true)
  await screen.findByText(/No questions are flagged/)
})

test('export flags downloads JSON containing the note and sample prompt', async () => {
  const p = mkProfile({ pinHash: await hashPin(PIN), settings })
  await open()
  tab('Preview')
  previewFirstStepSkill(p)
  const prompt = document.querySelector('[data-prompt]')!.textContent!
  await flagShown('Typo in the stem')
  tab('Flags')
  let blob: Blob | undefined
  Object.assign(URL, { createObjectURL: (b: Blob) => { blob = b; return 'blob:x' }, revokeObjectURL: () => {} })
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  fireEvent.click(screen.getByRole('button', { name: 'Export flags' }))
  expect(click).toHaveBeenCalledOnce()
  const text = await new Promise<string>(res => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(blob!) })
  const json = JSON.parse(text)
  expect(json[0].note).toBe('Typo in the stem')
  expect(json[0].samplePrompt).toBe(prompt)
  expect(json[0].sampleItem.prompt).toBe(prompt)
  click.mockRestore()
})

test('preview and flags are not reachable before the PIN', async () => {
  const repo = await openDb(dbName())
  await repo.replaceAll(mkProfile({ pinHash: await hashPin(PIN), settings }), [])
  render(<App repo={repo} />)
  await screen.findByRole('button', { name: 'Start' })
  expect(screen.queryByRole('button', { name: 'Preview' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Flags' })).toBeNull()
})

test('flagging the saved question in teacher mode replaces it when the teacher leaves (R33)', async () => {
  const p = mkProfile({ pinHash: await hashPin(PIN), settings })
  const step = nextStep(engineState(p, [], Date.now()), seedFor(p.studentId))!
  // The same question the preview shows first for that skill and format (seed 1).
  const item = generateItem(step.item.skillId, { seed: 1, choices: settings.choices, format: step.item.format, ...(step.item.rungId ? { rungId: step.item.rungId } : {}) })
  const repo = await openDb(dbName())
  await repo.replaceAll(mkProfile({ pinHash: await hashPin(PIN), settings, pending: { item, sessionId: 's1', context: 'diagnostic' } }), [])
  render(<App repo={repo} />)
  // The app resumes on the saved question; the student stops, and the teacher opens teacher mode.
  await waitFor(() => expect(shown()).toBe(item.id))
  fireEvent.click(screen.getByRole('button', { name: 'Stop for today' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Done for today' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Teacher' }))
  fireEvent.input(await screen.findByLabelText('Teacher PIN'), { target: { value: PIN } })
  fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
  await screen.findByRole('navigation', { name: 'Teacher' })
  tab('Preview')
  previewFirstStepSkill(p)
  expect(await flagShown('Wrong numbers')).toBe(item.templateId)
  fireEvent.click(screen.getByRole('button', { name: 'Leave teacher mode' }))
  await screen.findByRole('button', { name: 'Start' })
  await waitFor(async () => expect((await repo.getProfile())!.pending!.item.templateId).not.toBe(item.templateId))
  fireEvent.click(screen.getByRole('button', { name: 'Start' }))
  await waitFor(() => expect(document.querySelector('[data-item-id]')).not.toBeNull())
  expect(shown()).toBe((await repo.getProfile())!.pending!.item.id)
  expect(shown()).not.toBe(item.id)
  expect(await repo.responses()).toEqual([])
})

test('Read aloud in the preview reads the question, or says it is unavailable', async () => {
  const speakSpy = vi.fn()
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: { getVoices: () => [{}], cancel: vi.fn(), speak: speakSpy, addEventListener: () => {}, removeEventListener: () => {} },
  })
  ;(globalThis as Record<string, unknown>).SpeechSynthesisUtterance = class { rate = 1; text: string; constructor(text: string) { this.text = text } }
  try {
    await open({ settings: { ...settings, readAloud: 'button' } })
    tab('Preview')
    fireEvent.click(screen.getByRole('button', { name: 'Read aloud' }))
    await waitFor(() => expect(speakSpy).toHaveBeenCalledOnce())
    expect((speakSpy.mock.calls[0][0] as { text: string }).text).toContain(document.querySelector('[data-prompt]')!.textContent!.slice(0, 10))
  } finally {
    delete (window as unknown as Record<string, unknown>).speechSynthesis
    delete (globalThis as Record<string, unknown>).SpeechSynthesisUtterance
  }
  fireEvent.click(screen.getByRole('button', { name: 'Read aloud' }))
  await screen.findByText('Read aloud isn’t available on this device.')
})

test('preview shows the correct answer as "1 3/4"', async () => {
  // The first preview seed whose answer is 1 3/4, on a mixed-number skill.
  let found: { skillId: string; format: Format; seed: number } | undefined
  for (const skillId of ['frac-add-sub-mixed', 'frac-mixed-improper']) {
    for (const format of SKILLS.find(s => s.id === skillId)!.formats) {
      for (let seed = 1; seed <= 200 && !found; seed++) {
        try {
          const item = generateItem(skillId, { seed, choices: settings.choices, format })
          if (item.answer.kind === 'fraction' && answerText(item) === '1 3/4') found = { skillId, format, seed }
        } catch { break }
      }
    }
  }
  expect(found).toBeDefined()
  await open()
  tab('Preview')
  choose('Strand', 'fractions')
  choose('Skill', found!.skillId)
  choose('Format', found!.format)
  for (let s = 1; s < found!.seed; s++) fireEvent.click(screen.getByRole('button', { name: 'New numbers' }))
  const feedback = screen.getByLabelText('Teacher feedback')
  expect(feedback.textContent).toContain('Correct answer: 1 3/4')
  // The teacher can enter that answer on the fraction pad, and it is accepted.
  const tap = (name: string | RegExp): boolean => fireEvent.click(screen.getByRole('button', { name }))
  tap(/^Whole number/); tap('1')
  tap(/^Top number/); tap('3')
  tap(/^Bottom number/); tap('4')
  tap('Done')
  await waitFor(() => expect(feedback.textContent).toContain('That answer is correct.'))
})

test('preview opens with strands that have no skills yet, and offers only strands with measurable skills (Stage 5 §13.1)', async () => {
  // Stage 5's Geometry and Data strands start with no skills; each part fills its own. Neither may crash the preview.
  expect(STRANDS).toHaveLength(10)
  const withSkills = STRANDS.filter(st => SKILLS.some(s => s.strand === st.id && !s.teacherCheckOnly))
  await open()
  tab('Preview')
  const options = [...(screen.getByLabelText('Strand') as HTMLSelectElement).options].map(o => o.textContent)
  expect(options).toEqual(withSkills.map(st => st.name))
  expect((screen.getByLabelText('Strand') as HTMLSelectElement).value).toBe(withSkills[0].id)
  expect(document.querySelector('[data-item-id]')).not.toBeNull()
})
