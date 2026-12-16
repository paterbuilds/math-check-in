import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { generateItem, registerAllTemplates } from '../../src/domain/items'
import { assertDrawable } from '../../src/domain/items/data/drawable'
import type { DataVisual, Format, Item } from '../../src/domain/types'

// Data and statistics strand e2e (Stage 5 Task D6). Runs in the `dev` project (Ruling D21). Every item is made by the
// real templates (registerAllTemplates + generateItem), then served as the pending question; the fit test also widens
// real items to the largest pictures assertDrawable allows.
registerAllTemplates()

/** The first real item of `skillId` in `format` (seeds 1, 2, …) that `keep` accepts. Deterministic. */
function find(skillId: string, format: Format, keep: (it: Item) => boolean): Item {
  for (let seed = 1; seed <= 6000; seed++) {
    const it = generateItem(skillId, { seed, format, choices: 3 })
    if (keep(it)) return it
  }
  throw new Error(`no ${skillId}.${format} item found`)
}

const typed = (it: Item): boolean => it.answer.kind !== 'choice'

// ---------- IndexedDB helpers (copied from student.spec.ts, which keeps them local) ----------

const countResponses = (page: Page): Promise<number> => page.evaluate(() => new Promise<number>((resolve, reject) => {
  const open = indexedDB.open('ged-math-diagnostic')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const req = open.result.transaction('responses').objectStore('responses').count()
    req.onsuccess = () => { resolve(req.result); open.result.close() }
    req.onerror = () => reject(req.error)
  }
}))

/** Puts `item` in place of the saved question, as if the engine had served it. */
const setPending = (page: Page, item: unknown): Promise<void> => page.evaluate(it => new Promise<void>((resolve, reject) => {
  const open = indexedDB.open('ged-math-diagnostic')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const tx = open.result.transaction('profile', 'readwrite')
    const store = tx.objectStore('profile')
    const get = store.get('profile')
    get.onsuccess = () => { store.put({ ...get.result, pending: { ...get.result.pending, item: it } }, 'profile') }
    tx.oncomplete = () => { open.result.close(); resolve() }
    tx.onerror = () => reject(tx.error)
  }
}), item)

const lastResponse = (page: Page): Promise<{ itemId: string; given: string; correct: boolean }> => page.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open('ged-math-diagnostic')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const req = open.result.transaction('responses').objectStore('responses').getAll()
    req.onsuccess = () => { const all = req.result.sort((a, b) => a.at - b.at); resolve(all[all.length - 1]); open.result.close() }
    req.onerror = () => reject(req.error)
  }
}))

const question = (page: Page) => page.locator('[data-item-id][data-busy="false"]')
const key = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function answerOne(page: Page): Promise<void> {
  const q = question(page)
  await expect(q).toBeVisible()
  const id = await q.getAttribute('data-item-id')
  // Ruling R32: answers within 400 ms of a question appearing are ignored as double-taps; read first, like a student.
  await page.waitForTimeout(450)
  const choices = page.locator('[data-choice]')
  if (await choices.count()) await choices.first().click()
  else {
    await key(page, '1').click()
    await key(page, 'Done').click()
  }
  await expect(question(page)).not.toHaveAttribute('data-item-id', id!)
}

async function startStudent(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await answerOne(page)
}

async function serve(page: Page, item: Item): Promise<void> {
  await setPending(page, item)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', item.id)
}

/** The pad keys that type the item's correct answer (number, decimal, money or fraction), without Done. */
function answerKeys(it: Item): string[] {
  const digits = (s: string): string[] => [...s].map(c => (c === '.' ? 'Decimal point' : c))
  const a = it.answer
  switch (a.kind) {
    case 'number': return digits(String(a.value))
    case 'decimal': return digits((a.units / 10 ** a.places).toFixed(a.places))
    case 'money': return digits((a.cents / 100).toFixed(2))
    case 'fraction': return [...digits(String(a.value.num)), 'Next box', ...digits(String(a.value.den))]
    default: throw new Error(`no pad for ${a.kind}`)
  }
}

