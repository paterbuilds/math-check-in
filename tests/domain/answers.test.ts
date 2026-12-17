import { normalizeNumber, isCorrect, parseSignedDecimal, parseSignedMoney, parseSignedNumber, signedEntry } from '../../src/domain/answers'
import type { Item } from '../../src/domain/types'
import { sdec, sText } from '../../src/domain/signedDec'

test.each([['1,200', 1200], ['1 200', 1200], ['1200.', 1200], [' 36 ', 36], ['-5', -5], ['abc', null], ['', null], ['1.5', null], ['12..', null]] as [string, number | null][])
  ('normalizeNumber(%s) = %s', (raw, out) => expect(normalizeNumber(raw)).toBe(out))

test('digits answers keep leading zeros', () => {
  const item = { answer: { kind: 'digits', value: '4006' } } as Item
  expect(isCorrect(item, '4006')).toBe(true)
  expect(isCorrect(item, '04006')).toBe(false)
  expect(isCorrect(item, '4,006')).toBe(true)
})
test('number answers compare normalized values', () => {
  const item = { answer: { kind: 'number', value: 1200 } } as Item
  expect(isCorrect(item, '1,200.')).toBe(true)
  expect(isCorrect(item, '1201')).toBe(false)
  expect(isCorrect(item, 'abc')).toBe(false)
})
test('choice answers compare choice id', () => {
  const item = { answer: { kind: 'choice', choiceId: 'b' } } as Item
  expect(isCorrect(item, 'b')).toBe(true)
  expect(isCorrect(item, 'a')).toBe(false)
})

test.each([['$450', 450], ['$1,200', 1200], [' $36 ', 36], ['$ 5', 5], ['$$5', null], ['5$', null], ['$', null]] as [string, number | null][])
  ('number answers accept one leading dollar sign: %s', (raw, out) => expect(normalizeNumber(raw)).toBe(out))
test('number and digits items both accept one leading $ (R31)', () => {
  expect(isCorrect({ answer: { kind: 'number', value: 450 } } as Item, '$450')).toBe(true)
  expect(isCorrect({ answer: { kind: 'digits', value: '450' } } as Item, '$450')).toBe(true)
})
test.each([
  ['$1,250', true], ['1250.', true], ['$1250.', true], [' $1 250 ', true], ['1250', true],
  ['$$1250', false], ['1250..', false], ['1250$', false], ['$01250', false], ['01250.', false], ['12.50', false],
] as [string, boolean][])('digits money answer 1250: %s -> %s (R31)', (given, ok) => {
  expect(isCorrect({ answer: { kind: 'digits', value: '1250' } } as Item, given)).toBe(ok)
})
test('digits answers still keep leading zeros with $ and a trailing period', () => {
  const item = { answer: { kind: 'digits', value: '4006' } } as Item
  expect(isCorrect(item, '$04006')).toBe(false)
  expect(isCorrect(item, '04006.')).toBe(false)
  expect(isCorrect(item, '$4,006.')).toBe(true)
})

// ---- Stage 2: fraction, money and time answers ----
import { answerNote, answerText, parseDecimal, parseFraction, parseMoney, parseTime } from '../../src/domain/answers'
import type { Answer, Frac } from '../../src/domain/types'

const f = (whole: number, num: number, den: number): Frac => ({ whole, num, den })
const fracItem = (value: Frac, extra: Partial<Extract<Answer, { kind: 'fraction' }>> = {}): Item =>
  ({ answer: { kind: 'fraction', value, ...extra } }) as Item

test.each([['3/4', f(0, 3, 4)], ['1 3/4', f(1, 3, 4)], ['2', f(2, 0, 1)], [' 3 / 4 ', f(0, 3, 4)], ['3/0', null], ['-1/2', null], ['1/', null], ['a/b', null], ['', null], ['1.5', null]] as [string, Frac | null][])
  ('parseFraction(%s)', (raw, out) => expect(parseFraction(raw)).toEqual(out))

