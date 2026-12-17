import { describe, expect, test } from 'vitest'
import { classifyError } from '../../src/domain/errors/classify'
import { apply } from '../../src/domain/items/facts'
import { generateItem, registerAllTemplates } from '../../src/domain/items'
import { parseDecimal, parseFraction, parseMoney } from '../../src/domain/answers'
import { decAdd, decCmp, decDiv, decMul, decSub } from '../../src/domain/decimals'
import { addF, divF, mulF, subF } from '../../src/domain/fractions'
import type { Dec, Frac, Item, Op } from '../../src/domain/types'
import { readSigned, sAbs, sCalc, sExpr, signedTypedMade } from '../../src/domain/items/negativeCommon'
import type { SKind } from '../../src/domain/items/negativeCommon'
import { sdec } from '../../src/domain/signedDec'
import type { SDec } from '../../src/domain/signedDec'
import { decEq as decEqT, decLabel, decShift as decShiftT } from '../../src/domain/decimals'
import { scisIn, sciValue as sciValueT } from '../../src/domain/items/sciNotation'
import { evalExpr } from '../../src/domain/items/wholeOpsCommon'

const typed = (a: number, b: number, op: Op, skillId: string): Item => ({
  id: 't', skillId, format: 'symbolic', prompt: `${a} ${op} ${b} = ?`, speak: '',
  answer: { kind: 'number', value: apply(a, b, op) }, operands: { a, b, op }, seed: 1, templateId: 't',
})
const add = (a: number, b: number): Item => typed(a, b, '+', 'add-multidigit')
const mul = (a: number, b: number): Item => typed(a, b, '×', 'mul-multidigit')
const digitsItem = (s: string): Item => ({
  id: 'd', skillId: 'write-numbers', format: 'word', prompt: '', speak: '', answer: { kind: 'digits', value: s }, seed: 1, templateId: 'd',
})

describe('classifyError', () => {
  test('regrouping: carry dropped', () => expect(classifyError(add(47, 38), '75')).toBe('regrouping'))
  test('regrouping: borrow skipped in subtraction', () => expect(classifyError(typed(52, 38, '-', 'sub-multidigit'), '26')).toBe('regrouping'))
  test('placeValue: partial products not shifted', () => expect(classifyError(mul(23, 14), '115')).toBe('placeValue'))
  test('placeValue: shifted by ten', () => expect(classifyError(add(47, 38), '850')).toBe('placeValue'))
  test('fact: one fact off (factSlip)', () => expect(classifyError(mul(7, 8), '63')).toBe('fact'))
  test('fact: one row off in a single-digit fact', () => expect(classifyError(mul(7, 8), '48')).toBe('fact'))
  test('concept: different operation', () => expect(classifyError(add(47, 38), '9')).toBe('concept'))
  test('concept: multiplied instead of added', () => expect(classifyError(add(47, 38), '1786')).toBe('concept'))
  test('lostTrack: far fewer digits', () => expect(classifyError(mul(4821, 3076), '48')).toBe('lostTrack'))
  test('lostTrack: empty or unparseable', () => {
    expect(classifyError(add(47, 38), '')).toBe('lostTrack')
    expect(classifyError(add(47, 38), 'abc')).toBe('lostTrack')
  })
  test('unknown: nothing matches', () => expect(classifyError(add(47, 38), '91')).toBe('unknown'))
  test('typed number with a comma is parsed', () => expect(classifyError(add(47, 38), '8,50')).toBe('placeValue'))
  test('a check never matches the correct answer itself', () => {
    // 12 + 13: no carry happens, so noCarry equals the correct answer
    expect(classifyError(add(12, 13), '25')).toBe('unknown')
  })
  test('digits items: dropped zero, extra zero, shift', () => {
    expect(classifyError(digitsItem('4006'), '406')).toBe('placeValue')
    expect(classifyError(digitsItem('4006'), '40006')).toBe('placeValue')
    expect(classifyError(digitsItem('4006'), '40060')).toBe('placeValue')
    expect(classifyError(digitsItem('4006'), '4')).toBe('lostTrack')
    expect(classifyError(digitsItem('4006'), '04006')).toBe('placeValue')
    expect(classifyError(digitsItem('4006'), '4060')).toBe('unknown')
  })
  test('choice items use the chosen choice error', () => {
    const item: Item = { ...digitsItem('1'), answer: { kind: 'choice', choiceId: 'a' }, choices: [{ id: 'a', label: '1' }, { id: 'b', label: '2', error: 'fact' }, { id: 'c', label: '3' }] }
    expect(classifyError(item, 'b')).toBe('fact')
    expect(classifyError(item, 'c')).toBe('unknown')
    expect(classifyError(item, 'zzz')).toBe('unknown')
  })
})

describe('generated typed items carry operands', () => {
  registerAllTemplates()
  const skills = ['add-facts', 'sub-facts', 'mul-facts', 'div-facts', 'add-multidigit', 'sub-multidigit', 'sub-across-zeros', 'mul-multidigit', 'div-long']
  test('operands are set and match the answer key', () => {
    let seen = 0
    for (const skillId of skills) {
      for (let seed = 1; seed <= 40; seed++) {
        const item = generateItem(skillId, { seed, choices: 3 })
        if (item.answer.kind !== 'number') continue
        seen++
        expect(item.operands, `${item.id}`).toBeDefined()
        const { a, b, op } = item.operands!
        expect(apply(a, b, op), `${item.id}`).toBe(item.answer.value)
      }
    }
    expect(seen).toBeGreaterThan(100)
  })
})

describe('classifyError: fractions', () => {
  const F = (whole: number, num: number, den: number): Frac => ({ whole, num, den })
  const fracItem = (value: Frac, extra: Partial<Extract<Item['answer'], { kind: 'fraction' }>> = {}, ops?: Item['fracOperands']): Item => ({
    id: 'f', skillId: 'frac-add-sub-unlike', format: 'symbolic', prompt: '', speak: '',
    answer: { kind: 'fraction', value, ...extra }, ...(ops ? { fracOperands: ops } : {}), seed: 1, templateId: 'f',
  })
  const op = (a: Frac, b: Frac, o: Op): Item => {
    const v = { '+': addF, '-': subF, '×': mulF, '÷': divF }[o](a, b)
    return fracItem(v, {}, { a, b, op: o })
  }

  test('added across is wholeNumberThinking', () => {
    expect(classifyError(op(F(0, 1, 2), F(0, 1, 3), '+'), '2/5')).toBe('wholeNumberThinking')
    expect(classifyError(op(F(0, 2, 5), F(0, 3, 6), '+'), '5/11')).toBe('wholeNumberThinking')
  })
  test('subtracted across is wholeNumberThinking', () => expect(classifyError(op(F(0, 3, 4), F(0, 1, 2), '-'), '2/2')).toBe('wholeNumberThinking'))
  test('inverting the dividend is wholeNumberThinking (R4)', () => expect(classifyError(op(F(0, 2, 3), F(0, 4, 5), '÷'), '6/5')).toBe('wholeNumberThinking'))
  test('unparsable or empty is lostTrack', () => {
    expect(classifyError(op(F(0, 1, 2), F(0, 1, 3), '+'), '')).toBe('lostTrack')
    expect(classifyError(op(F(0, 1, 2), F(0, 1, 3), '+'), 'x/y')).toBe('lostTrack')
  })
  test('not simplified where required is concept', () => expect(classifyError(fracItem(F(0, 3, 4), { mustSimplify: true }), '6/8')).toBe('concept'))
  test('the wrong form is concept (R5)', () => expect(classifyError(fracItem(F(1, 3, 4), { form: 'mixed' }), '7/4')).toBe('concept'))
  test('a different operation is concept', () => expect(classifyError(op(F(0, 2, 3), F(0, 3, 4), '×'), '17/12')).toBe('concept'))
  test('one fact off by one is fact', () => expect(classifyError(op(F(0, 1, 4), F(0, 1, 6), '+'), '11/24')).toBe('fact'))
  test('no match is unknown', () => expect(classifyError(op(F(0, 1, 4), F(0, 1, 6), '+'), '9/10')).toBe('unknown'))
  test('without operands only the form checks apply', () => expect(classifyError(fracItem(F(0, 3, 4)), '1/2')).toBe('unknown'))

  test('every tagged operation distractor, typed as text, classifies to its own tag', () => {
    const unmatched: string[] = []
    let checked = 0
    for (const skillId of ['frac-add-sub-like', 'frac-add-sub-unlike', 'frac-add-sub-mixed', 'frac-multiply', 'frac-divide']) {
      for (let seed = 1; seed <= 300; seed++) {
        const item = generateItem(skillId, { seed, choices: 4 })
        if (item.answer.kind !== 'choice' || !item.fracOperands) continue
        const right = parseFraction(item.choices!.find(c => c.id === (item.answer as { choiceId: string }).choiceId)!.label)!
        const typedItem: Item = { ...item, answer: { kind: 'fraction', value: right }, choices: undefined }
        for (const c of item.choices!) {
          if (!c.error || c.error === 'unknown') continue
          checked++
          const got = classifyError(typedItem, c.label)
          if (got !== c.error) unmatched.push(`${skillId} seed ${seed}: ${item.prompt} typed ${c.label}: ${got}, wanted ${c.error}`)
        }
      }
    }
    expect(checked).toBeGreaterThan(100)
    expect(unmatched).toEqual([])
  })
})

