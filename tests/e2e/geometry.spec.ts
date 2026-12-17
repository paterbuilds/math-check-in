import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

/**
 * Stage 5 Task G9: the Geometry strand in real Chrome (dev project). Items are made in the page from the real templates
 * (the dev server serves src/ as modules), put in place of the saved question as the engine would serve them, and the
 * page reloaded — as tests/e2e/student.spec.ts does with hand-written items.
 */

const CHROMEBOOK = { width: 1366, height: 650 }

const countResponses = (page: Page): Promise<number> => page.evaluate(() => new Promise<number>((resolve, reject) => {
  const open = indexedDB.open('ged-math-diagnostic')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const req = open.result.transaction('responses').objectStore('responses').count()
    req.onsuccess = () => { resolve(req.result); open.result.close() }
    req.onerror = () => reject(req.error)
  }
}))

const lastResponse = (page: Page): Promise<{ itemId: string; given: string; correct: boolean }> => page.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open('ged-math-diagnostic')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const req = open.result.transaction('responses').objectStore('responses').getAll()
    req.onsuccess = () => { const all = req.result.sort((a, b) => a.at - b.at); resolve(all[all.length - 1]); open.result.close() }
    req.onerror = () => reject(req.error)
  }
}))

type Settings = { textSize?: 'normal' | 'large' | 'xl'; readAloud?: 'off' | 'button' | 'auto'; contrast?: 'normal' | 'high' }
/** Puts `item` in place of the saved question (and sets any settings given), as if the engine had served it. */
const setPending = (page: Page, item: unknown, settings: Settings = {}): Promise<void> => page.evaluate(([it, set]) => new Promise<void>((resolve, reject) => {
  const open = indexedDB.open('ged-math-diagnostic')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const tx = open.result.transaction('profile', 'readwrite')
    const store = tx.objectStore('profile')
    const get = store.get('profile')
    get.onsuccess = () => {
      const p = get.result
      store.put({ ...p, settings: { ...p.settings, ...set }, pending: { ...p.pending, item: it } }, 'profile')
    }
    tx.oncomplete = () => { open.result.close(); resolve() }
    tx.onerror = () => reject(tx.error)
  }
}), [item, settings] as const)

interface Made { id: string; templateId: string; skillId: string; prompt: string; choices?: unknown[]; visual?: { kind: string }; geoOperands?: { dims: Record<string, number> } }

/**
 * Real items, made in the page: for each template id, the first seed from `from` whose item matches `want` (typed or a
 * choice item). Templates come from the app's own registry (src/domain/items, served as modules by the dev server).
 */
const makeItems = (page: Page, templateIds: string[], opts: { typed?: boolean; seeds?: number; from?: number } = {}): Promise<Made[]> =>
  page.evaluate(async ({ templateIds, typed, seeds, from }) => {
    // A path in a variable, so the type checker leaves the dev server's module URLs alone.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const load = (path: string): Promise<any> => import(/* @vite-ignore */ path)
    const items = await load('/src/domain/items/index.ts')
    const gen = await load('/src/domain/items/generator.ts')
    const { createRng } = await load('/src/domain/rng.ts')
    items.registerAllTemplates()
    const { SKILLS } = await load('/src/domain/skillmap/index.ts')
    const all = SKILLS.flatMap((s: { id: string }) => gen.templatesFor(s.id))
    const out: unknown[] = []
    for (const id of templateIds) {
      const t = all.find((x: { id: string }) => x.id === id)
      if (!t) throw new Error(`no template ${id}`)
      let found = 0
      for (let seed = from; seed < from + 400 && found < seeds; seed++) {
        const item = gen.instantiate(t, createRng(seed), seed, 4)
        if (typed !== undefined && (item.choices === undefined) !== typed) continue
        out.push(item)
        found++
      }
      if (found === 0) throw new Error(`${id}: no item found`)
    }
    return out as never
  }, { templateIds, typed: opts.typed, seeds: opts.seeds ?? 1, from: opts.from ?? 1 })

/** Every Geometry template whose items carry a geometry picture (shape, circle, solid, grid). */
const pictureTemplates = (page: Page): Promise<string[]> => page.evaluate(async () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const load = (path: string): Promise<any> => import(/* @vite-ignore */ path)
  const items = await load('/src/domain/items/index.ts')
  const gen = await load('/src/domain/items/generator.ts')
  const { createRng } = await load('/src/domain/rng.ts')
  const { SKILLS } = await load('/src/domain/skillmap/index.ts')
  items.registerAllTemplates()
  return SKILLS.filter((s: { strand: string }) => s.strand === 'geometry')
    .flatMap((s: { id: string }) => gen.templatesFor(s.id))
    .filter((t: { id: string }) => ['shape2d', 'circle', 'solid', 'unitGrid'].includes(gen.instantiate(t, createRng(1), 1, 4).visual?.kind))
    .map((t: { id: string }) => t.id)
})