test('fraction answer: equal value correct with note; simplest correct without', () => {
  const it = fracItem(f(0, 3, 4))
  expect(isCorrect(it, '6/8')).toBe(true)
  expect(answerNote(it, '6/8')).toBe('unsimplified')
  expect(isCorrect(it, '3/4')).toBe(true)
  expect(answerNote(it, '3/4')).toBeUndefined()
  expect(isCorrect(it, '1')).toBe(false)
  expect(isCorrect(it, '3/0')).toBe(false)
  expect(answerNote(it, '1')).toBeUndefined()
})
test('4/4 for 1 is correct and noted; 0/5 for 0 is correct', () => {
  expect(isCorrect(fracItem(f(1, 0, 1)), '4/4')).toBe(true)
  expect(answerNote(fracItem(f(1, 0, 1)), '4/4')).toBe('unsimplified')
  expect(isCorrect(fracItem(f(0, 0, 1)), '0/5')).toBe(true)
})
test('improper where mixed is usual is correct with the note', () => {
  const it = fracItem(f(1, 1, 2))
  expect(isCorrect(it, '3/2')).toBe(true)
  expect(answerNote(it, '3/2')).toBe('unsimplified')
  expect(isCorrect(it, '1 2/4')).toBe(true)
  expect(answerNote(it, '1 2/4')).toBe('unsimplified')
  expect(answerNote(it, '1 1/2')).toBeUndefined()
})
test('mustSimplify: 6/8 wrong, 3/4 right', () => {
  const it = fracItem(f(0, 3, 4), { mustSimplify: true })
  expect(isCorrect(it, '6/8')).toBe(false)
  expect(isCorrect(it, '3/4')).toBe(true)
  expect(answerNote(it, '6/8')).toBeUndefined()
})
test('form mixed: 7/4 wrong, 1 3/4 right; form improper: 1 3/4 wrong, 7/4 right', () => {
  const mixed = fracItem(f(1, 3, 4), { form: 'mixed' })
  expect(isCorrect(mixed, '7/4')).toBe(false)
  expect(isCorrect(mixed, '1 3/4')).toBe(true)
  const improper = fracItem(f(0, 7, 4), { form: 'improper' })
  expect(isCorrect(improper, '1 3/4')).toBe(false)
  expect(isCorrect(improper, '7/4')).toBe(true)
  expect(answerNote(improper, '7/4')).toBeUndefined()
})

test.each([['5', 500], ['5.0', 500], ['$5.00', 500], ['.75', 75], ['0.75', 75], ['5.5', 550], ['1,250.00', 125000], ['5.505', null], ['5..5', null], ['', null], ['.', null], ['$', null]] as [string, number | null][])
  ('parseMoney(%s)', (raw, out) => expect(parseMoney(raw)).toBe(out))
test('money answers compare cents', () => {
  const it = { answer: { kind: 'money', cents: 550 } } as Item
  expect(isCorrect(it, '5.5')).toBe(true)
  expect(isCorrect(it, '$5.50')).toBe(true)
  expect(isCorrect(it, '5.05')).toBe(false)
  expect(isCorrect(it, '5.505')).toBe(false)
})

test.each([
  ['2:45', 'clock', { hours: 2, minutes: 45 }], ['12:00', 'clock', { hours: 12, minutes: 0 }], ['2:5', 'clock', null], ['12:60', 'clock', null], ['13:00', 'clock', null], ['0:30', 'clock', null],
  ['1h 30m', 'duration', { hours: 1, minutes: 30 }], ['0h 45m', 'duration', { hours: 0, minutes: 45 }], ['1h 75m', 'duration', null],
] as [string, 'clock' | 'duration', { hours: number; minutes: number } | null][])
  ('parseTime(%s, %s)', (raw, mode, out) => expect(parseTime(raw, mode)).toEqual(out))
test('time answers', () => {
  const clock = { answer: { kind: 'time', hours: 2, minutes: 45, mode: 'clock' } } as Item
  expect(isCorrect(clock, '2:45')).toBe(true)
  expect(isCorrect(clock, '2:46')).toBe(false)
  expect(isCorrect(clock, '14:45')).toBe(false)
  const dur = { answer: { kind: 'time', hours: 1, minutes: 30, mode: 'duration' } } as Item
  expect(isCorrect(dur, '1h 30m')).toBe(true)
  expect(isCorrect(dur, '0h 90m')).toBe(false)
})

