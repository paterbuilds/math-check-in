import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { generateItem, registerAllTemplates } from '../../src/domain/items'
import { instantiate, templatesFor } from '../../src/domain/items/generator'
import { createRng } from '../../src/domain/rng'
import { SKILLS } from '../../src/domain/skillmap'
import type { Format, Item } from '../../src/domain/types'

/**
 * Task U5c (user decision U5-4): the question fits a 1366 × 650 Chromebook (dev project; items are made in Node from the
 * real templates, as data.spec.ts does). With the header tower at its largest (22 answers this sitting), the tallest
 * real picture of every kind — Data, Geometry and a Stage 1–4 thermometer and ratio table — is on screen with its prompt
 * at scroll top; Done is reached by scrolling; the calculator panel moves nothing and works; both panels leave the
 * prompt in view; Escape closes one panel per press; a new question and a reload start at the top.
 * Set U5C_SHOTS=<folder> to save screenshots there; U5C_FIGURES=1 prints the measurements.
 */
registerAllTemplates()

const CHROMEBOOK = { width: 1366, height: 650 }
/** Answers given before the checks: the tower is at its largest (a sitting ends at 25), with room for one more. */
const ANSWERED = 22
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
const log = (s: string): void => { if (env.U5C_FIGURES) console.log(s) }

// ---------- items ----------

/** The picture kind as the checks name it: bar graphs split into vertical and horizontal. */
const kindOf = (it: Item): string => {
  const v = it.visual as { kind: string; horizontal?: boolean } | undefined
  return v?.kind === 'barGraph' && v.horizontal ? 'barGraph horizontal' : v?.kind ?? ''
}
const GEOMETRY = ['shape2d', 'circle', 'solid', 'unitGrid']
const DATA = ['dataTable', 'barGraph', 'barGraph horizontal', 'lineGraph', 'pieChart', 'dotPlot']
const EARLIER = ['thermometer', 'ratioTable']

/**
 * Real items of every template of the strands' skills, keeping those whose picture is one of `kinds`: up to `each` per
 * template, from seeds 1–60 (some templates draw a picture on only some seeds, as Negatives' thermometer).
 */
function itemsOf(keep: (strand: string) => boolean, kinds: string[], each: number): Item[] {
  const out: Item[] = []
  for (const s of SKILLS.filter(s => keep(s.strand))) {
    for (const t of templatesFor(s.id)) {
      let found = 0
      for (let seed = 1; seed <= 60 && found < each; seed++) {
        const it = instantiate(t, createRng(seed), seed, 4)
        if (kinds.includes(kindOf(it))) { out.push(it); found++ }
      }
    }
  }
  return out
}

/** Data's largest real pictures (as data.spec.ts picks them): the most bars, rows, points, slices and dots. */
function largestData(): Item[] {
  const find = (skillId: string, format: Format, keep: (it: Item) => boolean): Item => {
    for (let seed = 1; seed <= 6000; seed++) {
      const it = generateItem(skillId, { seed, format, choices: 3 })
      if (keep(it)) return it
    }
    throw new Error(`no ${skillId}.${format} item found`)
  }
  const n = (it: Item, key: string): number => ((it.visual as unknown as Record<string, unknown[]>)[key] ?? []).length
  const typed = (it: Item): boolean => it.answer.kind !== 'choice'
  return [
    find('read-table', 'visual', it => typed(it) && it.visual?.kind === 'dataTable' && n(it, 'rows') >= 5 && n(it, 'columns') >= 5),
    find('probability', 'visual', it => typed(it) && it.visual?.kind === 'dataTable' && n(it, 'rows') >= 6),
    find('read-bar-graph', 'visual', it => typed(it) && kindOf(it) === 'barGraph' && n(it, 'categories') >= 6),
    find('read-bar-graph', 'visual', it => typed(it) && kindOf(it) === 'barGraph horizontal' && n(it, 'categories') >= 6),
    find('read-line-graph', 'word', it => typed(it) && it.visual?.kind === 'lineGraph' && n(it, 'series') === 2 && n(it, 'categories') >= 8),
    find('read-pie-chart', 'visual', it => typed(it) && it.visual?.kind === 'pieChart' && n(it, 'slices') >= 6),
    find('probability', 'visual', it => typed(it) && it.visual?.kind === 'pieChart' && n(it, 'slices') >= 5),
    find('median', 'visual', it => typed(it) && it.visual?.kind === 'dotPlot' && n(it, 'values') >= 14),
    find('mode-range', 'visual', it => typed(it) && it.visual?.kind === 'dotPlot' && n(it, 'values') >= 15),
  ]
}