/** The picture's generic aria-label: never a number (spec §8.6). */
const LABEL: Record<DataVisual['kind'], string> = { dataTable: 'Table', barGraph: 'Bar graph', lineGraph: 'Line graph', pieChart: 'Pie chart', dotPlot: 'Dot plot' }

async function expectGenericLabel(page: Page, kind: DataVisual['kind']): Promise<void> {
  const fig = page.locator('figure.data-visual')
  await expect(fig).toHaveAttribute('aria-label', LABEL[kind])
  expect(await fig.getAttribute('aria-label')).not.toMatch(/\d/)
}

test('a bar-graph item is answered on the number pad, and a reload mid-question gives the same item', async ({ page }) => {
  await startStudent(page)
  const item = find('read-bar-graph', 'visual', it => typed(it) && it.answer.kind === 'number' && it.answer.value >= 10)
  await serve(page, item)
  await expect(page.locator('figure.data-visual svg')).toBeVisible()
  await expectGenericLabel(page, 'barGraph')
  const prompt = await page.locator('[data-prompt]').innerText()

  // Half-typed, then the page reloads: the same question comes back, with nothing recorded.
  await page.waitForTimeout(450)
  await key(page, answerKeys(item)[0]).click()
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', item.id)
  await expect(page.locator('[data-prompt]')).toHaveText(prompt)
  await expect(page.locator('.typed-input')).toHaveValue('')
  expect(await countResponses(page)).toBe(1)

  await page.waitForTimeout(450)
  for (const k of answerKeys(item)) await key(page, k).click()
  await key(page, 'Done').click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
  expect(await countResponses(page)).toBe(2)
  expect(await lastResponse(page)).toMatchObject({ itemId: item.id, correct: true })
})

test('a probability item is answered on the fraction pad', async ({ page }) => {
  await startStudent(page)
  // A picture item (table or pie), its answer a fraction that is not a whole number.
  const item = find('probability', 'visual', it => it.answer.kind === 'fraction' && it.answer.value.whole === 0 && it.answer.value.den > 9)
  await serve(page, item)
  await expectGenericLabel(page, item.visual!.kind as DataVisual['kind'])
  await expect(key(page, 'Next box')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Calculator', exact: true })).toHaveCount(0)

  await page.waitForTimeout(450)
  for (const k of answerKeys(item)) await key(page, k).click()
  await key(page, 'Done').click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
  expect(await countResponses(page)).toBe(2)
  const a = item.answer as Extract<Item['answer'], { kind: 'fraction' }>
  expect(await lastResponse(page)).toMatchObject({ itemId: item.id, given: `${a.value.num}/${a.value.den}`, correct: true })
})

test('a mean item is answered with the calculator opened, used and closed', async ({ page }) => {
  await startStudent(page)
  // A decimal mean (x.5) of four values, worked on the calculator: (a + b + c + d) ÷ 4.
  const item = find('mean', 'symbolic', it => it.answer.kind === 'decimal' && it.answer.places === 1 && it.dataOperands!.values.length === 4)
  await serve(page, item)
  const values = item.dataOperands!.values

  const calcButton = page.getByRole('button', { name: 'Calculator', exact: true })
  await calcButton.click()
  await expect(calcButton).toHaveAttribute('aria-expanded', 'true')
  const keys: string[] = []
  values.forEach((v, i) => { keys.push(...String(v)); keys.push(i < values.length - 1 ? 'plus' : 'equals') })
  keys.push('divide', String(values.length), 'equals')
  for (const k of keys) await key(page, `Calculator ${k}`).click()
  const a = item.answer as Extract<Item['answer'], { kind: 'decimal' }>
  const shown = (a.units / 10 ** a.places).toFixed(a.places)
  await expect(page.locator('[data-calc-display]')).toHaveText(shown)
  await calcButton.click()
  await expect(calcButton).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('[data-calc-display]')).toHaveCount(0)

  await page.waitForTimeout(450)
  for (const k of answerKeys(item)) await key(page, k).click()
  await key(page, 'Done').click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
  expect(await countResponses(page)).toBe(2)
  expect(await lastResponse(page)).toMatchObject({ itemId: item.id, given: shown, correct: true })
})

