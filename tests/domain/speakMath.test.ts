import { expect, test } from 'vitest'
import { speakFrac, speakMath } from '../../src/domain/speakMath'
import { speakText } from '../../src/domain/items/wholeOpsCommon'
import type { Frac } from '../../src/domain/types'
import speakStage3 from '../fixtures/speak-stage3.hashes.json'
import speakStage4 from '../fixtures/speak-stage4.hashes.json'
import { speakHashes, STAGE4_STRANDS } from '../helpers/speakSnapshot'
import { expectSpeakClean } from '../helpers/speakClean'

const f = (whole: number, num: number, den: number): Frac => ({ whole, num, den })

test.each([
  [f(0, 1, 2), 'one half'],
  [f(0, 3, 4), 'three fourths'],
  [f(0, 5, 12), 'five twelfths'],
  [f(1, 3, 8), 'one and three eighths'],
  [f(2, 0, 1), 'two'],
  [f(1, 1, 2), 'one and a half'],
  [f(0, 3, 2), 'three halves'],
  [f(0, 1, 3), 'one third'],
  [f(0, 2, 5), 'two fifths'],
  [f(0, 7, 9), 'seven ninths'],
  [f(0, 9, 20), 'nine twentieths'],
  [f(0, 45, 60), 'forty-five sixtieths'],
  [f(0, 1, 21), 'one twenty-first'],
  [f(0, 0, 1), 'zero'],
  [f(0, 21, 100), 'twenty-one hundredths'],
  [f(0, 1, 100), 'one hundredth'],
  [f(0, 3, 1000), 'three thousandths'],
  [f(0, 7, 200), 'seven two hundredths'],
])('speakFrac(%o) is "%s"', (fr, words) => {
  expect(speakFrac(fr)).toBe(words)
})

test.each([
  ['3/4 cup', 'three fourths of a cup'],
  ['$5.50', 'five dollars and fifty cents'],
  ['$5.00', 'five dollars'],
  ['$0.75', 'seventy-five cents'],
  ['$1.01', 'one dollar and one cent'],
  ['2:05', 'two oh five'],
  ['2:45', 'two forty-five'],
  ['2:00', "two o'clock"],
  ['Add 1 3/8 inches to 2 1/2 inches.', 'Add one and three eighths inches to two and a half inches.'],
  ['Which is greater: 3/5 or 3/8?', 'Which is greater: three fifths or three eighths?'],
  ['What is 2/3 of 24?', 'What is two thirds of twenty-four?'],
  ['Divide top and bottom by 2: 45/60', 'Divide top and bottom by two: forty-five sixtieths'],
])('speakMath("%s") is "%s"', (text, words) => {
  expect(speakMath(text)).toBe(words)
})

test.each([
  'You buy 3 shirts at $12 each and a hat for $5. What is the total cost?',
  '47 + 38 = ?',
  'A coworker simplified 3 + 4 × (6 − 2). Each line is one step.',
  'Start: 1,250 ÷ 5',
])('Stage 1 text with no fractions reads as speakText does: %s', text => {
  expect(speakMath(text)).toBe(speakText(text))
})

// ---- Stage 3: decimals, percents and ratios ----
test.each([
  ['0.375', 'zero point three seven five'],
  ['2.5', 'two point five'],
  ['1,250.75', 'one thousand two hundred fifty point seven five'],
  ['15%', 'fifteen percent'],
  ['12.5%', 'twelve point five percent'],
  ['0.05', 'zero point zero five'],
  ['What is 2.5 + 0.75?', 'What is two point five plus zero point seven five?'],
  ['Write 0.4 as a percent.', 'Write zero point four as a percent.'],
  ['The tax is 8% of $25.00.', 'The tax is eight percent of twenty-five dollars.'],
  ['Mix paint 3 : 2 red to white.', 'Mix paint three to two red to white.'],
  ['The ratio is 4 : 5.', 'The ratio is four to five.'],
  ['3 : 2', 'three to two'],
  ['12 : 30', 'twelve to thirty'],
  ['4 : 6 = 10 : 15', 'four to six equals ten to fifteen'],
  ['Gas costs $3.49 a gallon. You buy 2.5 gallons.', 'Gas costs three dollars and forty-nine cents a gallon. You buy two point five gallons.'],
])('speakMath("%s") is "%s"', (text, words) => {
  expect(speakMath(text)).toBe(words)
})

