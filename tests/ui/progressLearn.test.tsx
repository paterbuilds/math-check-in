// @vitest-environment jsdom
import { vi } from 'vitest'
import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { App } from '../../src/ui/app'
import { openDb } from '../../src/storage/db'
import { dbName, mkProfile } from '../storage/helpers'

// Every skill has a lesson now (sqrt was the last), so these tests hide sqrt's to check a skill with none.
vi.mock('../../src/domain/learn', async orig => {
  const m = await orig<typeof import('../../src/domain/learn')>()
  return { ...m, LESSON_SKILLS: m.LESSON_SKILLS.filter(s => s !== 'sqrt') }
})

// Session S (ruling 2026-12-16): the student opens Learn from My progress, on Can do and Learning now blocks.

async function openProgress(over: Parameters<typeof mkProfile>[0]) {
  const repo = await openDb(dbName())
  await repo.saveProfile(mkProfile(over))
  render(<App repo={repo} />)
  fireEvent.click(await screen.findByRole('button', { name: 'My progress' }))
  await screen.findByRole('heading', { name: 'My progress' })
  return repo
}

test('a block whose skill has a lesson shows a Learn button; one without a lesson shows none', async () => {
  await openProgress({ learningNow: ['rounding', 'sqrt'], manualZones: { 'add-multidigit': 'canDo' } })
  screen.getByRole('button', { name: 'Learn Rounding' })
  screen.getByRole('button', { name: 'Learn Multi-digit addition' })
  expect(screen.queryByRole('button', { name: /^Learn Square/ })).toBeNull()
  expect(screen.getAllByRole('button', { name: /^Learn / })).toHaveLength(2)
})

test('Learn opens the whiteboard and Back returns to My progress, with nothing written to the profile', async () => {
  const repo = await openProgress({ learningNow: ['rounding'] })
  const before = JSON.stringify(await repo.getProfile())
  fireEvent.click(screen.getByRole('button', { name: 'Learn Rounding' }))
  await screen.findByRole('heading', { name: /^Learn: / })
  expect(document.querySelector('.whiteboard')).not.toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Next step' }))
  fireEvent.click(screen.getByRole('button', { name: 'Back to my progress' }))
  await screen.findByRole('heading', { name: 'My progress' })
  screen.getByRole('button', { name: 'Learn Rounding' })
  await waitFor(async () => expect(JSON.stringify(await repo.getProfile())).toBe(before))
  expect(await repo.responses()).toHaveLength(0)
})
