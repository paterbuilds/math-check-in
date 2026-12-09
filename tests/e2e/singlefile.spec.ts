import { expect, test } from '@playwright/test'

// The fallback build (`npm run build:single`): one HTML file opened straight from disk.
// (Node modules are not typed in this tsconfig, so the file URL is built from rootDir.)
const fileUrl = (): string => {
  const root = test.info().config.rootDir.replace(/\\/g, '/') // .../tests/e2e
  return new URL('../../dist-single/index.html', `file://${root.startsWith('/') ? '' : '/'}${root}/`).href
}

test('dist-single/index.html works from file:// with everything inlined', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (req) => { requests.push(req.url()) })
  await page.goto(fileUrl())

  // Everything is inlined: no external scripts, styles or manifest; fonts are data URIs; no service worker.
  const html = await page.content()
  expect(html).not.toMatch(/registerSW|rel="manifest"/)
  expect(await page.locator('script[src], link[href]').count()).toBe(0)
  expect(html).toContain('data:font/woff2')

  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.locator('[data-item-id][data-busy="false"]')).toBeVisible()
  await expect(page.locator('[data-prompt]')).not.toBeEmpty()
  expect(requests.filter((url) => !url.startsWith('file:') && !url.startsWith('data:'))).toEqual([])
})