test('Stage 1 answer kinds behave exactly as before', () => {
  const n = { answer: { kind: 'number', value: 12 } } as Item
  expect(isCorrect(n, '12')).toBe(true)
  expect(isCorrect(n, '12.')).toBe(true)
  expect(isCorrect(n, '12/1')).toBe(false)
  expect(answerNote(n, '12')).toBeUndefined()
  expect(answerNote({ answer: { kind: 'choice', choiceId: 'a' } } as Item, 'a')).toBeUndefined()
})

test('answerText: fraction, money, clock, duration', () => {
  expect(answerText(fracItem(f(1, 3, 4)))).toBe('1 3/4')
  expect(answerText({ answer: { kind: 'money', cents: 1250 } } as Item)).toBe('$12.50')
  expect(answerText({ answer: { kind: 'time', hours: 2, minutes: 45, mode: 'clock' } } as Item)).toBe('2:45')
  expect(answerText({ answer: { kind: 'time', hours: 3, minutes: 5, mode: 'clock' } } as Item)).toBe('3:05')
  expect(answerText({ answer: { kind: 'time', hours: 1, minutes: 30, mode: 'duration' } } as Item)).toBe('1 hour 30 minutes')
  expect(answerText({ answer: { kind: 'time', hours: 2, minutes: 1, mode: 'duration' } } as Item)).toBe('2 hours 1 minute')
  expect(answerText({ answer: { kind: 'number', value: 42 } } as Item)).toBe('42')
})

test('improper-valued answers: judged against the expected shape', () => {
  const simplifyIt = fracItem(f(0, 3, 2), { mustSimplify: true })
  expect(isCorrect(simplifyIt, '3/2')).toBe(true)
  expect(answerNote(simplifyIt, '3/2')).toBeUndefined()
  expect(isCorrect(simplifyIt, '6/4')).toBe(false)
  const plain = fracItem(f(0, 3, 2))
  expect(isCorrect(plain, '3/2')).toBe(true)
  expect(answerNote(plain, '3/2')).toBeUndefined()
  expect(answerNote(plain, '6/4')).toBe('unsimplified')
  expect(answerNote(fracItem(f(1, 0, 1)), '4/4')).toBe('unsimplified')
  expect(answerNote(fracItem(f(0, 3, 4)), '6/8')).toBe('unsimplified')
})

test('a mixed number with an improper fraction part is not the usual shape', () => {
  // Wrong when the mixed form was asked for.
  const mixed = fracItem(f(2, 1, 4), { form: 'mixed' })
  expect(isCorrect(mixed, '1 5/4')).toBe(false)
  expect(isCorrect(mixed, '2 1/4')).toBe(true)
  // Correct with the note otherwise.
  const plain = fracItem(f(11, 5, 12))
  expect(isCorrect(plain, '10 17/12')).toBe(true)
  expect(answerNote(plain, '10 17/12')).toBe('unsimplified')
  expect(answerNote(plain, '11 5/12')).toBeUndefined()
  expect(answerNote(fracItem(f(0, 3, 2)), '0 3/2')).toBeUndefined()
})
test('Ruling R5: asked form but not in lowest terms is correct with the note', () => {
  const improper = fracItem(f(0, 11, 4), { form: 'improper' })
  expect(isCorrect(improper, '22/8')).toBe(true)
  expect(answerNote(improper, '22/8')).toBe('unsimplified')
  const mixed = fracItem(f(2, 3, 4), { form: 'mixed' })
  expect(isCorrect(mixed, '2 6/8')).toBe(true)
  expect(answerNote(mixed, '2 6/8')).toBe('unsimplified')
  expect(isCorrect(mixed, '1 7/4')).toBe(false)
})

// ---- Stage 3: decimal answers ----