// ---------- the page ----------

const question = (page: Page): Locator => page.locator('[data-item-id][data-busy="false"]')
const button = (page: Page, name: string): Locator => page.getByRole('button', { name, exact: true })

/** Puts `item` in place of the saved question (and sets any settings given), as if the engine had served it. */
const setPending = (page: Page, item: Item, settings: Record<string, string> = {}): Promise<void> => page.evaluate(([it, set]) => new Promise<void>((resolve, reject) => {
  const open = indexedDB.open('ged-math-diagnostic')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const tx = open.result.transaction('profile', 'readwrite')
    const store = tx.objectStore('profile')
    const get = store.get('profile')
    get.onsuccess = () => { const p = get.result; store.put({ ...p, settings: { ...p.settings, ...set }, pending: { ...p.pending, item: it } }, 'profile') }
    tx.oncomplete = () => { open.result.close(); resolve() }
    tx.onerror = () => reject(tx.error)
  }
}), [item, settings] as const)

async function show(page: Page, item: Item, settings: Record<string, string> = {}): Promise<void> {
  await setPending(page, item, settings)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', item.id)
  await page.evaluate(() => document.fonts.ready)
}

/** A new student, then ANSWERED questions answered "I don't know this yet": the tower is at its largest. */
async function fullTower(page: Page): Promise<void> {
  await page.setViewportSize(CHROMEBOOK)
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  for (let i = 0; i < ANSWERED; i++) {
    const q = question(page)
    await expect(q).toBeVisible()
    const id = await q.getAttribute('data-item-id')
    // Ruling R32: answers within 400 ms of a question appearing are ignored as double-taps.
    await page.waitForTimeout(420)
    await button(page, 'I don’t know this yet').click()
    await expect(question(page)).not.toHaveAttribute('data-item-id', id!)
  }
  await expect(page.getByRole('img', { name: `${ANSWERED} blocks built` })).toBeVisible()
}

type Box = { top: number; bottom: number; left: number; right: number }
interface Where { prompt: Box; picture: Box; entry: Box | null; done: Box | null; header: Box; tools: Box | null; scroll: number }

/** Page positions (document coordinates, whole pixels) of the parts that must not move, and the scroll position. */
const where = (page: Page): Promise<Where> => page.evaluate(() => {
  const box = (e: Element | null | undefined) => {
    if (!e) return null
    const r = e.getBoundingClientRect()
    return { top: Math.round(r.top + scrollY), bottom: Math.round(r.bottom + scrollY), left: Math.round(r.left), right: Math.round(r.right) }
  }
  const q = document.querySelector('main.question')!
  const done = [...q.querySelectorAll('button')].find(b => b.textContent === 'Done') ?? q.querySelector('[data-choice]:last-of-type')
  return {
    prompt: box(q.querySelector('[data-prompt]'))!, picture: box(q.querySelector(':scope > .visual'))!,
    entry: box(q.querySelector('[data-number-entry], .frac-entry, .time-entry, .typed-input, .choices')), done: box(done),
    header: box(q.querySelector('.q-top'))!, tools: box(q.querySelector('.q-tools')), scroll: Math.round(scrollY),
  }
})

/** Scrolls `target` into view and says whether it is then wholly on screen and not under a panel. */
async function reachable(target: Locator): Promise<boolean> {
  await target.scrollIntoViewIfNeeded({ timeout: 5000 })
  return target.evaluate(e => {
    const r = e.getBoundingClientRect()
    const onScreen = r.top >= -1 && r.bottom <= innerHeight + 1
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return onScreen && top !== null && (e === top || e.contains(top))
  })
}

