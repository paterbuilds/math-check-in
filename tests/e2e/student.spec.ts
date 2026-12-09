import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const countResponses = (page: Page): Promise<number> => page.evaluate(() => new Promise<number>((resolve, reject) => {
  const open = indexedDB.open('ged-math-diagnostic')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const req = open.result.transaction('responses').objectStore('responses').count()
    req.onsuccess = () => { resolve(req.result); open.result.close() }
    req.onerror = () => reject(req.error)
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

test('reload mid-question shows the same question and keeps every answer', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()

  for (let i = 0; i < 3; i++) await answerOne(page)
  const q = question(page)
  const id = await q.getAttribute('data-item-id')
  const prompt = await page.locator('[data-prompt]').innerText()
  expect(await countResponses(page)).toBe(3)

  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', id!)
  await expect(page.locator('[data-prompt]')).toHaveText(prompt)
  expect(await countResponses(page)).toBe(3)
  await expect(page).toHaveTitle('Math check-in')
})