// ---------- the largest pictures on a Chromebook screen ----------

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** `cats` continued to `n` labels in the same run (months and days wrap; "Week 4" counts on; otherwise "Other 1" …). */
function moreLabels(cats: string[], n: number): string[] {
  const out = [...cats]
  const run = MONTHS.includes(cats[0]) ? MONTHS : DAYS.includes(cats[0]) ? DAYS : null
  let i = 1
  while (out.length < n) {
    const last = out[out.length - 1]
    const week = /^Week (\d+)$/.exec(last)
    let next: string
    if (run) next = run[(run.indexOf(last) + 1) % run.length]
    else if (week) next = `Week ${Number(week[1]) + 1}`
    else next = `Other ${i++}`
    if (out.includes(next)) next = `Other ${i++}`
    out.push(next)
  }
  return out
}

/**
 * The item with its picture widened to the largest assertDrawable allows (7 bars; 12 points in 2 series; 6 body rows × 5
 * columns; 20 dots), keeping every reading the question asks about, so the answer stays the same.
 */
function widened(it: Item): Item {
  const v = structuredClone(it.visual!) as DataVisual
  switch (v.kind) {
    case 'barGraph':
      v.categories = moreLabels(v.categories, 7)
      while (v.values.length < 7) v.values.push(v.max)
      break
    case 'lineGraph':
      v.categories = moreLabels(v.categories, 12)
      if (v.series.length < 2) v.series.push({ label: 'Last year', values: v.series[0].values.map(() => v.min + v.step) })
      for (const s of v.series) while (s.values.length < 12) s.values.push(s.values[s.values.length - 1])
      break
    case 'dataTable': {
      while (v.columns.length < 5) { v.columns.push(`Column ${v.columns.length}`); for (const r of v.rows) r.push(r[r.length - 1]) }
      let n = 1
      while (v.rows.length < 6) v.rows.push([`Other ${n++}`, ...v.rows[v.rows.length - 1].slice(1)])
      break
    }
    case 'dotPlot': {
      // Pairs at the lowest and highest dots keep the median.
      const lo = Math.min(...v.values), hi = Math.max(...v.values)
      while (v.values.length + 2 <= 20) v.values.push(lo, hi)
      v.values.sort((a, b) => a - b)
      break
    }
    case 'pieChart': break // 6 slices with a total is already the most a pie draws
  }
  assertDrawable(v)
  return { ...it, id: `${it.id}-widest`, visual: v }
}

const lines = (it: Item): number => (it.visual?.kind === 'lineGraph' ? it.visual.series.length * 100 + it.visual.categories.length : 0)
const dataRows = (it: Item): number => (it.visual?.kind === 'dataTable' ? it.visual.rows.length * 10 + it.visual.columns.length : 0)