test.each([
  ['$3.49', 'three dollars and forty-nine cents'],
  ['7:45', 'seven forty-five'],
  ['3/4 cup', 'three fourths of a cup'],
  ['The bus leaves at 7:45.', 'The bus leaves at seven forty-five.'],
  ['Which is greater: 3/5 or 3/8?', 'Which is greater: three fifths or three eighths?'],
])('money, clock and fraction readings are unchanged: "%s"', (text, words) => {
  expect(speakMath(text)).toBe(words)
})

test('a sentence-ending period after a whole number is not a decimal point', () => {
  expect(speakMath('You have 5. Then you get 3.')).toBe(speakText('You have 5. Then you get 3.'))
})

test('a comma right after a number is kept, so the pause is read', () => {
  expect(speakText('1 is less than 5, so round down.')).toBe('one is less than five, so round down.')
  expect(speakText('Packs of 12, 15 and 18')).toBe('Packs of twelve, fifteen and eighteen')
  expect(speakText('It costs 1,250 dollars')).toBe('It costs one thousand two hundred fifty dollars')
})

test.each([
  ['A bolt is 1/4 inch long.', 'A bolt is one fourth of an inch long.'],
  ['A block of cheese weighs 7/8 pound.', 'A block of cheese weighs seven eighths of a pound.'],
  ['A recipe uses 1/2 cup of sugar.', 'A recipe uses one half of a cup of sugar.'],
  ['A pipe is 2/8 foot long.', 'A pipe is two eighths of a foot long.'],
  ['You worked 1/2 hour.', 'You worked one half of an hour.'],
  // mixed numbers and plural units read as before
  ['You worked 2 3/5 hours.', 'You worked two and three fifths hours.'],
  ['A recipe calls for 8/5 cups of broth.', 'A recipe calls for eight fifths cups of broth.'],
  // a fraction not followed by a unit is unchanged
  ['What is 3/4 of 12?', 'What is three fourths of twelve?'],
])('a simple fraction of a singular unit is read "of a": %s', (text, spoken) => {
  expect(speakMath(text)).toBe(spoken)
})

// ---- Stage 4: signs, powers, roots and absolute value (spec §8.4) ----
test.each([
  // a sign: at the start, after an operator, after "(", "|" or a word
  ['−5', 'negative five'],
  ['-5', 'negative five'],
  ['−5 + 3', 'negative five plus three'],
  ['4 + −7', 'four plus negative seven'],
  ['6 × −2', 'six times negative two'],
  ['−12 ÷ −3', 'negative twelve divided by negative three'],
  ['x = −4', 'x equals negative four'],
  ['5 − (−3)', 'five minus negative three'],
  ['(−3)', 'negative three'],
  ['−6 + (−4)', 'negative six plus negative four'],
  ['7 × (−2)', 'seven times negative two'],
  ['(−$4.25)', 'negative four dollars and twenty-five cents'],
  ['(−1.5) + 2', 'negative one point five plus two'],
  // a parenthesis around more than a signed number stays
  // after a number ("2(−3)" means times) the parenthesis stays, so the sign is not read as minus
  ['2(−3)', 'two open parenthesis negative three close parenthesis'],
  ['(−3 + 5)', 'open parenthesis negative three plus five close parenthesis'],
  // a power after the parenthesis keeps it: (−2)² and −2² read differently
  ['−2²', 'negative two squared'],
  ['The low was −12 degrees.', 'The low was negative twelve degrees.'],
  ['The balance is -15 dollars.', 'The balance is negative fifteen dollars.'],
  ['−1.25', 'negative one point two five'],
  // otherwise the subtraction operator
  ['8 − 3', 'eight minus three'],
  ['8 − −3', 'eight minus negative three'],
  ['8−3', 'eight minus three'],
  ['(2 + 1) − 4', 'open parenthesis two plus one close parenthesis minus four'],
  // hyphens inside words are untouched
  ['a half-gallon jug', 'a half-gallon jug'],
  ['forty-two', 'forty-two'],
  // money and degrees
  ['−$42.50', 'negative forty-two dollars and fifty cents'],
  ['Your balance is −$42.50.', 'Your balance is negative forty-two dollars and fifty cents.'],
  ['−5°', 'negative five degrees'],
  ['It is 30°F.', 'It is thirty degrees Fahrenheit.'],
  ['It is −5°C.', 'It is negative five degrees Celsius.'],
  // powers
  ['3²', 'three squared'],
  ['5³', 'five cubed'],
  ['2⁵', 'two to the fifth power'],
  ['3⁴', 'three to the fourth power'],
  ['10¹', 'ten to the first power'],
  ['7⁰', 'seven to the zero power'],
  ['10⁻⁴', 'ten to the negative fourth power'],
  ['10⁻¹', 'ten to the negative first power'],
  ['10¹²', 'ten to the twelfth power'],
  ['4.5 × 10⁶', 'four point five times ten to the sixth power'],
  ['(−2)²', 'open parenthesis negative two close parenthesis squared'],
  ['What is 3² + 4²?', 'What is three squared plus four squared?'],
  // roots and absolute value
  ['√49', 'the square root of forty-nine'],
  ['What is √144?', 'What is the square root of one hundred forty-four?'],
  ['|−8|', 'the absolute value of negative eight'],
  ['|8|', 'the absolute value of eight'],
  ['|−8| − 3', 'the absolute value of negative eight minus three'],
])('speakMath("%s") is "%s"', (text, words) => {
  expect(speakMath(text)).toBe(words)
})