const question = (page: Page): Locator => page.locator('[data-item-id][data-busy="false"]')

async function start(page: Page): Promise<void> {
  await page.setViewportSize(CHROMEBOOK)
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(question(page)).toBeVisible()
}

async function show(page: Page, item: Made, textSize?: 'normal' | 'large' | 'xl', more: Settings = {}): Promise<void> {
  await setPending(page, item, { ...(textSize ? { textSize } : {}), ...more })
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', item.id)
}

const calc = (page: Page, keys: string[]) => (async () => {
  for (const k of keys) await page.getByRole('button', { name: `Calculator ${k}`, exact: true }).click()
})()
const digits = (n: number | string): string[] => String(n).split('').map(c => (c === '.' ? 'point' : c))

/** Types a number on the decimal pad ("31.4"). */
async function typeOnPad(page: Page, text: string): Promise<void> {
  for (const c of text) await page.getByRole('button', { name: c === '.' ? 'Decimal point' : c, exact: true }).click()
}

/** Scrolls `target` into view and says whether it is then wholly on screen and not under the formula sheet. */
async function reachable(target: Locator): Promise<boolean> {
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  const vh = target.page().viewportSize()!.height
  const onScreen = box !== null && box.y >= -1 && box.y + box.height <= vh + 1 // sub-pixel layout: half a pixel over is on screen
  const ok = onScreen && await target.evaluate(e => {
    const r = e.getBoundingClientRect()
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return top !== null && (e === top || e.contains(top))
  })
  if (!ok) console.log(`not reachable: ${JSON.stringify(box)} of ${vh}; scroll ${await target.page().evaluate(() => `${scrollY} / ${document.documentElement.scrollHeight}`)}`)
  return ok
}

test('a geometry item with the formula sheet open is answered; a reload mid-question shows the same item', async ({ page }) => {
  await start(page)
  const [item] = await makeItems(page, ['formula-sheet.visual.trapezoid'], { typed: true })
  await show(page, item)
  const before = await countResponses(page)

  const sheetButton = page.getByRole('button', { name: 'Formula sheet', exact: true })
  await sheetButton.click()
  await expect(sheetButton).toHaveAttribute('aria-expanded', 'true')
  const sheet = page.getByRole('region', { name: 'Formula sheet' })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Read aloud: area of a trapezoid', exact: true })).toHaveCount(1)
  // Opening the sheet records nothing.
  expect(await countResponses(page)).toBe(before)

  // Half-typed, then the page reloads: the same question comes back, with nothing recorded.
  await page.waitForTimeout(450)
  await typeOnPad(page, '1')
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', item.id)
  await expect(page.locator('[data-prompt]')).toHaveText(item.prompt.replace(/\s+/g, ' ').trim())
  expect(await countResponses(page)).toBe(before)

  await page.getByRole('button', { name: 'Formula sheet', exact: true }).click()
  await page.waitForTimeout(450)
  await typeOnPad(page, '12')
  const done = page.getByRole('button', { name: 'Done' })
  expect(await reachable(done)).toBe(true)
  await done.click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
  expect(await countResponses(page)).toBe(before + 1)
  expect((await lastResponse(page)).itemId).toBe(item.id)
})

test('a circle item is worked with the π key, rounded as asked, and graded right', async ({ page }) => {
  await start(page)
  const [item] = (await makeItems(page, ['circumference.symbolic.circle'], { typed: true, seeds: 40 }))
    .filter(i => /radius/.test(i.prompt) && Number.isInteger(i.geoOperands!.dims.r))
  await show(page, item)
  const r = item.geoOperands!.dims.r
  const places = item.geoOperands!.dims.roundPlaces

  await page.getByRole('button', { name: 'Calculator', exact: true }).click()
  await calc(page, ['2', 'times', 'pi', 'times', ...digits(r), 'equals'])
  const shown = Number(await page.locator('[data-calc-display]').innerText())
  expect(shown).toBeCloseTo(2 * Math.PI * r, 6)
  const answer = shown.toFixed(places)
  console.log(`${item.id}: "${item.prompt}" calculator ${shown} → typed ${answer}`)

  await page.waitForTimeout(450)
  await typeOnPad(page, answer)
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
  expect(await lastResponse(page)).toMatchObject({ itemId: item.id, correct: true })
})