/** The largest real picture of each kind, each on a typed item, so its pad and Done button are on screen with it. */
function largestItems(): { name: string; item: Item }[] {
  const best = (skillId: string, format: Format, keep: (it: Item) => boolean, size: (it: Item) => number, top: number): Item =>
    find(skillId, format, it => typed(it) && keep(it) && size(it) >= top)
  const bars = (h: boolean) => (it: Item) => it.visual?.kind === 'barGraph' && !!it.visual.horizontal === h && it.dataOperands?.ask !== undefined
  return [
    { name: 'dataTable (read-table, 5 × 5)', item: best('read-table', 'visual', () => true, dataRows, 55) },
    { name: 'dataTable (probability, fraction pad)', item: best('probability', 'visual', it => it.visual?.kind === 'dataTable', dataRows, 62) },
    { name: 'barGraph (6 bars)', item: best('read-bar-graph', 'visual', bars(false), it => (it.visual as { categories: string[] }).categories.length, 6) },
    { name: 'barGraph horizontal (6 bars)', item: best('read-bar-graph', 'visual', bars(true), it => (it.visual as { categories: string[] }).categories.length, 6) },
    { name: 'lineGraph (8 points, 2 lines)', item: best('read-line-graph', 'word', it => it.dataOperands?.ask !== 'trend', lines, 208) },
    { name: 'pieChart (6 slices with a total)', item: best('read-pie-chart', 'visual', it => it.visual?.kind === 'pieChart' && !!it.visual.total, it => (it.visual as { slices: unknown[] }).slices.length, 6) },
    { name: 'pieChart (probability, fraction pad)', item: best('probability', 'visual', it => it.visual?.kind === 'pieChart', it => (it.visual as { slices: unknown[] }).slices.length, 5) },
    { name: 'dotPlot (median, 14 values)', item: best('median', 'visual', it => it.visual?.kind === 'dotPlot', it => (it.visual as { values: number[] }).values.length, 14) },
    { name: 'dotPlot (mode-range, 15 values)', item: best('mode-range', 'visual', it => it.visual?.kind === 'dotPlot', it => (it.visual as { values: number[] }).values.length, 15) },
  ]
}

test('every Data picture, at its largest, fits a Chromebook screen with its pad, and Done is reached by scrolling', async ({ browser }) => {
  test.setTimeout(240_000)
  const real = largestItems()
  const cases = [
    ...real.map(r => ({ name: `${r.name}, real`, item: r.item })),
    ...real.filter(r => !r.name.startsWith('pieChart') && !r.name.includes('mode-range') && !r.name.includes('probability'))
      .map(r => ({ name: `${r.name.replace(/ \(.*\)/, '')} widened to the drawable maximum`, item: widened(r.item) })),
  ]
  for (const { name, item } of cases) {
    // A fresh student each time, so every picture is measured under the same header (one block in the tower).
    const context = await browser.newContext({ viewport: { width: 1366, height: 650 } })
    const page = await context.newPage()
    await startStudent(page)
    await serve(page, item)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
    const kind = item.visual!.kind as DataVisual['kind']
    await expectGenericLabel(page, kind)
    const pic = page.locator('figure.data-visual')
    const box = (await pic.boundingBox())!
    const prompt = (await page.locator('[data-prompt]').boundingBox())!
    const done = key(page, 'Done')
    const before = (await done.boundingBox())!
    // Set DATA_FIGURES=1 to print the measurements (as the Data unit tests do), so normal runs stay quiet.
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.DATA_FIGURES) console.log(`${name} [${item.id}]: prompt ${prompt.height.toFixed(0)} px; picture ${box.width.toFixed(0)} × ${box.height.toFixed(0)} px, top ${box.y.toFixed(0)}, bottom ${(box.y + box.height).toFixed(0)} of 650; Done bottom at ${(before.y + before.height).toFixed(0)}`)
    // The spec's Chromebook limit (Stage 5 §8.6, Stage 4 Task 7): at most 450 px tall at the normal text size.
    expect(box.height).toBeLessThanOrEqual(450)
    expect(box.y).toBeGreaterThanOrEqual(0)
    // The whole picture fits on the screen at once.
    await pic.scrollIntoViewIfNeeded()
    await expect(pic).toBeInViewport({ ratio: 1 })
    // Done, below the pad, is reached by scrolling and, once the answer is typed, takes it.
    await done.scrollIntoViewIfNeeded()
    await expect(done).toBeInViewport({ ratio: 1 })
    await page.waitForTimeout(450)
    for (const k of answerKeys(item)) await key(page, k).click()
    await expect(done).toBeInViewport({ ratio: 1 })
    await expect(done).toBeEnabled()
    await done.click()
    await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
    expect(await countResponses(page)).toBe(2)
    expect(await lastResponse(page)).toMatchObject({ itemId: item.id, correct: true })
    await context.close()
  }
})
