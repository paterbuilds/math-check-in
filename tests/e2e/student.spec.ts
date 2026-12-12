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

/** Puts `item` in place of the saved question, as if the engine had served it (fractions come after whole numbers). */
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

const lastResponse = (page: Page): Promise<{ itemId: string; given: string; correct: boolean; note?: string }> => page.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open('ged-math-diagnostic')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const req = open.result.transaction('responses').objectStore('responses').getAll()
    req.onsuccess = () => { const all = req.result.sort((a, b) => a.at - b.at); resolve(all[all.length - 1]); open.result.close() }
    req.onerror = () => reject(req.error)
  }
}))

test('a fraction item is answered on the fraction pad, and a reload mid-question keeps it', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await answerOne(page)

  const item = {
    id: 'frac-add-sub-mixed.symbolic:3', skillId: 'frac-add-sub-mixed', templateId: 'frac-add-sub-mixed.symbolic', seed: 3, format: 'symbolic',
    prompt: '1 1/4 + 1/2 = ?', speak: 'one and one fourth plus one half equals what?',
    answer: { kind: 'fraction', value: { whole: 1, num: 3, den: 4 } },
  }
  await setPending(page, item)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', item.id)
  await expect(page.locator('[data-prompt] .frac')).toHaveCount(2)

  // Half-filled, then the page reloads: the same question comes back.
  await page.waitForTimeout(450)
  await page.getByRole('button', { name: '1', exact: true }).click()
  await page.getByRole('button', { name: 'Next box' }).click()
  await page.getByRole('button', { name: '3', exact: true }).click()
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', item.id)
  expect(await countResponses(page)).toBe(1)

  await page.waitForTimeout(450)
  await page.getByRole('button', { name: /^Whole number/ }).click()
  await page.getByRole('button', { name: '1', exact: true }).click()
  await page.getByRole('button', { name: 'Next box' }).click()
  await page.getByRole('button', { name: '3', exact: true }).click()
  await page.getByRole('button', { name: 'Next box' }).click()
  await page.getByRole('button', { name: '4', exact: true }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
  expect(await countResponses(page)).toBe(2)
  expect(await lastResponse(page)).toMatchObject({ itemId: item.id, given: '1 3/4', correct: true })
})

test('a money item and a time item are answered on their pads, and a reload mid-question keeps the item', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await answerOne(page)

  const money = {
    id: 'money-change.visual:9', skillId: 'money-change', templateId: 'money-change.visual', seed: 9, format: 'visual',
    prompt: 'A lunch costs $7.50. You pay with the money shown. How much change should you get?',
    speak: 'A lunch costs seven dollars and fifty cents. You pay with the money shown. How much change should you get?',
    answer: { kind: 'money', cents: 1250 }, visual: { kind: 'money', bills: [2000], coins: [] }, operands: { a: 2000, b: 750, op: '-' },
  }
  await setPending(page, money)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', money.id)
  await expect(page.locator('svg.money')).toBeVisible()

  // Half-typed, then the page reloads: the same question comes back, with nothing recorded.
  await page.waitForTimeout(450)
  await page.getByRole('button', { name: '1', exact: true }).click()
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', money.id)
  expect(await countResponses(page)).toBe(1)

  await page.waitForTimeout(450)
  for (const k of ['1', '2', 'Decimal point', '5']) await page.getByRole('button', { name: k, exact: true }).click()
  await expect(page.locator('[data-money-entry]')).toHaveText('$12.5')
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', money.id)
  expect(await countResponses(page)).toBe(2)
  expect(await lastResponse(page)).toMatchObject({ itemId: money.id, given: '12.50', correct: true })

  const time = {
    id: 'time-read.visual:4', skillId: 'time-read', templateId: 'time-read.visual', seed: 4, format: 'visual',
    prompt: 'What time does the clock show?', speak: 'What time does the clock show?',
    answer: { kind: 'time', hours: 2, minutes: 45, mode: 'clock' }, visual: { kind: 'clock', hours: 2, minutes: 45 },
  }
  await setPending(page, time)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', time.id)
  await expect(page.locator('svg.clock')).toBeVisible()
  await page.waitForTimeout(450)
  await page.getByRole('button', { name: '2', exact: true }).click()
  await page.getByRole('button', { name: 'Next box' }).click()
  await page.getByRole('button', { name: '4', exact: true }).click()
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', time.id)
  expect(await countResponses(page)).toBe(2)

  await page.waitForTimeout(450)
  await page.getByRole('button', { name: '2', exact: true }).click()
  await page.getByRole('button', { name: 'Next box' }).click()
  await page.getByRole('button', { name: '4', exact: true }).click()
  await page.getByRole('button', { name: '5', exact: true }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', time.id)
  expect(await countResponses(page)).toBe(3)
  expect(await lastResponse(page)).toMatchObject({ itemId: time.id, given: '2:45', correct: true })
})