test('(−2)² and −2² read differently: the parenthesis stays when a power follows', () => {
  expect(speakMath('(−2)²')).not.toBe(speakMath('−2²'))
})

// Explicit timeout: every template × 200 seeds (about 0.5–1 s alone, over 5 s under full-suite load).
test('every Stage 4 template reads aloud exactly as before Stage 5 (200 seeds each)', () => {
  const now = speakHashes(STAGE4_STRANDS)
  const before = speakStage4 as Record<string, string>
  expect(Object.keys(now).sort()).toEqual(Object.keys(before).sort())
  const changed = Object.keys(before).filter(k => now[k] !== before[k])
  expect({ count: changed.length, changed }).toEqual({ count: 0, changed: [] })
}, 30_000)

// Explicit timeout: every template × 200 seeds (about 0.5–1 s alone, over 5 s under full-suite load).
test('every Stage 1–3 template reads aloud exactly as before Stage 4 (200 seeds each)', () => {
  const now = speakHashes()
  const before = speakStage3 as Record<string, string>
  expect(Object.keys(now).sort()).toEqual(Object.keys(before).sort())
  const changed = Object.keys(before).filter(k => now[k] !== before[k])
  expect({ count: changed.length, changed }).toEqual({ count: 0, changed: [] })
}, 30_000)

test.each([
  'forty-two',
  'a half-gallon jug',
  'ten to the negative fourth power',
  'the absolute value of negative eight',
])('expectSpeakClean passes "%s"', s => {
  expectSpeakClean(s)
})

test.each(['−5', '3^4', '√49', '|8|', '3²', '10⁻⁴', '-5', '5 - 3', 'forty-', '8-3'])('expectSpeakClean rejects "%s"', s => {
  expect(() => expectSpeakClean(s)).toThrow()
})

// ---- Stage 5: square and cubic units, π (spec §8.5) ----
test.each([
  ['ft²', 'square feet'],
  ['m²', 'square meters'],
  ['in³', 'cubic inches'],
  ['cm³', 'cubic centimeters'],
  ['π', 'pi'],
  ['3.14', 'three point one four'],
  ['The room is 120 ft².', 'The room is one hundred twenty square feet.'],
  ['The patio is 1 m².', 'The patio is one square meter.'],
  ['A box holds 1,728 in³.', 'A box holds one thousand seven hundred twenty-eight cubic inches.'],
  ['The tank holds 2.5 m³ of water.', 'The tank holds two point five cubic meters of water.'],
  ['A tile is 0.25 ft².', 'A tile is zero point two five square feet.'],
  ['How many yd² of carpet?', 'How many square yards of carpet?'],
  // American spelling, as the prompts print it ("meters"; final review I2 item 6)
  ['A bead is 1 mm³.', 'A bead is one cubic millimeter.'],
  ['The lot is 3 km².', 'The lot is three square kilometers.'],
  ['A = πr²', 'A equals pi r squared'],
  ['C = 2πr', 'C equals two pi r'],
  ['Use 3.14 for π.', 'Use three point one four for pi.'],
  ['π × 4²', 'pi times four squared'],
  // a power that is not on a unit still reads as before
  ['5²', 'five squared'],
  ['x³', 'x cubed'],
])('speakMath("%s") is "%s"', (text, words) => {
  expect(speakMath(text)).toBe(words)
})
