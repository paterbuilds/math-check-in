import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/** Reads the stored profile and response count straight from IndexedDB. */
const stored = (page: Page): Promise<{ profile: unknown; count: number }> => page.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open('ged-math-diagnostic')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const tx = open.result.transaction(['profile', 'responses'])
    const p = tx.objectStore('profile').get('profile')
    const c = tx.objectStore('responses').count()
    tx.oncomplete = () => { resolve({ profile: p.result, count: c.result }); open.result.close() }
    tx.onerror = () => reject(tx.error)
  }
}))

/** Empties this Chromebook's data (both stores and localStorage). */
const clearStorage = (page: Page): Promise<void> => page.evaluate(() => new Promise<void>((resolve, reject) => {
  localStorage.clear()
  const open = indexedDB.open('ged-math-diagnostic')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const tx = open.result.transaction(['profile', 'responses'], 'readwrite')
    tx.objectStore('profile').clear()
    tx.objectStore('responses').clear()
    tx.oncomplete = () => { open.result.close(); resolve() }
    tx.onerror = () => reject(tx.error)
  }
}))

const question = (page: Page) => page.locator('[data-item-id][data-busy="false"]')

async function answerOne(page: Page): Promise<void> {
  const q = question(page)
  await expect(q).toBeVisible()
  const id = await q.getAttribute('data-item-id')
  // Ruling R32: answers within 400 ms of a question appearing are ignored as double-taps; read first, like a student.
  await page.waitForTimeout(450)
  const choices = page.locator('[data-choice]')
  if (await choices.count()) await choices.first().click()
  else {
    await page.getByRole('button', { name: '1', exact: true }).click()
    await page.getByRole('button', { name: 'Done' }).click()
  }
  await expect(question(page)).not.toHaveAttribute('data-item-id', id!)
}

async function toTeacher(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Stop for today' }).click()
  await page.getByRole('button', { name: 'Done for today' }).click()
  await page.getByRole('button', { name: 'Teacher' }).click()
  await page.getByLabel('Teacher PIN').fill('1234')
  await page.getByRole('button', { name: 'Unlock' }).click()
  await expect(page.getByRole('navigation', { name: 'Teacher' })).toBeVisible()
}

test('export, clear storage, import: the profile is identical', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  for (let i = 0; i < 5; i++) await answerOne(page)
  await toTeacher(page)

  // Some teacher data: a tagged note and a skill moved to Learning now.
  const nav = page.getByRole('navigation', { name: 'Teacher' })
  await nav.getByRole('button', { name: 'Notes' }).click()
  await page.getByLabel('New note').fill('Uses fingers for 7s')
  await page.getByRole('group', { name: 'Tag skills' }).getByLabel('Multiplication facts').check()
  await page.getByRole('button', { name: 'Add note' }).click()
  await expect(page.getByText('Uses fingers for 7s')).toBeVisible()
  await nav.getByRole('button', { name: 'Profile' }).click()
  const ready = page.getByRole('button', { name: /^Move .* to Learning now$/ }).first()
  await ready.click()
  const profileText = await page.locator('main.teacher').innerText()

  await nav.getByRole('button', { name: 'Export' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup' }).click()
  const file = await download
  await expect(page.getByText(/Backup downloaded/)).toBeVisible()
  expect(file.suggestedFilename()).toMatch(/^math-check-in-Sam-\d{4}-\d\d-\d\d\.json$/)
  expect(((await stored(page)).profile as { lastExportAt: number | null }).lastExportAt).not.toBeNull()

  await clearStorage(page)
  await page.reload()
  await page.getByRole('button', { name: 'Restore from a backup' }).click()
  await page.getByLabel('Backup file').setInputFiles((await file.path())!)
  // The downloaded file's contents, read back through the file input.
  const backup = JSON.parse(await page.getByLabel('Backup file').evaluate((el: HTMLInputElement) => el.files![0].text()))
  expect(backup.profile.notes).toHaveLength(1)
  expect(backup.profile.learningNow).toHaveLength(1)
  expect(backup.responses).toHaveLength(5)
  await page.getByRole('button', { name: 'Import' }).click()
  await expect(question(page)).toBeVisible()

  const after = await stored(page)
  expect(after.profile).toEqual(backup.profile)
  expect(after.count).toBe(5)
  await toTeacher(page)
  expect(await page.locator('main.teacher').innerText()).toBe(profileText)
})