test('a decimal item is answered on the shared number pad, and a reload mid-question keeps it', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await answerOne(page)

  const item = {
    id: 'dec-add-sub.symbolic:5', skillId: 'dec-add-sub', templateId: 'dec-add-sub.symbolic', seed: 5, format: 'symbolic',
    prompt: '2.5 + 1.25 = ?', speak: 'two point five plus one point two five equals what?',
    answer: { kind: 'decimal', units: 375, places: 2 },
    decOperands: { a: { units: 25, places: 1 }, b: { units: 125, places: 2 }, op: '+' },
  }
  await setPending(page, item)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', item.id)
  await expect(page.locator('.typed-input')).toHaveCount(0)

  // Half-typed, then the page reloads: the same question comes back, with nothing recorded.
  await page.waitForTimeout(450)
  for (const k of ['3', 'Decimal point']) await page.getByRole('button', { name: k, exact: true }).click()
  await expect(page.locator('[data-number-entry]')).toHaveText('3.')
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', item.id)
  await expect(page.locator('[data-number-entry]')).toHaveText('')
  expect(await countResponses(page)).toBe(1)

  await page.waitForTimeout(450)
  // A fourth place and a second point are refused.
  for (const k of ['3', 'Decimal point', '7', '5', '0', '1', 'Decimal point']) await page.getByRole('button', { name: k, exact: true }).click()
  await expect(page.locator('[data-number-entry]')).toHaveText('3.750')
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
  expect(await countResponses(page)).toBe(2)
  expect(await lastResponse(page)).toMatchObject({ itemId: item.id, given: '3.75', correct: true })
})

test('a percent item is answered on the % pad with the calculator, a reload mid-question keeps it, and no-calculator skills show none', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await answerOne(page)

  const change = {
    id: 'pct-change.symbolic:9', skillId: 'pct-change', templateId: 'pct-change.symbolic', seed: 9, format: 'symbolic',
    prompt: 'A monthly bill goes from $54.00 to $52.65. What is the percent decrease?',
    speak: 'A monthly bill goes from fifty-four dollars to fifty-two dollars and sixty-five cents. What is the percent decrease?',
    answer: { kind: 'decimal', units: 25, places: 1, percent: true },
    ratioPctOperands: { kind: 'changePct', from: { units: 5400, places: 2 }, to: { units: 5265, places: 2 } },
  }
  await setPending(page, change)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', change.id)

  // pct-change has the calculator: (54 − 52.65) ÷ 54 × 100 = 2.5.
  await page.getByRole('button', { name: 'Calculator', exact: true }).click()
  const calc = ['5', '4', 'minus', '5', '2', 'point', '6', '5', 'divide', '5', '4', 'times', '1', '0', '0', 'equals']
  for (const k of calc) await page.getByRole('button', { name: `Calculator ${k}`, exact: true }).click()
  await expect(page.locator('[data-calc-display]')).toHaveText('2.5')

  // Half-typed on the % pad, then the page reloads: the same question comes back, with nothing recorded.
  await page.waitForTimeout(450)
  for (const k of ['2', 'Decimal point']) await page.getByRole('button', { name: k, exact: true }).click()
  await expect(page.locator('[data-number-entry]')).toHaveText('2.%')
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', change.id)
  await expect(page.locator('[data-number-entry]')).toHaveText(/^%?$/)
  expect(await countResponses(page)).toBe(1)

  await page.waitForTimeout(450)
  // A third decimal place is refused on the % pad.
  for (const k of ['2', 'Decimal point', '5', '0', '1']) await page.getByRole('button', { name: k, exact: true }).click()
  await expect(page.locator('[data-number-entry]')).toHaveText('2.50%')
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', change.id)
  expect(await countResponses(page)).toBe(2)
  expect(await lastResponse(page)).toMatchObject({ itemId: change.id, given: '2.5%', correct: true })

  const of = {
    id: 'pct-of-number.symbolic:108', skillId: 'pct-of-number', templateId: 'pct-of-number.symbolic', seed: 108, format: 'symbolic',
    prompt: 'What is 75% of 60?', speak: 'What is seventy-five percent of sixty?',
    answer: { kind: 'decimal', units: 45, places: 0 },
    ratioPctOperands: { kind: 'pctOf', p: { units: 75, places: 0 }, whole: { units: 60, places: 0 } },
  }
  await setPending(page, of)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', of.id)
  await expect(page.getByRole('button', { name: 'Calculator', exact: true })).toHaveCount(0)
})