describe('classifyError: money, time and unit conversion', () => {
  const base = { id: 'm', format: 'symbolic' as const, prompt: '', speak: '', seed: 1, templateId: 'm' }
  const change = (paid: number, price: number): Item =>
    ({ ...base, skillId: 'money-change', answer: { kind: 'money', cents: paid - price }, operands: { a: paid, b: price, op: '-' } })
  const clock = (start: number, d: number, op: '+' | '-'): Item => {
    const t = (((op === '+' ? start + d : start - d) % 720) + 720) % 720
    return { ...base, skillId: 'time-elapsed', answer: { kind: 'time', hours: Math.floor(t / 60) || 12, minutes: t % 60, mode: 'clock' }, operands: { a: start, b: d, op } }
  }
  const elapsed = (start: number, end: number): Item =>
    ({ ...base, skillId: 'time-elapsed', answer: { kind: 'time', hours: Math.floor((end - start) / 60), minutes: (end - start) % 60, mode: 'duration' }, operands: { a: end, b: start, op: '-' } })
  const W = (n: number): Frac => ({ whole: n, num: 0, den: 1 })
  const convert = (skillId: string, amount: number, factor: number, toSmall: boolean): Item => ({
    ...base, skillId,
    answer: toSmall ? { kind: 'number', value: amount * factor } : { kind: 'fraction', value: divF(W(amount), W(factor)) },
    fracOperands: { a: W(amount), b: W(factor), op: toSmall ? '×' : '÷' },
  })
  const hm = (h: number, m: number): number => 60 * h + m

  test('elapsed 7:45 to 9:10 worked as 910 - 745 is unitConversion', () => expect(classifyError(elapsed(hm(7, 45), hm(9, 10)), '1h 65m')).toBe('unitConversion'))
  test('7:45 + 50 min typed 7:95 is unitConversion (minutes >= 60 checked before parsing)', () => expect(classifyError(clock(hm(7, 45), 50, '+'), '7:95')).toBe('unitConversion'))
  test('a duration with 60 or more minutes is unitConversion', () => {
    expect(classifyError(elapsed(hm(7, 45), hm(9, 10)), '1 h 75 min')).toBe('unitConversion')
    expect(classifyError(clock(hm(7, 45), 50, '+'), '12:60')).toBe('unitConversion')
  })
  test('base-100 hour arithmetic that leaves valid-looking minutes is unitConversion', () => {
    expect(classifyError(elapsed(hm(7, 50), hm(9, 5)), '1h 55m')).toBe('unitConversion') // 905 - 750 = 155
    expect(classifyError(clock(hm(7, 55), 50, '+'), '8:05')).toBe('unitConversion') // 755 + 50 = 805
    expect(classifyError(clock(hm(9, 5), 50, '-'), '8:55')).toBe('unitConversion') // 905 - 50 = 855
  })
  test('the duration taken the wrong way (subtracted instead of added, or added instead of subtracted) is concept', () => {
    expect(classifyError(clock(hm(7, 45), hm(2, 30), '+'), '5:15')).toBe('concept')
    expect(classifyError(clock(hm(8, 15), 50, '-'), '9:05')).toBe('concept')
  })
  test('time: unparsable is lostTrack, anything else unknown', () => {
    expect(classifyError(clock(hm(7, 45), 50, '+'), 'half past')).toBe('lostTrack')
    expect(classifyError(clock(hm(7, 45), 50, '+'), '')).toBe('lostTrack')
    expect(classifyError(clock(hm(7, 45), 50, '+'), '8:40')).toBe('unknown')
  })

  test('change $20 - $13.45 typed $0.655 is not parseable: lostTrack', () => expect(classifyError(change(2000, 1345), '$0.655')).toBe('lostTrack'))
  test('change $20 - $13.45 typed 65.5 is placeValue', () => expect(classifyError(change(2000, 1345), '65.5')).toBe('placeValue'))
  test('$1.5 for $0.15 is placeValue', () => expect(classifyError(change(500, 485), '1.5')).toBe('placeValue'))
  test('the price instead of the change is concept', () => expect(classifyError(change(2000, 1345), '13.45')).toBe('concept'))
  test('a dollar not taken when borrowing is regrouping', () => expect(classifyError(change(2000, 1345), '7.55')).toBe('regrouping'))
  test('money: anything else is unknown', () => expect(classifyError(change(2000, 1345), '6.50')).toBe('unknown'))

  test('convert 3 ft to in typed 30 is unitConversion', () => expect(classifyError(convert('units-customary', 3, 12, true), '30')).toBe('unitConversion'))
  test('convert 2 hours with 100 minutes in an hour is unitConversion', () => expect(classifyError(convert('units-customary', 2, 60, true), '200')).toBe('unitConversion'))
  test('convert 18 inches to feet multiplied instead of divided is unitConversion', () => expect(classifyError(convert('units-customary', 18, 12, false), '216')).toBe('unitConversion'))
  test('metric off by a power of ten is placeValue; reversed conversion wins (R16)', () => {
    expect(classifyError(convert('units-metric', 4, 1000, true), '400')).toBe('placeValue')
    expect(classifyError(convert('units-metric', 4, 1000, true), '40,000')).toBe('placeValue')
    expect(classifyError(convert('units-metric', 30, 10, false), '300')).toBe('unitConversion')
  })

  registerAllTemplates()
  const MEASURE_CHOICE_SKILLS = ['money-change', 'units-customary', 'units-metric']

  /** The item with its choice answer replaced by the typed answer of the right kind. */
  function typedVersion(item: Item): Item {
    const label = item.choices!.find(c => c.id === (item.answer as { choiceId: string }).choiceId)!.label
    if (item.skillId === 'money-change') return { ...item, answer: { kind: 'money', cents: parseMoney(label)! }, choices: undefined }
    const v = parseFraction(label.replace(/,/g, ''))!
    return { ...item, answer: v.num === 0 ? { kind: 'number', value: v.whole } : { kind: 'fraction', value: v }, choices: undefined }
  }

  test('every tagged measurement distractor, typed as text, classifies to its own tag', () => {
    const unmatched: string[] = []
    let checked = 0
    for (const skillId of MEASURE_CHOICE_SKILLS) {
      for (const format of ['symbolic', 'visual', 'word'] as const) {
        for (let seed = 1; seed <= 300; seed++) {
          let item: Item
          try { item = generateItem(skillId, { seed, choices: 4, format }) } catch { continue }
          if (item.answer.kind !== 'choice' || item.format === 'spotMistake') continue
          const typedItem = typedVersion(item)
          for (const c of item.choices!) {
            if (!c.error || c.error === 'unknown') continue
            checked++
            const got = classifyError(typedItem, c.label)
            if (got !== c.error) unmatched.push(`${item.templateId} seed ${seed}: ${item.prompt} typed ${c.label}: ${got}, wanted ${c.error}`)
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(300)
    expect(unmatched).toEqual([])
  })

  test('typed time and change items carry operands that give the answer', () => {
    let seen = 0
    for (const skillId of ['time-elapsed', 'money-change']) {
      for (const format of ['symbolic', 'visual', 'word'] as const) {
        for (let seed = 1; seed <= 300; seed++) {
          let item: Item
          try { item = generateItem(skillId, { seed, choices: 3, format }) } catch { continue }
          const a = item.answer
          if (a.kind !== 'time' && a.kind !== 'money') continue
          seen++
          expect(item.operands, item.id).toBeDefined()
          const { a: x, b: y, op } = item.operands!
          const r = op === '+' ? x + y : x - y
          if (a.kind === 'money') expect(r, item.id).toBe(a.cents)
          else if (a.mode === 'duration') expect(r, item.id).toBe(60 * a.hours + a.minutes)
          else expect((((r % 720) + 720) % 720), item.id).toBe((a.hours % 12) * 60 + a.minutes)
        }
      }
    }
    expect(seen).toBeGreaterThan(500)
  })

  test('every typed time item: base-100 hour work is unitConversion, the duration taken the wrong way is concept', () => {
    const unmatched: string[] = []
    const hhmm = (t: number): number => 100 * Math.floor(t / 60) + (t % 60)
    for (const format of ['symbolic', 'visual', 'word'] as const) {
      for (let seed = 1; seed <= 300; seed++) {
        const item = generateItem('time-elapsed', { seed, choices: 3, format })
        const a = item.answer
        if (a.kind !== 'time' || !item.operands) continue
        const { a: x, b: y, op } = item.operands
        const right = a.mode === 'duration' ? 60 * a.hours + a.minutes : (a.hours % 12) * 60 + a.minutes
        if (a.mode === 'duration') {
          const r = hhmm(x) - hhmm(y)
          if (r !== hhmm(right)) {
            const got = classifyError(item, `${Math.floor(r / 100)}h ${r % 100}m`)
            if (got !== 'unitConversion') unmatched.push(`${item.prompt}: ${r} ${got}`)
          }
          continue
        }
        const face = ((x % 720) + 720) % 720
        let r = hhmm(face < 60 ? face + 720 : face) + (op === '+' ? hhmm(y) : -hhmm(y))
        if (r < 100) r += 1200
        const h = ((Math.floor(r / 100) - 1) % 12) + 1
        if (h * 60 + (r % 100) !== right && (h % 12) * 60 + (r % 100) !== right) {
          const got = classifyError(item, `${h}:${String(r % 100).padStart(2, '0')}`)
          if (got !== 'unitConversion') unmatched.push(`${item.prompt}: base-100 ${h}:${r % 100} ${got}`)
        }
        const w = ((((op === '+' ? x - y : x + y) % 720) + 720) % 720)
        if (w !== right) {
          const got = classifyError(item, `${Math.floor(w / 60) || 12}:${String(w % 60).padStart(2, '0')}`)
          if (got !== 'concept') unmatched.push(`${item.prompt}: wrong way ${got}`)
        }
      }
    }
    expect(unmatched).toEqual([])
  })
})

describe('classifyError: decimals', () => {
  const D = (s: string): Dec => parseDecimal(s)!
  const calc = (a: Dec, b: Dec, op: Op): Dec =>
    op === '+' ? decAdd(a, b) : op === '-' ? decSub(a, b) : op === '×' ? decMul(a, b) : decDiv(a, b, 6)!
  const SKILL: Record<Op, string> = { '+': 'dec-add-sub', '-': 'dec-add-sub', '×': 'dec-multiply', '÷': 'dec-divide' }
  const decOp = (a: string, b: string, op: Op): Item => {
    const v = calc(D(a), D(b), op)
    return { id: 'x', skillId: SKILL[op], format: 'symbolic', prompt: '', speak: '', seed: 1, templateId: 'x',
      answer: { kind: 'decimal', units: v.units, places: v.places }, decOperands: { a: D(a), b: D(b), op } }
  }
  /** Operands as written, as the money stories store them ($20.50 keeps its 2 places). */
  const written = (s: string): Dec => ({ units: Number(s.replace('.', '')), places: (s.split('.')[1] ?? '').length })
  const moneyOp = (a: string, b: string, op: Op): Item => {
    const v = calc(D(a), D(b), op)
    return { ...decOp(a, b, op), answer: { kind: 'money', cents: (v.units * 100) / 10 ** v.places }, decOperands: { a: written(a), b: written(b), op } }
  }

  test('2.5 + 1.25 typed 1.5: point lined up on the right is placeValue', () => {
    expect(classifyError(decOp('2.5', '1.25', '+'), '1.5')).toBe('placeValue')
    expect(classifyError(decOp('2.5', '1.25', '+'), '1.50')).toBe('placeValue')
  })
  test('0.3 × 0.2 typed 0.6: too few places in the product is placeValue', () => expect(classifyError(decOp('0.3', '0.2', '×'), '0.6')).toBe('placeValue'))
  test('4.35 × 100 typed 43.5: the wrong power of ten is placeValue', () => expect(classifyError(decOp('4.35', '100', '×'), '43.5')).toBe('placeValue'))
  test('5 − 1.25 typed 4.25: smaller digit taken from larger on 500 − 125 is regrouping', () => expect(classifyError(decOp('5', '1.25', '-'), '4.25')).toBe('regrouping'))
  test('12.5% written as a decimal, typed 12.5, is placeValue (off by a power of ten; Ruling P2)', () => {
    const item: Item = { id: 'p', skillId: 'pct-convert', format: 'symbolic', prompt: 'Write 12.5% as a decimal.', speak: '', seed: 1, templateId: 'p', answer: { kind: 'decimal', units: 125, places: 3 } }
    expect(classifyError(item, '12.5')).toBe('placeValue')
    expect(classifyError(item, '1.25')).toBe('placeValue')
    expect(classifyError(item, '0.25')).toBe('unknown')
  })
  test('unparsable or empty is lostTrack', () => {
    for (const s of ['', '  ', 'abc', '1.2.3', '$']) expect(classifyError(decOp('2.5', '1.25', '+'), s), s).toBe('lostTrack')
  })
  test('Stage 4 guard: a typed sign on an unsigned Stage 3 item is still lostTrack (Dec stays non-negative)', () => {
    expect(classifyError(decOp('2.5', '1', '-'), '-1.5')).toBe('lostTrack')
    expect(classifyError(decOp('2.5', '1', '-'), '−1.5')).toBe('lostTrack')
    expect(classifyError(moneyOp('20', '13.45', '-'), '-6.55')).toBe('lostTrack')
  })
  test('the point ignored is wholeNumberThinking', () => {
    expect(classifyError(decOp('0.3', '0.2', '×'), '6')).toBe('wholeNumberThinking')
    expect(classifyError(decOp('12.4', '3.75', '+'), '499')).toBe('wholeNumberThinking')
  })
  test('times a power of ten with the number left as it was is wholeNumberThinking', () => expect(classifyError(decOp('4.35', '10', '×'), '4.35')).toBe('wholeNumberThinking'))
  test('any other exact power of ten off is placeValue', () => expect(classifyError(decOp('2.5', '1.25', '+'), '37.5')).toBe('placeValue'))
  test('another operation is concept', () => {
    expect(classifyError(decOp('2.5', '1.25', '+'), '1.25')).toBe('concept')
    expect(classifyError(decOp('5', '1.25', '-'), '6.25')).toBe('concept')
    expect(classifyError(decOp('7.5', '3', '÷'), '22.5')).toBe('concept')
    expect(classifyError(decOp('4.35', '10', '×'), '0.435')).toBe('concept')
  })
  test('no match is unknown; the right value in any form is never a slip', () => {
    expect(classifyError(decOp('2.5', '1.25', '+'), '3.8')).toBe('unknown')
    expect(classifyError(decOp('2.5', '1.25', '+'), '3.750')).toBe('unknown')
  })
  test('$20.50 × 3.5 with the points ignored as written (2050 × 35) is wholeNumberThinking', () =>
    expect(classifyError(moneyOp('20.50', '3.5', '×'), '71750')).toBe('wholeNumberThinking'))
  test('money answers with decimal operands get the decimal checks first', () => {
    expect(classifyError(moneyOp('15.50', '6.5', '×'), '1007.50')).toBe('placeValue')
    expect(classifyError(moneyOp('15.50', '6.5', '×'), '100750')).toBe('wholeNumberThinking')
    expect(classifyError(moneyOp('245.60', '38.75', '-'), '20685')).toBe('wholeNumberThinking')
    expect(classifyError(moneyOp('15.50', '6.5', '×'), '22.00')).toBe('concept')
    expect(classifyError(moneyOp('245.60', '38.75', '-'), '213.15')).toBe('regrouping')
  })

  /** The item as a typed item whose answer is the correct choice's value: money for a "$" label, else a decimal. */
  function typedVersion(item: Item): Item {
    const label = item.choices!.find(c => c.id === (item.answer as { choiceId: string }).choiceId)!.label
    if (label.startsWith('$')) return { ...item, answer: { kind: 'money', cents: parseMoney(label)! }, choices: undefined }
    const v = parseDecimal(label)!
    return { ...item, answer: { kind: 'decimal', units: v.units, places: v.places }, choices: undefined }
  }

  test('every tagged decimal operation distractor, typed as text, classifies to its own tag', () => {
    const unmatched: string[] = []
    const seen = new Set<string>()
    let checked = 0
    for (const skillId of ['dec-add-sub', 'dec-multiply', 'dec-divide']) {
      for (const format of ['symbolic', 'word'] as const) {
        for (let seed = 1; seed <= 300; seed++) {
          const item = generateItem(skillId, { seed, choices: 4, format })
          if (item.answer.kind !== 'choice' || !item.decOperands) continue
          const typedItem = typedVersion(item)
          for (const c of item.choices!) {
            if (!c.error || c.error === 'unknown') continue
            checked++
            seen.add(`${skillId}/${format}/${c.error}`)
            const got = classifyError(typedItem, c.label)
            if (got !== c.error) unmatched.push(`${item.templateId} seed ${seed}: ${item.prompt} typed ${c.label}: ${got}, wanted ${c.error}`)
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(500)
    for (const k of ['dec-add-sub/symbolic/placeValue', 'dec-add-sub/symbolic/regrouping', 'dec-add-sub/word/concept',
      'dec-multiply/symbolic/wholeNumberThinking', 'dec-multiply/word/placeValue', 'dec-divide/word/concept']) expect(seen, k).toContain(k)
    expect(unmatched.slice(0, 20)).toEqual([])
  })
})

describe('classifyError: ratios and percent', () => {
  const D = (s: string): Dec => parseDecimal(s)!
  /** Dollars as written ("40.00" keeps 2 places), as the templates store them. */
  const $ = (s: string): Dec => ({ units: Number(s.replace('.', '')), places: (s.split('.')[1] ?? '').length })
  const pctItem = (units: number, places: number, ops?: Item['ratioPctOperands']): Item => ({
    id: 'p', skillId: 'pct-find', format: 'symbolic', prompt: '', speak: '', seed: 1, templateId: 'p',
    answer: { kind: 'decimal', units, places, percent: true }, ...(ops ? { ratioPctOperands: ops } : {}),
  })

  test('15% of 60: typed 15 (the percent as the amount) or 75 (the percent added) is concept', () => {
    const item: Item = { id: 'o', skillId: 'pct-of-number', format: 'symbolic', prompt: 'What is 15% of 60?', speak: '', seed: 1, templateId: 'o',
      answer: { kind: 'decimal', units: 9, places: 0 }, ratioPctOperands: { kind: 'pctOf', p: D('15'), whole: D('60') } }
    expect(classifyError(item, '15')).toBe('concept')
    expect(classifyError(item, '75')).toBe('concept')
    expect(classifyError(item, '0.9')).toBe('placeValue')
    expect(classifyError(item, '9')).toBe('unknown')
  })
  test('$40 -> $50, percent increase: typed 20% (the change over the new value, 50) is concept', () => {
    const item = pctItem(25, 0, { kind: 'changePct', from: $('40.00'), to: $('50.00') })
    expect(classifyError(item, '20%')).toBe('concept')
    expect(classifyError(item, '20')).toBe('concept')
    expect(classifyError(item, '10')).toBe('concept') // the dollar change read as the percent
    expect(classifyError(item, '2.5')).toBe('placeValue')
  })
  test('Review Focus #4: a percent answer of 12.5%, typed 0.125, is placeValue (with or without operands)', () => {
    expect(classifyError(pctItem(125, 1), '0.125')).toBe('placeValue')
    expect(classifyError(pctItem(125, 1, { kind: 'toPct', p: D('12.5') }), '0.125')).toBe('placeValue')
    expect(classifyError(pctItem(125, 1, { kind: 'toPct', p: D('12.5') }), '1.25%')).toBe('placeValue')
  })
  test('Ruling P2 on real pct-convert items: 12.5% as a decimal, typed 12.5, is placeValue', () => {
    let seen = 0
    for (let seed = 1; seed <= 3000 && seen < 3; seed++) {
      const item = generateItem('pct-convert', { seed, choices: 4, format: 'symbolic' })
      if (item.prompt !== 'Write 12.5% as a decimal.' || item.answer.kind !== 'decimal') continue
      seen++
      expect(item.ratioPctOperands).toEqual({ kind: 'toDec', p: { units: 125, places: 1 } })
      expect(classifyError(item, '12.5')).toBe('placeValue')
      expect(classifyError(item, '1.25')).toBe('placeValue')
      expect(classifyError(item, '0.0125')).toBe('placeValue')
    }
    expect(seen).toBeGreaterThan(0)
  })
  test('items saved without operands still classify by the generic rules', () => {
    const item = pctItem(25, 0)
    expect(classifyError(item, '2.5')).toBe('placeValue')
    expect(classifyError(item, '20')).toBe('unknown')
    expect(classifyError(item, 'abc')).toBe('lostTrack')
  })
  test('proportion 2 : 3 = 4 : ? and 2 : 3 = 6 : ?: the additive set-up and the ratio upside down are concept', () => {
    const item: Item = { id: 'r', skillId: 'proportion', format: 'symbolic', prompt: 'Find the missing number: 2 : 3 = 4 : ?', speak: '', seed: 1, templateId: 'r',
      answer: { kind: 'decimal', units: 9, places: 0 }, ratioPctOperands: { kind: 'proportion', a: D('2'), b: D('3'), c: D('6') } }
    const four: Item = { ...item, answer: { kind: 'decimal', units: 6, places: 0 }, ratioPctOperands: { kind: 'proportion', a: D('2'), b: D('3'), c: D('4') } }
    expect(classifyError(four, '5')).toBe('concept')
    expect(classifyError(item, '7')).toBe('concept') // additive: 3 + (6 − 2)
    expect(classifyError(item, '4')).toBe('concept') // upside down: 6 × 2 ÷ 3
    expect(classifyError(item, '90')).toBe('placeValue') // ten times the answer
    expect(classifyError(item, '12')).toBe('unknown')
  })
  test('a typed ratio-table blank (a whole-number answer) is matched too', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const item = generateItem('ratio-meaning', { seed, choices: 4, format: 'visual' })
      if (item.answer.kind !== 'number') continue
      const ops = item.ratioPctOperands
      expect(ops?.kind, item.id).toBe('proportion')
      if (ops?.kind !== 'proportion') continue
      const additive = decCmp(ops.b, ops.a) >= 0 ? decAdd(ops.c, decSub(ops.b, ops.a)) : null
      if (additive && additive.units !== item.answer.value && additive.places === 0) expect(classifyError(item, String(additive.units)), item.id).toBe('concept')
    }
  })
  test('part to part given for part to whole is concept', () => {
    const item: Item = { id: 'w', skillId: 'ratio-meaning', format: 'word', prompt: '', speak: '', seed: 1, templateId: 'w',
      answer: { kind: 'fraction', value: { whole: 0, num: 2, den: 5 } }, ratioPctOperands: { kind: 'partWhole', part: 2, other: 3 } }
    expect(classifyError(item, '2/3')).toBe('concept')
    expect(classifyError(item, '3/5')).toBe('concept')
    expect(classifyError(item, '4/10')).toBe('unknown')
  })

  /** The item as a typed item worth its correct choice, or null when the labels are not numbers ("3 : 5", lines). */
  function typedVersion(item: Item): Item | null {
    const label = item.choices!.find(c => c.id === (item.answer as { choiceId: string }).choiceId)!.label
    const rest = { ...item, choices: undefined }
    if (label.startsWith('$')) { const c = parseMoney(label); return c === null ? null : { ...rest, answer: { kind: 'money', cents: c } } }
    if (label.endsWith('%')) { const v = parseDecimal(label, true)!; return { ...rest, answer: { kind: 'decimal', units: v.units, places: v.places, percent: true } } }
    const v = parseDecimal(label)
    if (v) return { ...rest, answer: { kind: 'decimal', units: v.units, places: v.places } }
    const f = parseFraction(label)
    return f ? { ...rest, answer: { kind: 'fraction', value: f } } : null
  }

  const PART_B = ['ratio-meaning', 'unit-rate', 'proportion', 'pct-meaning', 'pct-convert', 'pct-of-number', 'pct-find', 'pct-applications', 'pct-change']

  test('every tagged ratio and percent distractor, typed as text, classifies to its own tag (300 seeds, symbolic, visual, word)', () => {
    const unmatched: string[] = []
    const seen = new Set<string>()
    let checked = 0
    for (const skillId of PART_B) {
      for (const format of ['symbolic', 'visual', 'word'] as const) {
        for (let seed = 1; seed <= 300; seed++) {
          let item: Item
          try { item = generateItem(skillId, { seed, choices: 4, format }) } catch { break } // format not offered
          if (item.answer.kind !== 'choice') continue
          const typedItem = typedVersion(item)
          if (!typedItem) continue
          for (const c of item.choices!) {
            if (!c.error || c.error === 'unknown') continue
            checked++
            seen.add(`${skillId}/${format}/${c.error}`)
            const got = classifyError(typedItem, c.label)
            if (got !== c.error) unmatched.push(`${item.templateId} seed ${seed}: ${item.prompt} typed ${c.label}: ${got}, wanted ${c.error}`)
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(3000)
    for (const k of ['ratio-meaning/visual/concept', 'ratio-meaning/word/concept', 'unit-rate/word/concept', 'proportion/symbolic/concept',
      'proportion/word/concept', 'pct-meaning/word/concept', 'pct-convert/word/placeValue', 'pct-of-number/word/concept',
      'pct-find/word/concept', 'pct-applications/word/concept', 'pct-applications/word/placeValue', 'pct-change/word/concept']) expect(seen, k).toContain(k)
    expect(unmatched.slice(0, 20)).toEqual([])
  })
  test('every typed ratio and percent item, and every choice item with number choices, carries ratioPctOperands', () => {
    for (const skillId of PART_B) {
      for (const format of ['symbolic', 'visual', 'word'] as const) {
        for (let seed = 1; seed <= 150; seed++) {
          let item: Item
          try { item = generateItem(skillId, { seed, choices: 4, format }) } catch { break }
          const numeric = item.answer.kind !== 'choice' || typedVersion(item) !== null
          if (numeric) expect(item.ratioPctOperands, `${item.templateId}: ${item.prompt}`).toBeDefined()
        }
      }
    }
  })
})

describe('classifyError: signed items (Negatives, spec §10)', () => {
  registerAllTemplates()
  const S = (x: string): SDec => sdec(x.replace('−', '-'))
  /** A typed signed item for a op b; kind as the stories use it. */
  const signedOp = (a: string, op: Op, b: string, kind: SKind = 'number'): Item => {
    const sa = S(a), sb = S(b)
    const made = signedTypedMade({ skillId: 'neg-add', format: 'symbolic', prompt: `What is ${sExpr(sa, op, sb, kind)}?`, signedOperands: { a: sa, b: sb, op } }, sCalc(sa, op, sb)!, kind)
    return { ...made, id: 's', seed: 1, templateId: 's' } as Item
  }
  const absItem = (x: string): Item => ({ ...signedTypedMade({ skillId: 'abs-value', format: 'symbolic', prompt: `What is |${x}|?` }, sAbs(S(x))), id: 'a', seed: 1, templateId: 'a' }) as Item

  test('exact negation of a non-zero answer is sign', () => {
    expect(classifyError(signedOp('-3', '-', '5'), '8')).toBe('sign')
    expect(classifyError(signedOp('-6', '×', '4'), '24')).toBe('sign')
    expect(classifyError(signedOp('-36', '÷', '-9'), '-4')).toBe('sign')
    expect(classifyError(absItem('−8'), '-8')).toBe('sign')
    expect(classifyError(absItem('−8'), '−8')).toBe('sign')
    expect(classifyError(signedOp('-42.50', '+', '60.00', 'money'), '-17.50')).toBe('sign')
    expect(classifyError(signedOp('-42.50', '+', '60.00', 'money'), '-$17.50')).toBe('sign')
    expect(classifyError(signedOp('-3.5', '+', '7.2', 'decimal'), '-3.7')).toBe('sign')
  })
  test('sizes combined the wrong way, or the double negative ignored, is concept', () => {
    expect(classifyError(signedOp('-3', '+', '8'), '-11')).toBe('concept')
    expect(classifyError(signedOp('-3', '+', '8'), '11')).toBe('concept')
    expect(classifyError(signedOp('5', '-', '-3'), '2')).toBe('concept')
    expect(classifyError(signedOp('-6', '+', '-4'), '-2')).toBe('concept')
  })
  test('a times-table fact slip is fact; a compound slip (wrong sign and a wrong fact) is never sign', () => {
    expect(classifyError(signedOp('-7', '×', '8'), '-54')).toBe('fact')
    expect(classifyError(signedOp('-7', '×', '8'), '54')).not.toBe('sign')
    expect(classifyError(signedOp('-7', '×', '8'), '54')).toBe('fact')
    expect(classifyError(signedOp('-7', '×', '8'), '-48')).toBe('fact')
    expect(classifyError(signedOp('-56', '÷', '8'), '-8')).toBe('fact')
  })
  test('on + and −, a size one off is not a times-table fact; a dropped carry or skipped borrow on the sizes is regrouping', () => {
    expect(classifyError(signedOp('85', '+', '-49'), '37')).not.toBe('fact')
    expect(classifyError(signedOp('-6', '+', '-4'), '-11')).not.toBe('fact')
    expect(classifyError(signedOp('85', '+', '-49'), '44')).toBe('regrouping')
    expect(classifyError(signedOp('-47', '-', '38'), '-75')).toBe('regrouping')
  })
  test('the right sign runs the existing rules on the size; the wrong sign is unknown', () => {
    expect(classifyError(signedOp('-47', '+', '-38'), '-850')).toBe('placeValue')
    expect(classifyError(signedOp('-47', '+', '-38'), '850')).toBe('unknown')
    expect(classifyError(signedOp('-1.25', '-', '2.5', 'decimal'), '-1.5')).toBe('placeValue')
    expect(classifyError(signedOp('-47', '+', '-38'), '-91')).toBe('unknown')
  })
  test('unparsable or empty is lostTrack; the right value is never a slip', () => {
    for (const s of ['', ' ', 'abc', '--5', '5-', '+5', '$-5']) expect(classifyError(signedOp('-3', '-', '5'), s), s).toBe('lostTrack')
    expect(classifyError(signedOp('-3', '-', '5'), '-8')).toBe('unknown')
    expect(classifyError(signedOp('-3', '-', '5'), '−8')).toBe('unknown')
  })

  /** The item as a typed signed item whose answer is the correct choice's value. Null: choices are not values. */
  function typedSigned(item: Item): Item | null {
    const label = item.choices!.find(c => c.id === (item.answer as { choiceId: string }).choiceId)!.label
    const v = readSigned(label)
    if (!v || item.choices!.some(c => readSigned(c.label) === null)) return null
    // A decimal item stays a decimal item when its answer is whole (−46.8 + (−34.2) = −81).
    const kind: SKind = label.includes('$') ? 'money' : item.choices!.some(c => /\./.test(c.label)) ? 'decimal' : 'number'
    const made = signedTypedMade({ skillId: item.skillId, format: item.format, prompt: item.prompt, ...(item.signedOperands ? { signedOperands: item.signedOperands } : {}) }, v, kind)
    return { ...item, ...made, choices: undefined }
  }

  test('every tagged Negatives distractor, typed as text, classifies to its own tag (300 seeds)', () => {
    const unmatched: string[] = []
    const seen = new Set<string>()
    let checked = 0
    for (const skillId of ['neg-meaning', 'neg-compare', 'abs-value', 'neg-add', 'neg-subtract', 'neg-dec-add-sub', 'neg-mul-div']) {
      for (const format of ['visual', 'symbolic', 'word'] as const) {
        for (let seed = 1; seed <= 300; seed++) {
          let item: Item
          try { item = generateItem(skillId, { seed, choices: 4, format }) } catch { break }
          if (item.answer.kind !== 'choice') continue
          const typedItem = typedSigned(item)
          if (!typedItem) continue
          for (const c of item.choices!) {
            if (!c.error || c.error === 'unknown') continue
            // Without operands the typed classifier sees only the answer: it can know an exact negation, nothing more.
            if (!item.signedOperands && c.error !== 'sign') continue
            checked++
            seen.add(`${skillId}/${format}/${c.error}`)
            const got = classifyError(typedItem, c.label)
            if (got !== c.error) unmatched.push(`${item.templateId} seed ${seed}: ${item.prompt} typed ${c.label}: ${got}, wanted ${c.error}`)
          }
        }
      }
    }
    // T7 sweep and Ruling T8: fewer choice items than the 3,000+ before (measured 2,063; "a − b" with b positive is typed).
    expect(checked).toBeGreaterThan(1900)
    // Ruling T8: + and − show {±key, ±concept} at 4 choices (concept: the sizes combined the other way), else 2 choices;
    // neg-meaning and neg-subtract stories are typed (their wording fixes the sign), so their tags are met typed.
    for (const k of ['neg-add/word/sign', 'neg-add/symbolic/sign', 'neg-add/symbolic/concept', 'neg-add/word/concept',
      'neg-subtract/symbolic/concept', 'neg-dec-add-sub/symbolic/concept', 'neg-dec-add-sub/word/sign',
      'neg-mul-div/symbolic/sign', 'neg-mul-div/symbolic/fact', 'abs-value/word/concept']) expect(seen, k).toContain(k)
    // Final review I1: neg-mul-div stories are typed (each shape fixes the sign), so their fact tags are met typed.
    expect(unmatched.slice(0, 20)).toEqual([])
  })
})

describe('classifyError: exponents and scientific notation (spec §10, Task 10)', () => {
  test('a tile picture\'s missing factor (Ruling T8): 7² = 7 × ? typed 2 or 14 is concept, 49 lostTrack; 4³ = 4 × 4 × ? typed 3 concept', () => {
    const tile = (b: number, e: number): Item => ({
      id: 't', seed: 1, templateId: 'exp-meaning.visual', skillId: 'exp-meaning', format: 'visual', speak: '',
      prompt: `This square of tiles shows ${b}${e === 2 ? '²' : '³'}. Fill in the missing number: ${b}${e === 2 ? '²' : '³'} = ${Array(e - 1).fill(b).join(' × ')} × ?`,
      answer: { kind: 'number', value: b }, expOperands: { base: b, exp: e },
    }) as Item
    expect(classifyError(tile(7, 2), '2')).toBe('concept')
    expect(classifyError(tile(7, 2), '14')).toBe('concept')
    expect(classifyError(tile(7, 2), '49')).toBe('lostTrack')
    expect(classifyError(tile(4, 3), '3')).toBe('concept')
    expect(classifyError(tile(4, 3), '12')).toBe('concept')
    expect(classifyError(tile(4, 3), '64')).toBe('lostTrack')
    // Final review I2: "How many 7s are multiplied together to make 7²?" (answer 2): 1 (7 × 2 holds one 7) is concept;
    // the base copied (7) and the value (49) are lostTrack.
    const howMany = (b: number, e: number): Item => ({ ...tile(b, e), prompt: `This square of tiles shows ${b}${e === 2 ? '²' : '³'}. How many ${b}s are multiplied together to make ${b}${e === 2 ? '²' : '³'}?`, answer: { kind: 'number', value: e } }) as Item
    expect(classifyError(howMany(7, 2), '1')).toBe('concept')
    expect(classifyError(howMany(7, 2), '7')).toBe('lostTrack')
    expect(classifyError(howMany(7, 2), '49')).toBe('lostTrack')
    expect(classifyError(howMany(4, 3), '4')).toBe('lostTrack')
    expect(classifyError(howMany(4, 3), '1')).toBe('concept')
    // The generated items carry expOperands, so the same tags hold for them.
    let seen = 0
    for (let seed = 1; seed <= 200; seed++) {
      const it = generateItem('exp-meaning', { seed, choices: 2, format: 'visual' })
      if (it.answer.kind === 'choice') continue
      const { base, exp } = it.expOperands as { base: number; exp: number }
      if (/How many/.test(it.prompt)) expect(classifyError(it, String(base)), it.prompt).toBe('lostTrack')
      else expect(classifyError(it, String(exp)), it.prompt).toBe('concept')
      seen++
    }
    expect(seen).toBeGreaterThan(0)
  })
  registerAllTemplates()
  const base = { id: 'e', format: 'symbolic' as const, speak: '', seed: 1, templateId: 'e' }
  /** A typed power item: "What is 3⁴?". */
  const power = (b: number, e: number, skillId = 'exp-evaluate'): Item => ({
    ...base, skillId, prompt: `What is ${b}^${e}?`, answer: { kind: 'number', value: b ** e }, expOperands: { base: b, exp: e },
  })
  /** A typed root item: "What is √49?" (expOperands: the root, squared). */
  const root = (k: number): Item => ({ ...base, skillId: 'sqrt', prompt: `What is √${k * k}?`, answer: { kind: 'number', value: k }, expOperands: { base: k, exp: 2 } })
  /** A typed order-of-operations item as the symbolic template writes it ("2 + 3² = ?"), or a story with its expression. */
  const ooo = (text: string, value: number, story = false): Item => ({
    ...base, skillId: 'exp-order-of-ops', format: story ? 'word' : 'symbolic', prompt: story ? 'A story.' : `${text} = ?`,
    answer: { kind: 'number', value }, expOperands: { base: 0, exp: 2, ...(story ? { expr: text } : {}) },
  })
  /** Scientific notation typed as a regular number: m × 10^exp. */
  const sci = (m: string, exp: number): Item => {
    const mantissa = parseDecimal(m)!
    const v = decShiftT(mantissa, exp)
    return {
      ...base, skillId: 'sci-notation', prompt: `Write ${m} × 10^${exp} as a regular number.`, expOperands: { mantissa, exp },
      answer: v.places === 0 ? { kind: 'number', value: v.units } : { kind: 'decimal', units: v.units, places: v.places },
    }
  }

  test('spec §10: 3⁴ typed 12 (base × exponent) or 64 (swapped) is concept', () => {
    expect(classifyError(power(3, 4), '12')).toBe('concept')
    expect(classifyError(power(3, 4), '64')).toBe('concept')
  })
  test('spec §10: √49 typed 24.5 (halved) is concept; √n typed n (the root not taken) is concept (Task 8)', () => {
    expect(classifyError(root(7), '24.5')).toBe('concept')
    expect(classifyError(root(7), '49')).toBe('concept')
    expect(classifyError(root(20), '200')).toBe('concept') // halved, listed first (Task 8 fix round 1)
    expect(classifyError(root(30), '300')).toBe('placeValue')
    expect(classifyError(root(30), '3')).toBe('placeValue')
  })
  test('spec §10: 10⁴ typed 1000 is placeValue; 4.5 × 10⁶ typed 450000 is placeValue', () => {
    expect(classifyError(power(10, 4), '1000')).toBe('placeValue')
    expect(classifyError(power(10, 4), '100,000')).toBe('placeValue')
    expect(classifyError(sci('4.5', 6), '450000')).toBe('placeValue')
    expect(classifyError(sci('4.5', 6), '45,000,000')).toBe('placeValue')
  })
  test('spec §10: 3.2 × 10⁻⁴ typed 32000 (the exponent sign ignored) is concept', () => {
    expect(classifyError(sci('3.2', -4), '32000')).toBe('concept')
    expect(classifyError(sci('3.2', -4), '32,000')).toBe('concept')
    expect(classifyError(sci('4.5', 6), '0.0000045')).toBe('lostTrack') // 7 places: no pad takes it
    expect(classifyError(sci('4.5', 3), '0.0045')).toBe('concept')
  })
  test('Task 9 notes: the point moved 2 or 3 places is placeValue; the sign flipped and a place off (−(e + s)) is concept', () => {
    expect(classifyError(sci('4.5', 6), '45000')).toBe('placeValue')
    expect(classifyError(sci('4.5', 6), '4500')).toBe('placeValue')
    expect(classifyError(sci('3.2', -4), '0.032')).toBe('placeValue')
    expect(classifyError(sci('3.2', -4), '3200')).toBe('concept') // 3.2 × 10³: sign flipped, one place off
    expect(classifyError(sci('3.2', -4), '320000')).toBe('concept') // 3.2 × 10⁵
    expect(classifyError(sci('4.5', 5), '0.000045')).toBe('concept') // 4.5 × 10⁻⁵
  })
  test('spec §10: 2 + 3² typed 25 (the + before the power) is concept; (2 + 3)² typed 13 (each squared first) is concept', () => {
    expect(classifyError(ooo('2 + 3²', 11), '25')).toBe('concept')
    expect(classifyError(ooo('(2 + 3)²', 25), '13')).toBe('concept')
    expect(classifyError(ooo('2 + 3²', 11), '8')).toBe('concept') // 3² worked as 3 × 2
  })
  test('stories keep their expression: 4 × 5² + 40 typed 440; 12² − 3² typed 81 (subtracted before squaring) is concept', () => {
    expect(classifyError(ooo('4 × 5² + 40', 140, true), '440')).toBe('concept')
    expect(classifyError(ooo('4 × 5² + 40', 140, true), '80')).toBe('concept')
    expect(classifyError(ooo('12² − 3²', 135, true), '81')).toBe('concept')
    expect(classifyError(ooo('12² − 3²', 135, true), '18')).toBe('concept')
  })
  test('story slips: a power dropped, one power as base × exponent, the price applied to the fee are concept; a term or the multiplier left out is lostTrack (fix round 2); none on symbolic items', () => {
    expect(classifyError(ooo('4 × 5² + 40', 140, true), '60')).toBe('concept') // 4 × 5 + 40: the square dropped
    expect(classifyError(ooo('4 × 5² + 40', 140, true), '100')).toBe('lostTrack') // delivery left out
    expect(classifyError(ooo('4 × 5² + 40', 140, true), '65')).toBe('lostTrack') // the price left out
    expect(classifyError(ooo('4 × 5² + 40', 140, true), '260')).toBe('concept') // 4 × (25 + 40): the price applied to the fee
    expect(classifyError(ooo('12² − 3²', 135, true), '141')).toBe('concept') // 12² − 3: the island's side not squared
    expect(classifyError(ooo('12² − 3²', 135, true), '144')).toBe('lostTrack') // the island left out
    expect(classifyError(ooo('12² − 3²', 135, true), '138')).toBe('concept') // 12² − 3 × 2
    expect(classifyError(ooo('12² − 3²', 135, true), '15')).toBe('concept') // 12 × 2 − 3²
    expect(classifyError(ooo('3 × 5²', 75, true), '25')).toBe('lostTrack') // one rug
    expect(classifyError(ooo('3 × 5²', 75, true), '15')).toBe('concept') // 3 × 5: the square dropped
    expect(classifyError(ooo('2 + 3²', 11), '5')).toBe('unknown') // symbolic: no story rules
  })
  test('fix round 1: sumFirstWrongs needs a "+" or the start before the first power', () => {
    expect(classifyError(ooo('50 − 4² + 3²', 43, true), '1')).not.toBe('concept') // 50 − (4 + 3)² is not this slip
    expect(classifyError(ooo('50 + 4² − 3²', 57, true), '51')).toBe('concept') // 50 + (4 − 3)²
  })
  test('fix round 1: a room story typed 4s (the distance around) and a crate typed b² (one face) are concept', () => {
    const story = (b: number, e: number): Item => ({ ...power(b, e), format: 'word' })
    expect(classifyError(story(12, 2), '48')).toBe('concept')
    expect(classifyError(story(12, 2), '156')).toBe('fact') // room stories are typed (Ruling T7): s(s + 1) keeps its tag
    expect(classifyError(story(4, 3), '16')).toBe('concept')
    expect(classifyError(story(4, 3), '81')).toBe('concept') // crates are typed (Ruling T7): 3ᵇ and b × 3 keep their tags
    expect(classifyError(story(4, 3), '12')).toBe('concept')
    expect(classifyError(story(10, 3), '100')).toBe('placeValue')
    expect(classifyError(power(12, 2), '48')).not.toBe('concept')
  })
  test('typed root stories (Ruling T7: no choices) keep their slips: n ÷ 2, n, n ÷ 4, the zeros dropped concept; a zero off placeValue', () => {
    const story = (k: number): Item => ({ ...root(k), format: 'word' })
    expect(classifyError(story(12), '72')).toBe('concept')
    expect(classifyError(story(12), '36')).toBe('concept') // 144 ÷ 4
    expect(classifyError(story(50), '25')).toBe('concept') // 2,500 with the zeros dropped
    expect(classifyError(story(50), '625')).toBe('concept') // 2,500 ÷ 4
    expect(classifyError(story(50), '5')).toBe('placeValue')
    expect(classifyError(root(12), '36')).not.toBe('concept') // symbolic: no story slips
  })
  test('fix round 1: scientific notation — the power ignored is concept; placeValue only for 1–3 places', () => {
    expect(classifyError(sci('4.5', 6), '4.5')).toBe('concept')
    expect(classifyError(sci('3.2', -4), '3.2')).toBe('concept')
    expect(classifyError(sci('4.5', 6), '4,500,000,000')).toBe('placeValue')
    expect(classifyError(sci('4.5', 6), '450')).not.toBe('placeValue') // four places
  })
  test('Task 8 notes: b(b + 1) on a square up to 12² (not 10²) is fact', () => {
    expect(classifyError(power(7, 2), '56')).toBe('fact')
    expect(classifyError(power(12, 2), '156')).toBe('fact')
    expect(classifyError(power(13, 2), '182')).not.toBe('fact')
  })
  test('anything else falls through to the existing rules; the right value is never a slip', () => {
    expect(classifyError(power(3, 4), '81')).toBe('unknown')
    expect(classifyError(power(3, 4), 'abc')).toBe('lostTrack')
    expect(classifyError(power(3, 4), '')).toBe('lostTrack')
    expect(classifyError(power(3, 4), '810')).toBe('placeValue') // a zero too many, as today
    expect(classifyError(sci('3.2', -4), '0.00032')).toBe('unknown')
    expect(classifyError(sci('4.5', 6), '4,500,000')).toBe('unknown')
    expect(classifyError(root(7), '6')).toBe('unknown')
  })

  /**
   * A choice item as a typed item answered with each choice's value, or null when its choices have no typed form:
   * spot-the-mistake (lines), "between 7 and 8" pairs, and "which is larger" (the pick is the diagnosis). Number labels
   * stay as written; expressions ("3 × 4", "4³") are typed as their value; "m × 10ⁿ" as the regular number.
   */
  function typedExp(item: Item): { item: Item; text: (label: string) => string | null } | null {
    if (item.format === 'spotMistake' || item.templateId === 'sci-notation.compare') return null
    const key = item.choices!.find(c => c.id === (item.answer as { choiceId: string }).choiceId)!.label
    if (/ and /.test(key)) return null
    const text = (label: string): string | null => {
      if (/×\s10/.test(label)) { const [s] = scisIn(label); return decLabel(sciValueT(s)) }
      if (/^[\d,]+(\.\d+)?$/.test(label)) return label
      return String(evalExpr(label))
    }
    const v = parseDecimal(text(key)!)!
    const answer: Item['answer'] = v.places === 0 ? { kind: 'number', value: v.units } : { kind: 'decimal', units: v.units, places: v.places }
    return { item: { ...item, answer, choices: undefined }, text }
  }

  test('every tagged Exponents distractor, typed as text, classifies to its own tag (300 seeds × 2, 3 and 4 choices)', () => {
    const unmatched: string[] = []
    const seen = new Set<string>()
    let checked = 0
    for (const skillId of ['exp-meaning', 'exp-evaluate', 'sqrt', 'exp-order-of-ops', 'sci-notation']) {
      for (const format of ['visual', 'symbolic', 'word'] as const) {
        for (let i = 0; i < 900; i++) {
          // Stories offer choices only where their slips can hide the key at every rank (Ruling T7): often 2 or 3.
          const seed = Math.floor(i / 3) + 1, choices = ((i % 3) + 2) as 2 | 3 | 4
          let item: Item
          try { item = generateItem(skillId, { seed, choices, format }) } catch { break }
          if (item.answer.kind !== 'choice') continue
          const t = typedExp(item)
          if (!t) continue
          const right = parseDecimal(t.text(item.choices!.find(c => c.id === (item.answer as { choiceId: string }).choiceId)!.label)!)!
          for (const c of item.choices!) {
            if (!c.error || c.error === 'unknown') continue
            const typed = t.text(c.label)!
            const v = parseDecimal(typed)
            // Not normalised (45 × 10⁵) is the right value in the wrong form: typed, it is the right answer. A sign-flipped
            // large number (4.5 × 10⁻⁸) has more places than any pad takes: it cannot be typed.
            if (v && decEqT(v, right)) continue
            if (!v) continue
            checked++
            seen.add(`${skillId}/${format}/${c.error}`)
            const got = classifyError(t.item, typed)
            if (got !== c.error) unmatched.push(`${item.templateId} seed ${seed}: ${item.prompt} typed ${typed}: ${got}, wanted ${c.error}`)
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(2300) // measured 2,494 (Ruling T8)
    // T7 sweep: √n items are typed and exp-evaluate items almost always are (their honest slips cannot hide the key), so
    // their tags are checked on typed answers above (3⁴ -> 12, 64; 10⁴ -> 1,000; √49 -> 24.5, 49; √900 -> 300, 3).
    for (const k of ['exp-meaning/symbolic/concept', 'exp-meaning/visual/concept', 'exp-order-of-ops/symbolic/concept', 'exp-order-of-ops/word/concept', 'exp-order-of-ops/word/lostTrack',
      'sci-notation/symbolic/concept', 'sci-notation/symbolic/placeValue', 'sci-notation/word/concept', 'sci-notation/word/placeValue']) expect(seen, k).toContain(k)
    expect(unmatched.slice(0, 20)).toEqual([])
  })
})

describe('Stage 5 error types (spec §10)', () => {
  test('formula and misread sit before unknown, with their teacher labels', async () => {
    const { ERROR_TYPES } = await import('../../src/domain/types')
    const { ERROR_LABEL } = await import('../../src/ui/teacher/view')
    expect(ERROR_TYPES).toEqual(['fact', 'regrouping', 'placeValue', 'lostTrack', 'concept', 'wholeNumberThinking', 'unitConversion', 'sign', 'formula', 'misread', 'unknown'])
    expect(ERROR_LABEL.formula).toBe('Wrong formula or measure')
    expect(ERROR_LABEL.misread).toBe('Misread the picture or table')
  })
})
