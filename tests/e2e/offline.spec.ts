import { expect, test } from '@playwright/test'

// Runs against the built PWA (`vite preview` of dist/): service workers do not run in dev mode.
const question = (page: import('@playwright/test').Page) => page.locator('[data-item-id][data-busy="false"]')

test('after the first visit the app loads and shows a question with no network', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin
  const requests: string[] = []
  context.on('request', (req) => { requests.push(req.url()) })

  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(question(page)).toBeVisible()
  const id = await question(page).getAttribute('data-item-id')

  // The service worker is active once every precached file (fonts included) is stored;
  // the reload below is a new navigation, so the active worker serves it.
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(scope).toBe(`${origin}/`)

  await context.setOffline(true)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', id!)
  await expect(page.locator('[data-prompt]')).not.toBeEmpty()
  await expect(page).toHaveTitle('Math check-in')
  await expect.poll(() => page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].some((f) => f.family.includes('Atkinson Hyperlegible') && f.status === 'loaded')
  })).toBe(true)

  expect(requests.length).toBeGreaterThan(0)
  const foreign = requests.filter((url) => new URL(url).origin !== origin)
  expect(foreign).toEqual([])
})

test('the built app links an installable manifest', async ({ page, request }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = await (await request.get(new URL(href!, page.url()).href)).json()
  expect(manifest.name).toBe('Math check-in')
  expect(manifest.display).toBe('standalone')
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes)
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']))
})

// Session S (ruling 2026-12-16): the student opens Learn from My progress, offline, and Back returns there.
test('a student opens Learn from My progress in the built app, offline', async ({ page, context }) => {
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.setOffline(true)

  await page.getByRole('button', { name: 'Teacher' }).click()
  await page.getByLabel('Teacher PIN').fill('1234')
  await page.getByRole('button', { name: 'Unlock' }).click()
  const move = page.getByRole('button', { name: /^Move .* to Learning now$/ }).first()
  const name = (await move.getAttribute('aria-label'))!.replace(/^Move (.*) to Learning now$/, '$1')
  await move.click()
  await page.getByRole('button', { name: 'Leave teacher mode' }).click()

  await page.getByRole('button', { name: 'My progress' }).click()
  await page.getByRole('button', { name: `Learn ${name}` }).click()
  await expect(page.locator('.whiteboard')).toBeVisible()
  await page.getByRole('button', { name: 'Next step' }).click()
  await page.getByRole('button', { name: 'Back to my progress' }).click()
  await expect(page.getByRole('heading', { name: 'My progress' })).toBeVisible()
  await expect(page.getByRole('button', { name: `Learn ${name}` })).toBeVisible()
})
