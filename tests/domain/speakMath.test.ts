import { expect, test } from 'vitest'
import { speakFrac, speakMath } from '../../src/domain/speakMath'
import { speakText } from '../../src/domain/items/wholeOpsCommon'
import type { Frac } from '../../src/domain/types'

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