test('a Pythagorean item is worked with x² and √ on the calculator and graded right', async ({ page }) => {
  await start(page)
  const [item] = (await makeItems(page, ['pythagorean.symbolic.longSide'], { typed: true, seeds: 40 }))
    .filter(i => i.geoOperands!.dims.roundPlaces === 1)
  await show(page, item)
  const { a, b } = item.geoOperands!.dims

  await page.getByRole('button', { name: 'Calculator', exact: true }).click()
  await calc(page, [...digits(a), 'x squared', 'plus', ...digits(b), 'x squared', 'equals', 'square root'])
  const shown = Number(await page.locator('[data-calc-display]').innerText())
  expect(shown).toBeCloseTo(Math.sqrt(a * a + b * b), 6)
  const answer = shown.toFixed(1)
  console.log(`${item.id}: "${item.prompt}" calculator ${shown} → typed ${answer}`)

  await page.waitForTimeout(450)
  await typeOnPad(page, answer)
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
  expect(await lastResponse(page)).toMatchObject({ itemId: item.id, correct: true })
})

test('Review Focus #4: calculator and formula sheet both open at 1366 × 650; answer and Done reachable; one Escape closes one panel (Ruling G9)', async ({ page }) => {
  await start(page)
  const [item] = await makeItems(page, ['formula-sheet.visual.cylinder'], { typed: true })
  await show(page, item)
  const calcButton = page.getByRole('button', { name: 'Calculator', exact: true })
  const sheetButton = page.getByRole('button', { name: 'Formula sheet', exact: true })
  const calcPanel = page.getByRole('region', { name: 'Calculator', exact: true })
  const sheetPanel = page.getByRole('region', { name: 'Formula sheet' })

  await calcButton.click()
  await sheetButton.click()
  await expect(calcPanel).toBeVisible()
  await expect(sheetPanel).toBeVisible()
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  console.log(`both panels open: page ${height} px tall at 650`)
  // The answer pad and Done are reached by scrolling, and work.
  await page.waitForTimeout(450)
  const one = page.getByRole('button', { name: '1', exact: true })
  expect(await reachable(one)).toBe(true)
  await one.click()
  await expect(page.locator('[data-number-entry]')).toHaveText('1')
  expect(await reachable(page.getByRole('button', { name: 'Done' }))).toBe(true)
  await expect(page.getByRole('button', { name: 'Done' })).toBeEnabled()

  // Focus outside both panels: Escape closes the most recently opened (the sheet), then the calculator.
  await page.locator('[data-prompt]').click()
  await page.keyboard.press('Escape')
  await expect(sheetPanel).toHaveCount(0)
  await expect(calcPanel).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(calcPanel).toHaveCount(0)

  // Focus inside the calculator, which is not the newest: Escape closes the calculator only; focus goes to its button.
  await calcButton.click()
  await sheetButton.click()
  await page.getByRole('button', { name: 'Calculator 7', exact: true }).focus()
  await page.keyboard.press('Escape')
  await expect(calcPanel).toHaveCount(0)
  await expect(sheetPanel).toBeVisible()
  await expect(calcButton).toBeFocused()
  // Focus inside the sheet: Escape closes the sheet; focus goes to its button.
  await sheetPanel.getByRole('button', { name: 'Read aloud: volume of a cylinder', exact: true }).focus()
  await page.keyboard.press('Escape')
  await expect(sheetPanel).toHaveCount(0)
  await expect(sheetButton).toBeFocused()

  // The sheet's own Close formula sheet button closes it and gives focus back to the Formula sheet button (Ruling G31).
  await sheetButton.click()
  await expect(sheetPanel.locator('[data-sheet-body]')).toBeFocused()
  await sheetPanel.getByRole('button', { name: 'Close formula sheet', exact: true }).click()
  await expect(sheetPanel).toHaveCount(0)
  await expect(sheetButton).toBeFocused()

  // Each panel also closes with its own button.
  await calcButton.click()
  await sheetButton.click()
  await calcButton.click()
  await expect(calcPanel).toHaveCount(0)
  await expect(calcButton).toHaveAttribute('aria-expanded', 'false')
  await sheetButton.click()
  await expect(sheetPanel).toHaveCount(0)
  await expect(sheetButton).toHaveAttribute('aria-expanded', 'false')

  // Nothing was recorded by opening and closing; the half-typed answer is still there and Done answers.
  expect(await countResponses(page)).toBe(0)
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
  expect(await countResponses(page)).toBe(1)
})