test('Negatives items are answered with the "−" key, a positive one without it, and items outside Negatives have no "−" key', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await answerOne(page)
  const minus = page.getByRole('button', { name: 'Negative sign', exact: true })

  const whole = {
    id: 'neg-add.symbolic:3', skillId: 'neg-add', templateId: 'neg-add.symbolic', seed: 3, format: 'symbolic',
    prompt: 'What is −8 + 3?', speak: 'What is negative eight plus three?', answer: { kind: 'number', value: -5 }, signed: true,
    signedOperands: { a: { neg: true, d: { units: 8, places: 0 } }, b: { neg: false, d: { units: 3, places: 0 } }, op: '+' },
  }
  await setPending(page, whole)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', whole.id)

  // Half-typed with the sign, then the page reloads: the same question comes back, with nothing recorded.
  await page.waitForTimeout(450)
  await minus.click()
  await page.getByRole('button', { name: '5', exact: true }).click()
  await expect(page.locator('.typed-input')).toHaveValue('−5')
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', whole.id)
  await expect(page.locator('.typed-input')).toHaveValue('')
  expect(await countResponses(page)).toBe(1)

  await page.waitForTimeout(450)
  // "5" then "−" puts the sign first.
  await page.getByRole('button', { name: '5', exact: true }).click()
  await minus.click()
  await expect(page.locator('.typed-input')).toHaveValue('−5')
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', whole.id)
  expect(await lastResponse(page)).toMatchObject({ itemId: whole.id, given: '-5', correct: true })

  const money = {
    id: 'neg-dec-add-sub.word:5', skillId: 'neg-dec-add-sub', templateId: 'neg-dec-add-sub.word', seed: 5, format: 'word',
    prompt: 'Your bank balance is $17.50. You pay a $60.00 bill. What is your balance now?',
    speak: 'Your bank balance is seventeen dollars and fifty cents. You pay a sixty dollar bill. What is your balance now?',
    answer: { kind: 'money', cents: 4250, negative: true }, signed: true,
    signedOperands: { a: { neg: false, d: { units: 1750, places: 2 } }, b: { neg: false, d: { units: 6000, places: 2 } }, op: '-' },
  }
  await setPending(page, money)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', money.id)
  await page.waitForTimeout(450)
  await minus.click()
  for (const k of ['4', '2', 'Decimal point', '5']) await page.getByRole('button', { name: k, exact: true }).click()
  await expect(page.locator('[data-money-entry]')).toHaveText('−$42.5')
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', money.id)
  expect(await lastResponse(page)).toMatchObject({ itemId: money.id, given: '-42.50', correct: true })

  // A positive Negatives answer: the "−" key is still there, and is not needed.
  const thermo = {
    id: 'neg-meaning.visual:7', skillId: 'neg-meaning', templateId: 'neg-meaning.visual', seed: 7, format: 'visual',
    prompt: 'What temperature does the thermometer show, in degrees Fahrenheit?',
    speak: 'What temperature does the thermometer show, in degrees Fahrenheit?',
    answer: { kind: 'number', value: 14 }, signed: true,
    visual: { kind: 'thermometer', unit: 'F', min: -20, max: 40, step: 2, labelEvery: 10, value: 14 },
  }
  await setPending(page, thermo)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', thermo.id)
  await expect(page.locator('svg.thermometer')).toBeVisible()
  await expect(page.locator('svg.thermometer')).toHaveAttribute('aria-label', 'Thermometer in degrees Fahrenheit')
  await expect(minus).toBeVisible()
  await page.waitForTimeout(450)
  for (const k of ['1', '4']) await page.getByRole('button', { name: k, exact: true }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', thermo.id)
  expect(await lastResponse(page)).toMatchObject({ itemId: thermo.id, given: '14', correct: true })

  // A decimal item outside Negatives: no "−" key.
  const dec = {
    id: 'dec-add-sub.symbolic:5', skillId: 'dec-add-sub', templateId: 'dec-add-sub.symbolic', seed: 5, format: 'symbolic',
    prompt: '2.5 + 1.25 = ?', speak: 'two point five plus one point two five equals what?',
    answer: { kind: 'decimal', units: 375, places: 2 },
    decOperands: { a: { units: 25, places: 1 }, b: { units: 125, places: 2 }, op: '+' },
  }
  await setPending(page, dec)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', dec.id)
  await expect(page.getByRole('button', { name: 'Decimal point', exact: true })).toBeVisible()
  await expect(minus).toHaveCount(0)
  expect(await countResponses(page)).toBe(4)
})