/** The prompt is on screen at scroll top and not under the dock: every corner of it is the prompt's own. */
const promptClear = (page: Page): Promise<boolean> => page.locator('[data-prompt]').evaluate(e => {
  const r = e.getBoundingClientRect()
  const dock = document.querySelector('.panel-dock')?.getBoundingClientRect()
  const inks = [[r.left + 4, r.top + 4], [r.left + 4, r.bottom - 4], [r.right - 4, r.top + 4], [r.right - 4, r.bottom - 4]]
  const covered = dock ? inks.some(([x, y]) => x >= dock.left && x <= dock.right && y >= dock.top) : false
  return r.top >= 0 && r.bottom <= innerHeight && !covered
})

/**
 * The dock over its panels (final review I2 item 7): with both panels open they meet with no gap, so every point along
 * the seam, from the panels' tops to the bottom of the screen, is a panel's own (no page shows or takes a click there);
 * with the calculator alone, the dock left of it lets the page through.
 */
const dockSeam = (page: Page): Promise<{ gap: number; seamCovered: boolean; leftOfCalcIsPage: boolean | null }> => page.evaluate(() => {
  const calc = document.querySelector('.calc-panel')!.getBoundingClientRect()
  const sheet = document.querySelector('.formula-sheet')?.getBoundingClientRect()
  const inPanel = (x: number, y: number): boolean => !!document.elementFromPoint(x, y)?.closest('.tool-panel')
  if (!sheet) {
    const x = calc.left - 4
    return { gap: 0, seamCovered: true, leftOfCalcIsPage: x > 0 ? !document.elementFromPoint(x, calc.top + calc.height / 2)?.closest('.panel-dock') : null }
  }
  const ys = Array.from({ length: 9 }, (_, i) => Math.max(sheet.top, calc.top) + 1 + (i / 8) * (innerHeight - 2 - Math.max(sheet.top, calc.top)))
  const xs = [sheet.right - 1, (sheet.right + calc.left) / 2, calc.left + 1]
  return { gap: calc.left - sheet.right, seamCovered: ys.every(y => xs.every(x => inPanel(x, y))), leftOfCalcIsPage: null }
})

const toTop = (page: Page): Promise<void> => page.evaluate(() => window.scrollTo(0, 0))
const pageScroll = (page: Page): Promise<number> => page.evaluate(() => Math.round(window.scrollY))
const shot = async (page: Page, name: string): Promise<void> => { if (env.U5C_SHOTS) await page.screenshot({ path: `${env.U5C_SHOTS}/${name}.png` }) }

/** The calculator works in its panel: 12 × 3 = shows 36. The panel is wholly on screen. */
async function useCalculator(page: Page): Promise<void> {
  const panel = page.getByRole('region', { name: 'Calculator', exact: true })
  await expect(panel).toBeInViewport({ ratio: 1 })
  for (const k of ['1', '2', 'times', '3', 'equals']) await button(page, `Calculator ${k}`).click()
  await expect(page.locator('[data-calc-display]')).toHaveText('36')
  await button(page, 'Calculator clear').click()
  await expect(page.locator('[data-calc-display]')).toHaveText('0')
}