const decValue = (x: { units: number; places: number } | null): number | null => (x === null ? null : x.units / 10 ** x.places)

test.each([
  ['.5', 5 / 10], ['5.', 5], ['0.50', 0.5], ['007.5', 7.5], ['1,250.75', 1250.75], ['0.375', 0.375], ['5', 5],
  ['1,234,567', 1234567], ['0.000001', 0.000001], [' 2.5 ', 2.5],
  ['5.5.5', null], ['.', null], ['', null], ['-2.5', null], ['+2.5', null], ['1.2345678', null], ['2,50', null],
  ['12,34.5', null], [',250', null], ['1,,250', null], ['1.2,5', null], ['2.5a', null], ['$2.50', null], ['12.5%', null],
  ['1 250', null],
] as [string, number | null][])('parseDecimal(%j) = %s', (raw, out) => expect(decValue(parseDecimal(raw))).toBe(out))

test.each([['12.5%', 12.5], ['15%', 15], ['12.5', 12.5], [' 0.5 % ', 0.5], ['%', null], ['12.5%%', null], ['%12', null]] as [string, number | null][])
  ('parseDecimal(%j, percent) = %s', (raw, out) => expect(decValue(parseDecimal(raw, true))).toBe(out))

test('parseDecimal strips trailing zeros', () => {
  expect(parseDecimal('0.50')).toEqual({ units: 5, places: 1 })
  expect(parseDecimal('3.000')).toEqual({ units: 3, places: 0 })
})

test('decimal answers are graded by exact value; trailing zeros never matter', () => {
  const tenths = { answer: { kind: 'decimal', units: 3, places: 1 } } as Item
  expect(isCorrect(tenths, '0.30')).toBe(true)
  expect(isCorrect(tenths, '.3')).toBe(true)
  expect(isCorrect(tenths, '0.03')).toBe(false)
  expect(isCorrect(tenths, '3')).toBe(false)
  expect(isCorrect(tenths, 'abc')).toBe(false)
  const round = { answer: { kind: 'decimal', units: 35, places: 1 } } as Item
  expect(isCorrect(round, '3.50')).toBe(true)
  expect(isCorrect(round, '3.5')).toBe(true)
  expect(isCorrect(round, '3.46')).toBe(false)
  expect(answerNote(round, '3.50')).toBeUndefined()
})

test('percent answers accept the number with or without the % sign; plain decimals do not take %', () => {
  const pct = { answer: { kind: 'decimal', units: 125, places: 1, percent: true } } as Item
  expect(isCorrect(pct, '12.5%')).toBe(true)
  expect(isCorrect(pct, '12.50')).toBe(true)
  expect(isCorrect(pct, '0.125')).toBe(false)
  const plain = { answer: { kind: 'decimal', units: 125, places: 1 } } as Item
  expect(isCorrect(plain, '12.5%')).toBe(false)
})

test('answerText for decimals and percents', () => {
  expect(answerText({ answer: { kind: 'decimal', units: 375, places: 3 } } as Item)).toBe('0.375')
  expect(answerText({ answer: { kind: 'decimal', units: 125, places: 1, percent: true } } as Item)).toBe('12.5%')
  expect(answerText({ answer: { kind: 'decimal', units: 300, places: 2 } } as Item)).toBe('3')
  expect(answerText({ answer: { kind: 'decimal', units: 125075, places: 2 } } as Item)).toBe('1250.75')
})