test('Ruling G31: opening the formula sheet moves nothing; the prompt and the sheet are read together (1366 × 650, normal and xl)', async ({ page }, testInfo) => {
  await start(page)
  const [item] = await makeItems(page, ['formula-sheet.visual.cylinder'], { typed: true })
  const where = (): Promise<Record<string, number[]>> => page.evaluate(() => {
    const pos = (e: Element | null): number[] => { const r = e!.getBoundingClientRect(); return [Math.round(r.left + scrollX), Math.round(r.top + scrollY), Math.round(r.width), Math.round(r.height)] }
    return {
      prompt: pos(document.querySelector('[data-prompt]')), picture: pos(document.querySelector('figure.geometry-visual')),
      entry: pos(document.querySelector('[data-number-entry]')), done: pos([...document.querySelectorAll('button')].find(b => b.textContent === 'Done')!),
      scroll: [Math.round(scrollY)],
    }
  })
  for (const size of ['normal', 'xl'] as const) {
    await show(page, item, size)
    const sheetButton = page.getByRole('button', { name: 'Formula sheet', exact: true })
    const sheet = page.getByRole('region', { name: 'Formula sheet' })
    const before = await where()
    await sheetButton.click()
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('[data-sheet-body]')).toBeFocused()
    expect(await where(), `${size}: positions with the sheet open`).toEqual(before)

    // The prompt is on screen and not under the sheet, and a formula line is on screen with it.
    const promptClear = await page.locator('[data-prompt]').evaluate(e => {
      const r = e.getBoundingClientRect()
      const top = document.elementFromPoint(r.left + 10, r.top + 10)
      return r.top >= 0 && r.top < innerHeight && top !== null && e.contains(top)
    })
    expect(promptClear, `${size}: prompt readable with the sheet open`).toBe(true)
    const line = (await sheet.locator('[data-sheet-line]').first().boundingBox())!
    expect(line.y >= 0 && line.y + line.height <= CHROMEBOOK.height, `${size}: a formula line on screen`).toBe(true)
    const panel = (await sheet.boundingBox())!
    console.log(`${size}: sheet ${panel.width.toFixed(0)} × ${panel.height.toFixed(0)} px from y ${panel.y.toFixed(0)}; prompt at y ${before.prompt[1]}`)
    if (size === 'xl') await page.screenshot({ path: testInfo.outputPath(`sheet-open-${size}.png`) })

    // Escape closes it; focus goes back to the button; still nothing moved.
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(sheetButton).toBeFocused()
    expect(await where(), `${size}: positions after closing`).toEqual(before)
  }
})

test('Ruling G31: with read aloud off and high contrast, the sheet has no speakers and its lines scroll from the keyboard', async ({ page }, testInfo) => {
  await start(page)
  const [item] = await makeItems(page, ['formula-sheet.visual.cone'], { typed: true })
  await show(page, item, 'xl', { readAloud: 'off', contrast: 'high' })
  await page.getByRole('button', { name: 'Formula sheet', exact: true }).click()
  const sheet = page.getByRole('region', { name: 'Formula sheet' })
  const body = sheet.locator('[data-sheet-body]')
  await expect(body).toBeFocused()
  await expect(sheet.getByRole('button')).toHaveCount(1)
  expect(await body.evaluate(e => e.scrollTop)).toBe(0)
  await page.keyboard.press('PageDown')
  await expect.poll(() => body.evaluate(e => e.scrollTop)).toBeGreaterThan(0)
  await page.keyboard.press('End')
  await expect.poll(() => body.evaluate(e => Math.abs(e.scrollTop + e.clientHeight - e.scrollHeight) <= 2)).toBe(true)
  await expect(sheet.getByText('a² + b² = c²').or(sheet.locator('[data-sheet-formula]').last())).toBeInViewport()
  await page.screenshot({ path: testInfo.outputPath('sheet-xl-high-contrast.png') })
})