/** The key checks on one item, at the current text size: calculator, both panels, Escape, Done. */
async function keyChecks(page: Page, item: Item, label: string): Promise<string> {
  const skill = SKILLS.find(s => s.id === item.skillId)!
  await toTop(page)
  const before = await where(page)
  expect(await promptClear(page), `${label}: prompt on screen at scroll top`).toBe(true)
  const notes: string[] = []
  if (skill.calculator) {
    await button(page, 'Calculator').click()
    expect(await where(page), `${label}: nothing moves when the calculator opens`).toEqual(before)
    await useCalculator(page)
    expect(await where(page), `${label}: nothing moves while the calculator is used`).toEqual(before)
    notes.push('calculator')
  }
  if (skill.formulaSheet) {
    await button(page, 'Formula sheet').click()
    expect(await where(page), `${label}: nothing moves when the sheet opens`).toEqual(before)
    expect(await promptClear(page), `${label}: prompt clear of the open panels at scroll top`).toBe(true)
    notes.push('sheet')
  }
  // Entry and Done (or the last choice) are reached by scrolling, clear of any open panel.
  const done = item.choices ? page.locator('[data-choice]').last() : button(page, 'Done')
  expect(await reachable(done), `${label}: Done reachable`).toBe(true)
  if (!item.choices) expect(await reachable(page.locator('[data-number-entry], .frac-entry, .time-entry, .typed-input').first()), `${label}: entry reachable`).toBe(true)
  if (skill.calculator && skill.formulaSheet) {
    // One Escape closes one panel: the most recently opened (the sheet), then the calculator (Ruling G9).
    await page.locator('[data-prompt]').click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('region', { name: 'Formula sheet' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Calculator', exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('region', { name: 'Calculator', exact: true })).toHaveCount(0)
  } else {
    await page.locator('[data-prompt]').click()
    while (await page.locator('.tool-panel').count()) await page.keyboard.press('Escape')
  }
  await toTop(page)
  expect(await where(page), `${label}: nothing moved once the panels closed`).toEqual(before)
  return notes.join(' + ') || 'no tools'
}

test('with the tower at its largest, the tallest picture of every kind fits at 1366 × 650; the panels move nothing; Done is reached', async ({ page }) => {
  test.setTimeout(900_000)
  await fullTower(page)
  const candidates = [
    ...largestData(), ...itemsOf(s => s === 'data', DATA, 2),
    ...itemsOf(s => s === 'geometry', GEOMETRY, 2),
    ...itemsOf(s => s !== 'geometry' && s !== 'data', EARLIER, 2),
  ]
  // The header keeps one height: measured with the full tower against the same item before any answer would be the
  // same as the tools' height (the tower is never taller than the tool buttons).
  const started = Date.now()
  const worst = new Map<string, { item: Item; at: Where }>()
  const worstTyped = new Map<string, { item: Item; at: Where }>()
  for (const item of candidates) {
    await show(page, item)
    expect(await pageScroll(page), `${item.id}: starts at the top`).toBe(0)
    const at = await where(page)
    const kind = kindOf(item)
    expect.soft(at.prompt.top, `${item.id}: prompt on screen`).toBeGreaterThanOrEqual(0)
    // Fix round 1: the tallest thermometers (40 ticks) are drawn at full size, labels as large as the body text and ticks
    // 10 px apart; shrunk to fit beside the prompt their labels and ticks fell below legible (see the thermometer test
    // below). So a thermometer need only fit the screen on its own, and its bottom is reached by scrolling.
    if (kind === 'thermometer') expect.soft(at.picture.bottom - at.picture.top, `${item.id}: thermometer fits the screen`).toBeLessThanOrEqual(CHROMEBOOK.height)
    else expect.soft(at.picture.bottom, `${item.id} (${kind}): whole picture on screen at scroll top`).toBeLessThanOrEqual(CHROMEBOOK.height)
    if (at.tools) expect.soft(at.header.bottom - at.header.top, `${item.id}: header no taller than its tool buttons`).toBeLessThanOrEqual(at.tools.bottom - at.tools.top + 1)
    if (!worst.has(kind) || at.picture.bottom > worst.get(kind)!.at.picture.bottom) worst.set(kind, { item, at })
    if (!item.choices && (!worstTyped.has(kind) || at.picture.bottom > worstTyped.get(kind)!.at.picture.bottom)) worstTyped.set(kind, { item, at })
  }
  log(`swept ${candidates.length} items in ${((Date.now() - started) / 1000).toFixed(0)} s`)
  const kinds = [...DATA, ...GEOMETRY, ...EARLIER]
  expect(kinds.filter(k => !worst.has(k)), 'every picture kind has a real item').toEqual([])

  const report = [`${candidates.length} items, ${ANSWERED} blocks in the tower; header ${worst.get('dataTable')!.at.header.top}–${worst.get('dataTable')!.at.header.bottom}`]
  for (const kind of kinds) {
    const { item, at } = worst.get(kind)!
    report.push(`${kind} tallest [${item.id}]: prompt ${at.prompt.top}–${at.prompt.bottom}, picture ${at.picture.top}–${at.picture.bottom} (${at.picture.bottom - at.picture.top} px)`)
  }
  for (const kind of kinds) {
    const pick = worstTyped.get(kind) ?? worst.get(kind)!
    await show(page, pick.item)
    const tools = await keyChecks(page, pick.item, `${kind} [${pick.item.id}]`)
    const at = await where(page)
    report.push(`${kind} checked [${pick.item.id}] (${tools}): picture bottom ${at.picture.bottom}, Done ${at.done?.top}–${at.done?.bottom}`)
    if (kind === 'pieChart') await shot(page, 'tallest-pie-full-tower')
  }
  // The same key checks at the largest text size. The picture itself may run below the screen there (it is reached by
  // scrolling); the prompt, the panels, the entry and Done are checked as at normal text.
  for (const kind of kinds) {
    const pick = worstTyped.get(kind) ?? worst.get(kind)!
    await show(page, pick.item, { textSize: 'xl' })
    const tools = await keyChecks(page, pick.item, `xl ${kind} [${pick.item.id}]`)
    const at = await where(page)
    report.push(`xl ${kind} [${pick.item.id}] (${tools}): prompt ${at.prompt.top}–${at.prompt.bottom}, picture ${at.picture.top}–${at.picture.bottom}, Done ${at.done?.top}–${at.done?.bottom}`)
  }
  log(report.join('\n'))
})

test('the calculator panel and both panels at normal and xl text: nothing moves, the prompt stays in view, keys work (screenshots)', async ({ page }) => {
  test.setTimeout(180_000)
  await fullTower(page)
  // The tallest real cylinder picture of the formula-sheet skill, a typed item: calculator and sheet both on offer.
  const cylinders = itemsOf(s => s === 'geometry', ['solid'], 6).filter(it => it.skillId === 'formula-sheet' && !it.choices)
  const item = cylinders[0]
  const report: string[] = []
  for (const size of ['normal', 'large', 'xl'] as const) {
    await show(page, item, { textSize: size })
    const before = await where(page)
    expect(await promptClear(page), `${size}: prompt at scroll top`).toBe(true)
    expect(before.header.bottom - before.header.top, `${size}: header no taller than its tools`).toBeLessThanOrEqual(before.tools!.bottom - before.tools!.top + 1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${size}: no sideways scrolling`).toBe(true)

    await button(page, 'Calculator').click()
    await expect(page.getByRole('region', { name: 'Calculator', exact: true }).locator('[data-panel-body]')).toBeFocused()
    expect(await where(page), `${size}: the calculator moves nothing`).toEqual(before)
    expect(await promptClear(page), `${size}: prompt clear of the calculator`).toBe(true)
    await useCalculator(page)
    // The longest message wraps inside the display; the keys do not move.
    const keyAt = async () => (await button(page, 'Calculator 7').boundingBox())!
    const seven = await keyAt()
    for (const k of ['0', 'minus', '5', 'equals', 'square root']) await button(page, `Calculator ${k}`).click()
    await expect(page.locator('[data-calc-display]')).toHaveText('Can’t take the root of a negative')
    expect(await keyAt(), `${size}: the keys stay put when a message wraps`).toEqual(seven)
    expect(await page.locator('[data-calc-display]').evaluate(e => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1)).toBe(true)
    // Twelve digits fit the display.
    for (const k of ['clear', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2']) await button(page, `Calculator ${k}`).click()
    await expect(page.locator('[data-calc-display]')).toHaveText('123456789012')
    expect(await page.locator('[data-calc-display]').evaluate(e => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1), `${size}: 12 digits fit`).toBe(true)
    expect((await dockSeam(page)).leftOfCalcIsPage, `${size}: the dock left of the calculator lets the page through`).not.toBe(false)
    const calcBox = (await page.locator('.calc-panel').boundingBox())!
    const key = (await button(page, 'Calculator 5').boundingBox())!
    if (size === 'normal') await shot(page, 'calculator-open')

    await button(page, 'Formula sheet').click()
    await expect(page.locator('[data-sheet-body]')).toBeFocused()
    expect(await where(page), `${size}: both panels move nothing`).toEqual(before)
    expect(await promptClear(page), `${size}: prompt clear of both panels at scroll top`).toBe(true)
    await expect(page.locator('.calc-panel')).toBeInViewport({ ratio: 1 })
    expect((await page.locator('.calc-panel').boundingBox())!, `${size}: the calculator stays put when the sheet opens`).toEqual(calcBox)
    await expect(page.locator('[data-sheet-line]').first()).toBeInViewport({ ratio: 1 })
    const seam = await dockSeam(page)
    expect(Math.abs(seam.gap), `${size}: the sheet meets the calculator with no gap`).toBeLessThanOrEqual(0.5)
    expect(seam.seamCovered, `${size}: nothing of the page shows or is clickable between the panels`).toBe(true)
    const sheetBox = (await page.locator('.formula-sheet').boundingBox())!
    if (size === 'normal') await shot(page, 'both-panels-open')
    if (size === 'xl') await shot(page, 'both-panels-open-xl')
    expect(await reachable(page.locator('[data-number-entry]')), `${size}: entry reachable`).toBe(true)
    expect(await reachable(button(page, 'Done')), `${size}: Done reachable`).toBe(true)
    await toTop(page)
    report.push(`${size}: prompt ${before.prompt.top}–${before.prompt.bottom}, picture ${before.picture.top}–${before.picture.bottom}, Done ${before.done!.top}–${before.done!.bottom}; ` +
      `calculator ${calcBox.width.toFixed(0)} × ${calcBox.height.toFixed(0)} at x ${calcBox.x.toFixed(0)} (keys ${key.width.toFixed(0)} × ${key.height.toFixed(0)}); sheet ${sheetBox.width.toFixed(0)} wide beside it`)

    // One Escape closes one panel: focus in the sheet closes the sheet; the next closes the calculator.
    await page.keyboard.press('Escape')
    await expect(page.locator('.formula-sheet')).toHaveCount(0)
    await expect(button(page, 'Formula sheet')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.locator('.calc-panel')).toHaveCount(0)
    expect(await where(page), `${size}: nothing moved after both closed`).toEqual(before)
  }
  log(`${item.id}: "${item.prompt}"\n${report.join('\n')}`)
})

test('on a short window the calculator keys stay at least 24 px tall and the panel body scrolls to every key (final review I2 item 9)', async ({ page }) => {
  test.setTimeout(120_000)
  await fullTower(page)
  const item = itemsOf(s => s === 'geometry', ['solid'], 6).filter(it => it.skillId === 'formula-sheet' && !it.choices)[0]
  const report: string[] = []
  for (const [height, size] of [[360, 'normal'], [360, 'xl'], [650, 'normal'], [650, 'xl']] as const) {
    await page.setViewportSize({ width: CHROMEBOOK.width, height })
    await show(page, item, { textSize: size })
    await button(page, 'Calculator').click()
    const keys = page.locator('.calc-keys > button')
    const heights = await keys.evaluateAll(bs => bs.map(b => b.getBoundingClientRect().height))
    expect(Math.min(...heights), `${height} px, ${size}: every key at least 24 px tall`).toBeGreaterThanOrEqual(24)
    // The last key is reached by scrolling the panel body, and works.
    for (const k of ['3', 'times', '2', 'equals']) {
      const key = button(page, `Calculator ${k}`)
      await key.scrollIntoViewIfNeeded()
      expect(await key.evaluate(e => {
        const r = e.getBoundingClientRect()
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return top !== null && (e === top || e.contains(top))
      }), `${height} px, ${size}: Calculator ${k} reachable`).toBe(true)
      await key.click()
    }
    await expect(page.locator('[data-calc-display]')).toHaveText('6')
    report.push(`${height} px, ${size}: keys ${Math.min(...heights).toFixed(1)} px tall`)
    await button(page, 'Close calculator').click()
  }
  await page.setViewportSize(CHROMEBOOK)
  log(report.join('\n'))
})

test('a new question and a reload start at the top of the page', async ({ page }) => {
  test.setTimeout(120_000)
  await fullTower(page)
  const [item] = itemsOf(s => s === 'geometry', ['solid'], 6).filter(it => it.skillId === 'formula-sheet' && !it.choices)
  await show(page, item, { textSize: 'xl' })
  const bottom = (): Promise<void> => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))

  await bottom()
  expect(await pageScroll(page)).toBeGreaterThan(100)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', item.id)
  await expect.poll(() => pageScroll(page)).toBe(0)
  await page.waitForTimeout(300)
  expect(await pageScroll(page), 'still at the top once the page has settled').toBe(0)

  await bottom()
  expect(await pageScroll(page)).toBeGreaterThan(100)
  await page.waitForTimeout(420)
  const idk = button(page, 'I don’t know this yet')
  await idk.click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
  await expect.poll(() => pageScroll(page)).toBe(0)
  await page.waitForTimeout(300)
  expect(await pageScroll(page), 'still at the top once the next question has settled').toBe(0)
  await expect(page.getByRole('img', { name: `${ANSWERED + 1} blocks built` })).toBeVisible()
})

test('the tallest thermometer keeps legible labels and ticks at every text size (fix round 1); screenshots', async ({ page }) => {
  test.setTimeout(120_000)
  await fullTower(page)
  // The tallest real thermometer: the most ticks.
  const ticks = (it: Item): number => { const v = it.visual as { min: number; max: number; step: number }; return (v.max - v.min) / v.step }
  const item = itemsOf(s => s !== 'geometry' && s !== 'data', ['thermometer'], 60).sort((a, b) => ticks(b) - ticks(a))[0]
  const report: string[] = []
  for (const size of ['normal', 'large', 'xl'] as const) {
    await show(page, item, { textSize: size })
    const svg = page.locator('svg.thermometer')
    await svg.scrollIntoViewIfNeeded()
    const m = await svg.evaluate(e => {
      const body = parseFloat(getComputedStyle(document.body).fontSize)
      const label = Math.min(...[...e.querySelectorAll('text')].slice(1).map(t => t.getBoundingClientRect().height))
      const ys = [...e.querySelectorAll('[data-tick]')].map(t => t.getBoundingClientRect().top).sort((a, b) => a - b)
      const gap = Math.min(...ys.slice(1).map((y, i) => y - ys[i]))
      const scale = (e as SVGSVGElement).getScreenCTM()!.a
      return { body, label, gap, scale, height: e.getBoundingClientRect().height }
    })
    report.push(`${size}: ${ticks(item)} ticks; drawing ${m.height.toFixed(0)} px tall, scale ${m.scale.toFixed(2)}; label boxes ${m.label.toFixed(1)} px (body text ${m.body} px); ticks ${m.gap.toFixed(1)} px apart`)
    // Labels drawn at 20 units: at least the body text's size (scale ≥ body ÷ 20), so the text-size setting still applies.
    expect(20 * m.scale, `${size}: label font at least the body text`).toBeGreaterThanOrEqual(m.body - 0.5)
    // The renderer's minimum: 10 units, at least 8 px, between ticks.
    expect(m.gap, `${size}: ticks at least 8 px apart`).toBeGreaterThanOrEqual(8)
    // At normal text the whole drawing fits the screen on its own; at larger text it is taller (as before U5-4) and its
    // ends are reached by scrolling.
    if (size === 'normal') {
      expect(m.height, `${size}: the thermometer fits the screen on its own`).toBeLessThanOrEqual(CHROMEBOOK.height)
      await expect(svg).toBeInViewport({ ratio: 0.99 }) // sub-pixel layout
    }
    if (env.U5C_SHOTS) await page.screenshot({ path: `${env.U5C_SHOTS}/thermometer-${size}.png` })
  }
  log(`${item.id}\n${report.join('\n')}`)
})