test('a scientific-notation item is answered on the pad, and a reload mid-question keeps it', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await answerOne(page)

  const item = {
    id: 'sci-notation.toStandard:9', skillId: 'sci-notation', templateId: 'sci-notation.toStandard', seed: 9, format: 'symbolic',
    prompt: 'Write 3.2 × 10⁻⁵ as a regular number.', speak: 'Write three point two times ten to the negative fifth power as a regular number.',
    answer: { kind: 'decimal', units: 32, places: 6 }, padPlaces: 6, expOperands: { mantissa: { units: 32, places: 1 }, exp: -5 },
  }
  await setPending(page, item)
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', item.id)
  await expect(page.locator('[data-prompt] sup')).toHaveText('−5')
  await expect(page.getByRole('button', { name: 'Calculator', exact: true })).toHaveCount(0)

  // Half-typed, then the page reloads: the same question comes back, with nothing recorded.
  await page.waitForTimeout(450)
  for (const k of ['0', 'Decimal point', '0', '0']) await page.getByRole('button', { name: k, exact: true }).click()
  await expect(page.locator('[data-number-entry]')).toHaveText('0.00')
  await page.reload()
  await expect(question(page)).toHaveAttribute('data-item-id', item.id)
  await expect(page.locator('[data-number-entry]')).toHaveText('')
  expect(await countResponses(page)).toBe(1)

  await page.waitForTimeout(450)
  // Six places are taken; a seventh is refused.
  for (const k of ['0', 'Decimal point', '0', '0', '0', '0', '3', '2', '5']) await page.getByRole('button', { name: k, exact: true }).click()
  await expect(page.locator('[data-number-entry]')).toHaveText('0.000032')
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
  expect(await countResponses(page)).toBe(2)
  expect(await lastResponse(page)).toMatchObject({ itemId: item.id, given: '0.000032', correct: true })
})

test('the largest tile square and cube fit a Chromebook screen above the pad', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 })
  await page.goto('/')
  await page.getByLabel('Student’s first name').fill('Sam')
  await page.getByLabel('Teacher PIN (4 digits)').fill('1234')
  await page.getByLabel('Type the PIN again').fill('1234')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await answerOne(page)

  const items = [
    { id: 'sqrt.visual:3', skillId: 'sqrt', templateId: 'sqrt.visual', seed: 3, format: 'visual',
      prompt: 'This square is made of 100 tiles. What is √100?', speak: 'This square is made of one hundred tiles. What is the square root of one hundred?',
      answer: { kind: 'number', value: 10 }, visual: { kind: 'tileSquare', side: 10 }, expOperands: { base: 10, exp: 2 } },
    { id: 'exp-meaning.visual:4', skillId: 'exp-meaning', templateId: 'exp-meaning.visual', seed: 4, format: 'visual',
      prompt: 'This cube of blocks shows 5³. Fill in the missing number: 5³ = 5 × 5 × ?',
      speak: 'This cube of blocks shows five to the third power. Fill in the missing number: five to the third power equals five times five times what number?',
      answer: { kind: 'number', value: 5 }, visual: { kind: 'tileSquare', side: 5, cube: true }, expOperands: { base: 5, exp: 3 } },
  ]
  for (const [i, item] of items.entries()) {
    await setPending(page, item)
    await page.reload()
    await expect(question(page)).toHaveAttribute('data-item-id', item.id)
    const svg = page.locator('svg.tile-square')
    await expect(svg).toHaveAttribute('aria-label', item.visual.cube ? 'Cube made of blocks' : 'Square made of tiles')
    const box = (await svg.boundingBox())!
    const done = (await page.getByRole('button', { name: 'Done' }).boundingBox())!
    console.log(`${item.id}: ${box.width.toFixed(0)} × ${box.height.toFixed(0)} px, bottom at ${(box.y + box.height).toFixed(0)} of 650; Done button bottom at ${(done.y + done.height).toFixed(0)}`)
    expect(box.height).toBeLessThanOrEqual(260)
    // The whole picture is on screen at the top of the question.
    expect(box.y + box.height).toBeLessThanOrEqual(650)
    await page.waitForTimeout(450)
    for (const k of String(item.answer.value)) await page.getByRole('button', { name: k, exact: true }).click()
    await page.getByRole('button', { name: 'Done' }).click()
    await expect(question(page)).not.toHaveAttribute('data-item-id', item.id)
    expect(await countResponses(page)).toBe(2 + i)
  }
})