describe('signed answers (Stage 4 §8.1)', () => {
  const signedNum = (value: number): Item => ({ signed: true, answer: { kind: 'number', value } }) as Item
  const signedMoney = (cents: number, negative?: true): Item => ({ signed: true, answer: { kind: 'money', cents, ...(negative ? { negative } : {}) } }) as Item
  const signedDecItem = (s: string): Item => {
    const v = sdec(s)
    return { signed: true, answer: { kind: 'decimal', units: v.d.units, places: v.d.places, ...(v.neg ? { negative: true } : {}) } } as Item
  }

  test.each([
    ['-5', -5], ['−5', -5], ['−0', 0], ['-0', 0], ['5', 5], [' −1,250 ', -1250],
    ['$−5', null], ['$-5', null], ['5−', null], ['−−5', null], ['--5', null], ['-−5', null], ['+5', null], ['−', null], ['- 5', null], ['', null],
  ] as [string, number | null][])('parseSignedNumber(%s) = %s', (raw, out) => expect(parseSignedNumber(raw)).toBe(out))

  const signedCents = (raw: string): number | null => {
    const m = parseSignedMoney(raw)
    return m === null ? null : m.neg ? -m.cents : m.cents
  }
  test.each([
    ['-$42.50', -4250], ['−42.5', -4250], ['−$0.00', 0], ['$42.50', 4250], ['-$ 42.50', -4250],
    ['$−5', null], ['$-5', null], ['5−', null], ['−−5', null], ['+5', null], ['−', null], ['- 5', null], ['−$', null], ['-4.255', null],
  ] as [string, number | null][])('parseSignedMoney(%s) = %s cents', (raw, out) => expect(signedCents(raw)).toBe(out))
  test('−$0.00 reads as 0 with no sign', () => expect(parseSignedMoney('−$0.00')).toEqual({ cents: 0, neg: false }))

  test.each([
    ['-1.50', '-1.5'], ['−0.25', '-0.25'], ['3.0', '3'], ['−0.0', '0'], ['-.5', '-0.5'],
    ['$−5', null], ['5−', null], ['−−5', null], ['+5', null], ['−', null], ['- 5', null], ['-1.2.3', null],
  ] as [string, string | null][])('parseSignedDecimal(%s) = %s', (raw, out) => {
    const d = parseSignedDecimal(raw)
    expect(d === null ? null : sText(d)).toBe(out)
  })

  test('unsigned parsers still refuse a sign', () => {
    expect(parseDecimal('-2.5')).toBeNull()
    expect(parseMoney('-5')).toBeNull()
    expect(normalizeNumber('-5')).toBe(-5)
  })

  // Results recorded on master (6b44bc0) before Stage 4: unsigned items grade exactly as before.
  const INPUTS = ['5', '-5', '−5', '$5', '$-5', '-$5', '5.', '+5', '−0', '0', '-0', '5.00', '-5.00', '−5.00', '1.5', '-1.5', '−1.5', '1.50']
  test.each([
    [{ kind: 'number', value: 5 }, ['5', '$5', '5.']],
    [{ kind: 'number', value: -5 }, ['-5', '$-5']],
    [{ kind: 'number', value: 0 }, ['0', '-0']],
    [{ kind: 'money', cents: 500 }, ['5', '$5', '5.', '5.00']],
    [{ kind: 'money', cents: 0 }, ['0']],
    [{ kind: 'decimal', units: 15, places: 1 }, ['1.5', '1.50']],
    [{ kind: 'decimal', units: 0, places: 0 }, ['0']],
  ] as [Item['answer'], string[]][])('unsigned %o accepts exactly %o', (answer, accepted) => {
    expect(INPUTS.filter(i => isCorrect({ answer } as Item, i))).toEqual(accepted)
  })

  test('grading signed numbers', () => {
    expect(isCorrect(signedNum(-5), '-5')).toBe(true)
    expect(isCorrect(signedNum(-5), '−5')).toBe(true)
    expect(isCorrect(signedNum(-5), '5')).toBe(false)
    expect(isCorrect(signedNum(-5), '$-5')).toBe(false)
    expect(isCorrect(signedNum(5), '-5')).toBe(false)
    expect(isCorrect(signedNum(0), '0')).toBe(true)
    expect(isCorrect(signedNum(0), '−0')).toBe(true)
  })
  test('grading signed money', () => {
    expect(isCorrect(signedMoney(1750, true), '−17.50')).toBe(true)
    expect(isCorrect(signedMoney(1750, true), '-$17.5')).toBe(true)
    expect(isCorrect(signedMoney(1750, true), '17.50')).toBe(false)
    expect(isCorrect(signedMoney(1750), '−17.50')).toBe(false)
    expect(isCorrect(signedMoney(1750), '$17.50')).toBe(true)
    expect(isCorrect(signedMoney(0), '0')).toBe(true)
    expect(isCorrect(signedMoney(0), '−$0.00')).toBe(true)
  })
  test('grading signed decimals', () => {
    expect(isCorrect(signedDecItem('-1.5'), '-1.50')).toBe(true)
    expect(isCorrect(signedDecItem('-1.5'), '−1.5')).toBe(true)
    expect(isCorrect(signedDecItem('-1.5'), '1.5')).toBe(false)
    expect(isCorrect(signedDecItem('1.5'), '-1.5')).toBe(false)
    expect(isCorrect(signedDecItem('0'), '−0.0')).toBe(true)
    expect(isCorrect(signedDecItem('-0.1'), '-0.10000')).toBe(true)
  })

  test.each([
    ['number', '−1,250', '-1250'], ['number', '−0', '0'], ['number', '7', '7'], ['number', '$−5', null],
    ['decimal', '-1.50', '-1.5'], ['decimal', '−0.0', '0'], ['decimal', '−', null],
    ['money', '−42.5', '-42.50'], ['money', '-$42.50', '-42.50'], ['money', '−$0', '0.00'], ['money', '5', '5.00'], ['money', '$−5', null],
  ] as ['number' | 'decimal' | 'money', string, string | null][])('signedEntry(%s, %s) = %s', (kind, typed, out) => {
    expect(signedEntry(kind, typed)).toBe(out)
  })

  test('answerText shows the true minus sign', () => {
    expect(answerText(signedNum(-5))).toBe('−5')
    expect(answerText(signedMoney(4250, true))).toBe('−$42.50')
    expect(answerText(signedDecItem('-1.25'))).toBe('−1.25')
    expect(answerText(signedNum(5))).toBe('5')
    expect(answerText(signedMoney(4250))).toBe('$42.50')
  })
})