test('the calculator’s "Can’t take the root of a negative" message wraps without pushing Done out of reach', async ({ page }) => {
  await start(page)
  const [item] = await makeItems(page, ['pythagorean.visual.longSide'], { typed: true })
  for (const size of ['normal', 'xl'] as const) {
    await show(page, item, size)
    await page.getByRole('button', { name: 'Calculator', exact: true }).click()
    await page.getByRole('button', { name: 'Formula sheet', exact: true }).click()
    await calc(page, ['0', 'minus', '5', 'equals', 'square root'])
    const display = page.locator('[data-calc-display]')
    await expect(display).toHaveText('Can’t take the root of a negative')
    const box = (await display.boundingBox())!
    const panel = (await page.locator('.calculator').boundingBox())!
    console.log(`text ${size}: message ${box.width.toFixed(0)} × ${box.height.toFixed(0)} px; calculator ${panel.width.toFixed(0)} × ${panel.height.toFixed(0)} px`)
    // The message stays inside the calculator's width (wrapped, not cut off or widening the panel).
    expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width + 1)
    expect(await display.evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true)
    await page.waitForTimeout(450)
    const one = page.getByRole('button', { name: '1', exact: true })
    expect(await reachable(one)).toBe(true)
    await one.click()
    expect(await reachable(page.getByRole('button', { name: 'Done' }))).toBe(true)
  }
})

test('every geometry picture is at most 450 px tall at normal text; at large and xl text the picture and caption fit and Done is reachable', async ({ page }) => {
  test.setTimeout(300_000)
  await start(page)
  const ids = await pictureTemplates(page)
  expect(ids.length).toBeGreaterThanOrEqual(15)
  const items = await makeItems(page, ids, { seeds: 2 })
  const report: string[] = []
  for (const size of ['normal', 'large', 'xl'] as const) {
    let tallest = { h: 0, id: '' }
    for (const item of items) {
      await show(page, item, size)
      const figure = page.locator('figure.geometry-visual')
      await expect(figure).toBeVisible()
      const fig = (await figure.boundingBox())!
      const svg = (await figure.locator('svg').first().boundingBox())!
      if (fig.height > tallest.h) tallest = { h: fig.height, id: item.id }
      if (size === 'normal') expect(svg.height, `${item.id} picture at normal text`).toBeLessThanOrEqual(450)
      // The picture with its caption fits the Chromebook screen.
      expect(fig.height, `${item.id} picture and caption at ${size} text`).toBeLessThanOrEqual(CHROMEBOOK.height)
      const caption = figure.locator('figcaption')
      if (await caption.count()) expect(await reachable(caption), `${item.id} caption at ${size}`).toBe(true)
      // The answer is reachable: Done on a pad, the last choice on a choice item.
      const target = item.choices ? page.locator('[data-choice]').last() : page.getByRole('button', { name: 'Done' })
      expect(await reachable(target), `${item.id} answer at ${size}`).toBe(true)
    }
    report.push(`${size}: tallest picture with caption ${tallest.h.toFixed(0)} px (${tallest.id})`)
  }
  console.log(`${items.length} items from ${ids.length} picture templates\n${report.join('\n')}`)
})

test('the formula sheet draws its subscripts (b₁, b₂, s₁) and fractions; screenshot for a look by eye', async ({ page }, testInfo) => {
  await start(page)
  const [item] = await makeItems(page, ['formula-sheet.visual.trapezoid'])
  await show(page, item)
  await page.getByRole('button', { name: 'Formula sheet', exact: true }).click()
  const sheet = page.getByRole('region', { name: 'Formula sheet' })
  const formulas = sheet.locator('[data-sheet-formula]')
  await expect(formulas.filter({ hasText: 'b₁' })).toHaveCount(1)
  await expect(formulas.filter({ hasText: 's₁' })).toHaveCount(1)
  // The subscripts have width here; whether they are drawn as subscripts (not tofu boxes) is checked by eye on the screenshot.
  const widths = await sheet.evaluate(() => {
    const measure = (t: string): number => {
      const s = document.createElement('span')
      s.textContent = t
      document.querySelector('.formula-sheet [data-sheet-formula]')!.appendChild(s)
      const w = s.getBoundingClientRect().width
      s.remove()
      return w
    }
    return { b: measure('b'), sub1: measure('₁'), sub2: measure('₂') }
  })
  console.log(`subscript widths: b ${widths.b.toFixed(1)}, ₁ ${widths.sub1.toFixed(1)}, ₂ ${widths.sub2.toFixed(1)} px`)
  expect(widths.sub1).toBeGreaterThan(0)
  expect(widths.sub2).toBeGreaterThan(0)
  await sheet.screenshot({ path: testInfo.outputPath('formula-sheet.png') })
})