describe('rounded answers with alsoAccept (Stage 5 §8.4)', () => {
  // A circle of radius 4, area to the nearest tenth: π gives 50.3, π = 3.14 gives 50.2.
  const rounded = { answer: { kind: 'decimal', units: 503, places: 1, alsoAccept: [{ units: 502, places: 1 }] } } as Item

  test('the key and every alsoAccept value are graded correct, trailing zeros never mattering', () => {
    expect(isCorrect(rounded, '50.3')).toBe(true)
    expect(isCorrect(rounded, '50.30')).toBe(true)
    expect(isCorrect(rounded, '50.2')).toBe(true)
    expect(isCorrect(rounded, '50.20')).toBe(true)
  })

  test('the unrounded value, either way, is graded wrong (the item asked for a rounding)', () => {
    for (const unrounded of ['50.24', '50.27', '50.265', '50.2654', '50.25']) expect(isCorrect(rounded, unrounded)).toBe(false)
  })

  test('other values and junk are wrong', () => {
    for (const other of ['50', '50.4', '50.1', '25.1', '', 'abc', '50.2 50.3']) expect(isCorrect(rounded, other)).toBe(false)
  })

  test('an empty alsoAccept grades exactly as no field', () => {
    const empty = { answer: { kind: 'decimal', units: 503, places: 1, alsoAccept: [] } } as unknown as Item
    expect(isCorrect(empty, '50.3')).toBe(true)
    expect(isCorrect(empty, '50.2')).toBe(false)
  })

  test('several alsoAccept values are each accepted', () => {
    const two = { answer: { kind: 'decimal', units: 616, places: 0, alsoAccept: [{ units: 615, places: 0 }, { units: 6150, places: 1 }] } } as Item
    expect(isCorrect(two, '616')).toBe(true)
    expect(isCorrect(two, '615')).toBe(true)
    expect(isCorrect(two, '615.0')).toBe(true)
    expect(isCorrect(two, '615.4')).toBe(false)
  })

  test('answerText shows the key', () => {
    expect(answerText(rounded)).toBe('50.3')
  })
})
