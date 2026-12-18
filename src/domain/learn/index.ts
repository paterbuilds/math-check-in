import { additionLesson } from './addition'
import { readNumberLesson } from './chart'
import { writeNumberLesson } from './chartWrite'
import { placeValueLesson } from './chartValue'
import { decGridLesson, decMeaningLesson } from './chartDecimal'
import { countOnLesson, makeTenLesson } from './dotsAdd'
import { takeAwayLesson, thinkAdditionLesson, throughTenLesson } from './dotsSub'
import { arrayLesson, breakApartLesson, equalGroupsLesson } from './dotsMul'
import { rowsDivisionLesson, shareLesson } from './dotsDiv'
import { breakApartMultiplyLesson, placesAddLesson } from './breakApart'
import { changeCountUpLesson, countUpLesson } from './countUp'
import { readClockLesson } from './clockRead'
import { elapsedBetweenLesson, elapsedEndLesson } from './elapsed'
import { moneyCountLesson } from './moneyCount'
import { chooseUnitLesson } from './unitChoose'
import { convertLesson } from './convert'
import { rulerLesson } from './ruler'
import { gaugeLesson } from './gauge'
import { decToFracLesson, fracToDecByTenLesson, fracToDecDivideLesson } from './decFrac'
import { decimalDivisionLesson, divisionLesson } from './division'
import { decimalLesson, decimalMultiplyLesson } from './decimal'
import { negTimesHopsLesson, skipCountDivisionLesson } from './equalHops'
import { fracLikeLesson } from './fracAddSub'
import { fracOfAmountLesson } from './fracAmount'
import { fitLesson, fracDivideLesson } from './fracDivide'
import { compareBarsLesson, compareCommonLesson, compareCrossLesson } from './fracCompare'
import { fracEquivalentLesson } from './fracEquivalent'
import { fracMeaningLesson } from './fracMeaning'
import { toImproperLesson, toMixedLesson } from './fracMixed'
import { mixedAddSubLesson } from './fracMixedOps'
import { fracMultiplyLesson } from './fracMultiply'
import { fracSimplifyLesson } from './fracSimplify'
import { fracUnlikeLesson } from './fracUnlike'
import { absLesson } from './lineAbs'
import { orderOnLineLesson } from './lineCompare'
import { decCompareLesson } from './lineDecCompare'
import { negMeaningLesson } from './lineMeaning'
import { roundLesson } from './lineRound'
import { negAddLesson, negDecLesson, negSubLesson } from './lineSigned'
import { multiplicationLesson } from './multiplication'
import { negMulDivLesson } from './negatives'
import { partialQuotientsLesson } from './partialQuotients'
import { placeCompareLesson } from './placeCompare'
import { readPointLesson } from './numberline'
import { changePctLesson, newAmountLesson } from './pctChange'
import { appLesson, saleOneStepLesson } from './pctApps'
import { findPctLesson, findWholeLesson } from './pctFind'
import { decToPctLesson, fracToPctLesson, pctToDecLesson, pctToFracLesson } from './pctConvert'
import { pctOfLesson } from './pctOf'
import { pctBarLesson, pctGridLesson, pctMoneyLesson } from './pctMeaning'
import { proportionLesson } from './proportion'
import { equalRatioLesson, ratioPartsLesson, ratioTableLesson } from './ratio'
import { betterBuyLesson, unitRateLesson } from './rate'
import { orderLesson } from './order'
import { expEvaluateLesson, expMeaningLesson } from './powers'
import { fromScientificLesson, toScientificLesson } from './sci'
import { signRuleAddLesson } from './signRule'
import { subtractionLesson } from './subtraction'
import { takeOneLesson } from './takeOne'
import { zeroPairsLesson } from './zeroPairs'
import { missingSideLesson, rectPerimeterLesson, trianglePerimeterLesson } from './perimeter'
import { FEET, INCHES, YARDS } from '../items/geometry/geoCommon'
import { gridAreaLesson, rectAreaLesson } from './areaRect'
import { METERS } from '../items/geometry/geoCommon'
import { parallelogramAreaLesson, triAreaLesson } from './areaTriangle'
import { holeLesson, houseLesson, lShapeLesson } from './areaComposite'
import { circleLesson } from './circles'
import { boxVolumeLesson, cubesLesson } from './volumeBox'
import { boxSurfaceLesson, cylinderVolumeLesson, trapezoidLesson } from './formulaSheet'
import { pythagoreanLesson } from './pythagorean'
import { tableCellLesson, tableTwoLesson } from './dataTable'
import { biggestChangeLesson, graphDiffLesson, graphReadLesson } from './graphs'
import { pieAmountLesson, pieLargestLesson, pieTogetherLesson } from './pie'
import { meanBalanceLesson, meanLesson, medianCountLesson, medianCrossLesson, modeDotLesson, modeListLesson, rangeLesson } from './measures'
import { probFormsLesson, probStoryLesson, probTableLesson } from './probability'
import { rootBetweenLesson, rootRoundLesson, rootTilesLesson, rootTryLesson } from './roots'
import type { AnyLesson } from './types'

export type { AnyLesson, BoardRow, ChartDots, ChartLesson, ChartStep, Counter, DotBlock, FigureLesson, FigureStep, FracBar, DivisionLesson, DivisionMark, DivisionRow, DivisionStep, Lesson, LessonStep, Hops, LineHop, LinePoint, LineStack, LinesLesson, LinesStep, Mark, NumberLineLesson, NumberLineStep, Span } from './types'

const BILLS = { kind: 'dataTable' as const, title: 'Monthly bills', columns: ['Bill', 'March', 'April', 'May'], rows: [['Phone', '$40', '$30', '$80'], ['Internet', '$60', '$35', '$45'], ['Water', '$40', '$60', '$40']] }
const HOURS = { kind: 'dataTable' as const, title: 'Hours worked', columns: ['Name', 'Friday', 'Saturday', 'Sunday'], rows: [['Ana', '6', '8', '5'], ['Ben', '7', '9', '6'], ['Carla', '4', '7', '8']] }

const MEALS = { kind: 'barGraph' as const, title: 'Meals sold', valueLabel: 'Meals', categories: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], values: [40, 25, 30, 55, 25, 20], max: 70, step: 10 }
const BILL = { kind: 'lineGraph' as const, title: 'Electric bill', valueLabel: 'Dollars', categories: ['March', 'April', 'May', 'June', 'July'], series: [{ label: 'Bill', values: [130, 90, 140, 190, 90] }], min: 40, max: 220, step: 20 }

const SALES = { kind: 'pieChart' as const, title: 'Sales by department', slices: [{ label: 'Hats', percent: 30 }, { label: 'Coats', percent: 15 }, { label: 'Jeans', percent: 35 }, { label: 'Shirts', percent: 15 }, { label: 'Socks', percent: 5 }], total: { value: 4000, unit: '$' } }
const BUDGET = { kind: 'pieChart' as const, title: 'Monthly budget', slices: [{ label: 'Savings', percent: 15 }, { label: 'Utilities', percent: 10 }, { label: 'Clothes', percent: 15 }, { label: 'Rent', percent: 25 }, { label: 'Food', percent: 25 }, { label: 'Gas', percent: 10 }], total: { value: 4000, unit: '$' } }

const CAFE = { kind: 'dotPlot' as const, label: 'Hours worked', min: 3, max: 11, values: [3, 4, 4, 4, 7, 7, 7, 7, 8, 10, 10] }
const CAFE2 = { kind: 'dotPlot' as const, label: 'Hours worked', min: 6, max: 11, values: [7, 8, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11] }

const RAFFLE = { kind: 'dataTable' as const, title: 'Raffle tickets sold', columns: ['Seller', 'Tickets'], rows: [['Ana', '12'], ['Ben', '18'], ['Carla', '10']] }

/** Examples for each skill that has a lesson, easiest first. "Another example" moves through them in order. */
const EXAMPLES: Record<string, (() => AnyLesson)[]> = {
  'add-multidigit': [() => additionLesson(478, 256), () => additionLesson(85, 47), () => additionLesson(3649, 1273), () => placesAddLesson(367, 258), () => placesAddLesson(2745, 1638)],
  'sub-multidigit': [
    ...[[82, 47], [635, 281], [1526, 378]].map(([a, b]) => () => subtractionLesson(a, b, 'sub-multidigit')),
    () => countUpLesson(64, 28, 'sub-multidigit'), () => countUpLesson(725, 368, 'sub-multidigit'),
  ],
  'sub-across-zeros': [
    ...[[503, 268], [800, 356], [3004, 1278]].map(([a, b]) => () => subtractionLesson(a, b, 'sub-across-zeros')),
    () => takeOneLesson(700, 438), () => takeOneLesson(5000, 2364), () => countUpLesson(900, 365, 'sub-across-zeros'),
  ],
  'dec-add-sub': [() => decimalLesson('4.5', '12.75', '+', 'dec-add-sub'), () => decimalLesson('12.4', '3.85', '−', 'dec-add-sub'), () => decimalLesson('15', '6.38', '−', 'dec-add-sub')],
  'money-change': [
    ...[['10.00', '4.27'], ['20.00', '13.65'], ['50.00', '32.89']].map(([a, b]) => () => decimalLesson(a, b, '−', 'money-change')),
    () => changeCountUpLesson('10.00', '6.35'), () => changeCountUpLesson('20.00', '12.48'),
  ],
  'mul-multidigit': [() => multiplicationLesson(68, 7), () => multiplicationLesson(47, 36), () => multiplicationLesson(253, 48), () => breakApartMultiplyLesson(46, 8), () => breakApartMultiplyLesson(327, 6)],
  'div-long': [...[[824, 4], [1512, 6], [966, 23]].map(([a, b]) => () => divisionLesson(a, b)), () => partialQuotientsLesson(936, 4), () => partialQuotientsLesson(1288, 23)],
  'dec-multiply': [
    ...[['1.2', '4'], ['3.4', '2.6'], ['2.35', '1.8']].map(([a, b]) => () => decimalMultiplyLesson(a, b)),
    () => decimalMultiplyLesson('4.3', '2.8', 'estimate'), () => decimalMultiplyLesson('5.75', '2.4', 'estimate'),
  ],
  'dec-divide': [['9.36', '4'], ['7.4', '4'], ['4.56', '1.2']].map(([a, b]) => () => decimalDivisionLesson(a, b)),
  'order-of-ops': [
    () => orderLesson([18, '-', 2, '×', '(', 4, '+', 3, ')']),
    () => orderLesson([12, '÷', 3, '×', 5, '-', 6]),
    () => orderLesson(['(', 25, '-', 7, ')', '÷', 6, '+', 4, '×', 9]),
  ],
  'exp-order-of-ops': [
    () => orderLesson([5, '+', 3, '^', 2, '×', 2], 'exp-order-of-ops'),
    () => orderLesson(['(', 9, '-', 5, ')', '^', 2, '÷', 8], 'exp-order-of-ops'),
    () => orderLesson([2, '^', 3, '+', 4, '×', '(', 6, '-', 1, ')', '^', 2], 'exp-order-of-ops'),
  ],
  'exp-meaning': [[3, 4], [7, 2], [10, 5]].map(([b, e]) => () => expMeaningLesson(b, e)),
  'exp-evaluate': [[3, 4], [2, 5], [6, 3]].map(([b, e]) => () => expEvaluateLesson(b, e)),
  'neg-mul-div': [() => negMulDivLesson(-6, '×', 7), () => negMulDivLesson(-8, '×', -5), () => negMulDivLesson(72, '÷', -9), () => negTimesHopsLesson(-4, 5), () => negTimesHopsLesson(3, -7)],
  'sci-notation': [() => fromScientificLesson('4.5', 6), () => fromScientificLesson('3.2', -4), () => toScientificLesson('4,500,000')],
  'number-line': [() => readPointLesson(0, 100, 10, 2, 65), () => readPointLesson(0, 40, 10, 5, 26), () => readPointLesson(0, 500, 100, 4, 275)],
  'compare-order': [
    () => orderOnLineLesson([58, 47], { min: 40, max: 60, tick: 1, labelEvery: 5 }),
    () => orderOnLineLesson([4830, 4760], { min: 4700, max: 4900, tick: 10, labelEvery: 5 }),
    () => orderOnLineLesson([420, 385, 460], { min: 350, max: 500, tick: 10, labelEvery: 5 }),
    () => placeCompareLesson(6518, 6581, { min: 6500, max: 6600, tick: 5, labelEvery: 4 }),
    () => placeCompareLesson(985, 1020, { min: 950, max: 1050, tick: 5, labelEvery: 4 }),
  ],
  'rounding': [() => roundLesson('4680', 3), () => roundLesson('352', 1), () => roundLesson('7450', 2)],
  'dec-round': [() => roundLesson('3.27', -1), () => roundLesson('12.6', 0), () => roundLesson('0.845', -2)],
  'dec-compare': [
    () => decCompareLesson('0.5', '0.47', { min: 0.4, max: 0.6, tick: 0.01, labelEvery: 5 }),
    () => decCompareLesson('2.3', '2.38', { min: 2.25, max: 2.45, tick: 0.01, labelEvery: 5 }),
    () => decCompareLesson('0.41', '0.403', { min: 0.4, max: 0.42, tick: 0.001, labelEvery: 5 }),
  ],
  'neg-meaning': [() => negMeaningLesson('floors', 3), () => negMeaningLesson('temperature', 6), () => negMeaningLesson('money', 9)],
  'neg-compare': [[-3, -7], [2, -5], [-4, 1, -9]].map(nums => () => orderOnLineLesson(nums, { min: -10, max: 10, tick: 1, labelEvery: 2 }, 'neg-compare')),
  'abs-value': [-6, 4, -9].map(n => () => absLesson(n)),
  'neg-add': [...[[-4, 7], [-3, -6], [-8, 13]].map(([a, b]) => () => negAddLesson(a, b)), () => zeroPairsLesson(5, -8), () => signRuleAddLesson(-38, 15), () => signRuleAddLesson(-24, -17)],
  'neg-subtract': [[5, -3], [3, 7], [-6, -4]].map(([a, b]) => () => negSubLesson(a, b)),
  'neg-dec-add-sub': [() => negDecLesson('−2.5', '+', '4'), () => negDecLesson('2.75', '−', '4.5'), () => negDecLesson('1.5', '−', '−2.25')],
  'read-numbers': [47385, 306412, 2050008].map(n => () => readNumberLesson(n)),
  'type-spoken-numbers': [60408, 7052, 3005090].map(n => () => writeNumberLesson(n)),
  'place-value': [[7260, 2], [345812, 4], [1583964, 6]].map(([n, place]) => () => placeValueLesson(n, place)),
  'dec-meaning': [() => decMeaningLesson(0, 35, 2), () => decGridLesson(35), () => decMeaningLesson(0, 7, 2), () => decMeaningLesson(3, 8, 3)],
  'add-facts': [() => countOnLesson(6, 3), () => makeTenLesson(8, 5), () => makeTenLesson(7, 9)],
  'sub-facts': [() => takeAwayLesson(9, 4), () => throughTenLesson(13, 5), () => thinkAdditionLesson(15, 8)],
  'mul-facts': [() => equalGroupsLesson(3, 5), () => arrayLesson(4, 6), () => arrayLesson(6, 7), () => breakApartLesson(7, 8)],
  'div-facts': [() => shareLesson(15, 3), () => rowsDivisionLesson(24, 6), () => rowsDivisionLesson(42, 7), () => skipCountDivisionLesson(56, 8)],
  'frac-meaning': [[3, 8], [5, 6], [5, 5]].map(([n, d]) => () => fracMeaningLesson(n, d)),
  'frac-of-amount': [[3, 4, 20], [2, 5, 60], [5, 8, 240]].map(([n, d, total]) => () => fracOfAmountLesson(n, d, total)),
  'frac-equivalent': [[3, 4, 12], [2, 5, 10], [5, 8, 40]].map(([n, d, newDen]) => () => fracEquivalentLesson(n, d, newDen)),
  'frac-simplify': [() => fracSimplifyLesson(12, 18), () => fracSimplifyLesson(18, 24), () => fracSimplifyLesson(16, 40, [8])],
  'frac-compare': [() => compareBarsLesson([2, 3], [3, 5]), () => compareCommonLesson([3, 4], [5, 8]), () => compareCommonLesson([2, 5], [3, 7]), () => compareCrossLesson([5, 6], [7, 9])],
  'frac-add-sub-like': [() => fracLikeLesson(2, 3, 8, '+'), () => fracLikeLesson(7, 3, 10, '−'), () => fracLikeLesson(4, 3, 5, '+')],
  'frac-mixed-improper': [() => toImproperLesson(2, 3, 4, true), () => toMixedLesson(7, 3, true), () => toImproperLesson(3, 2, 5), () => toMixedLesson(23, 6)],
  'frac-add-sub-unlike': [() => fracUnlikeLesson([3, 4], '+', [1, 8]), () => fracUnlikeLesson([5, 6], '−', [1, 4]), () => fracUnlikeLesson([2, 3], '+', [3, 5]), () => fracUnlikeLesson([3, 4], '+', [1, 6], 'multiply')],
  'frac-add-sub-mixed': [() => mixedAddSubLesson([2, 3, 5], '+', [1, 4, 5]), () => mixedAddSubLesson([1, 1, 2], '+', [2, 2, 3]), () => mixedAddSubLesson([2, 1, 4], '−', [1, 3, 4]), () => mixedAddSubLesson([3, 1, 5], '−', [1, 3, 5], 'improper')],
  'frac-multiply': [() => fracMultiplyLesson([3, 4], [2, 5]), () => fracMultiplyLesson(4, [2, 3]), () => fracMultiplyLesson([2, 3], [9, 10], 'cancel')],
  'frac-divide': [() => fitLesson(3, 4), () => fracDivideLesson([3, 4], [3, 8]), () => fracDivideLesson([5, 6], [2, 3])],
  'dec-frac-convert': [() => decToFracLesson('0.75'), () => fracToDecByTenLesson(3, 5), () => fracToDecDivideLesson(3, 8)],
  'ratio-meaning': [() => ratioPartsLesson(2, 3, 'rice'), () => equalRatioLesson(4, 5, 20), () => ratioTableLesson(3, 2, [1, 2, 5], { col: 2, row: 1 }, ['flour', 'milk'])],
  'unit-rate': [() => unitRateLesson(1350, 6, 'beef'), () => betterBuyLesson('shampoo', 'ounce', [12, 360], [16, 544]), () => unitRateLesson(23400, 9, 'miles')],
  'proportion': [() => proportionLesson(6, 5, 18, 'times'), () => proportionLesson(4, 12, 9, 'one'), () => proportionLesson(8, 5, 12, 'cross')],
  'pct-meaning': [() => pctGridLesson(35), () => pctBarLesson(2, 5), () => pctMoneyLesson(8, 20)],
  'pct-convert': [() => pctToDecLesson('35'), () => decToPctLesson('0.6'), () => pctToFracLesson(45), () => fracToPctLesson(3, 4)],
  'pct-of-number': [() => pctOfLesson(30, 8000, true, 'tens'), () => pctOfLesson(15, 6400, true, 'tens'), () => pctOfLesson(6, 25000, true, 'tens'), () => pctOfLesson(35, 24000, false, 'decimal')],
  'pct-find': [() => findPctLesson(1800, 6000, false, 'divide'), () => findPctLesson(900, 2500, false, 'hundred'), () => findWholeLesson(20, 1200, true, 'bill', 'back'), () => findWholeLesson(35, 1400, true, 'price', 'divide')],
  'pct-applications': [() => appLesson('discount', 25, 4800), () => appLesson('tax', 6, 3500), () => appLesson('interest', 4, 200000, 3), () => saleOneStepLesson(30, 6500)],
  'pct-change': [() => changePctLesson(4000, 5000, 'A bus pass'), () => changePctLesson(8000, 6800, 'A phone bill'), () => newAmountLesson(5000, 20, true, 'A gym membership')],
  'time-read': [() => readClockLesson(4, 40), () => readClockLesson(7, 53), () => readClockLesson(2, 45, true)],
  'time-elapsed': [() => elapsedEndLesson(465, 510, 'count'), () => elapsedEndLesson(465, 510, 'apart'), () => elapsedBetweenLesson(580, 795, 'count'), () => elapsedBetweenLesson(580, 795, 'subtract')],
  'money-count': [
    () => moneyCountLesson([2000, 500, 100], [25, 25, 10, 5, 1, 1], 'count'),
    () => moneyCountLesson([1000, 100, 100], [25, 25, 25, 10, 10, 1, 1, 1], 'count'),
    () => moneyCountLesson([500], [25, 25, 25, 25, 10, 10, 10, 1, 1, 1, 1], 'group'),
    () => moneyCountLesson([500, 500, 500], [25, 25, 25, 25, 25, 25, 10, 10, 10, 10], 'group', true),
  ],
  'units-choose': [
    () => chooseUnitLesson({
      thing: 'the length of a kitchen table', choices: ['inches', 'feet', 'miles', 'pounds'], right: 'feet',
      reason: 'A kitchen table is a few feet long. In inches the number is big, and in miles it is a tiny part of 1.',
    }),
    () => chooseUnitLesson({
      thing: 'the weight of a loaded truck', choices: ['tons', 'ounces', 'inches', 'cups'], right: 'tons',
      reason: 'A loaded truck is much heavier than a car. In ounces the number would be huge, so tons.',
    }),
    () => chooseUnitLesson({
      question: 'A man steps on a bathroom scale. Which unit is the bathroom scale most likely showing?', thing: 'a bathroom scale',
      choices: ['pounds', 'ounces', 'tons', 'feet'], right: 'pounds',
      figure: { kind: 'gauge', label: 'Bathroom scale', min: 0, max: 300, step: 10, labelEvery: 50, value: 170, unit: '' },
      reason: 'The needle is at 170. A man who weighs 170 ounces or 170 tons makes no sense. 170 pounds does.',
    }),
  ],
  'units-customary': [() => convertLesson(5, 'gallons', 'quarts', 'fact'), () => convertLesson(30, 'inches', 'feet', 'fact'), () => convertLesson(48, 'ounces', 'pounds', 'proportion'), () => convertLesson(9, 'feet', 'yards', 'proportion')],
  'units-metric': [() => convertLesson(7, 'kilograms', 'grams', 'fact'), () => convertLesson(3000, 'meters', 'kilometers', 'fact'), () => convertLesson(2500, 'centimeters', 'meters', 'fact'), () => convertLesson(6, 'liters', 'milliliters', 'proportion')],
  'read-ruler': [() => rulerLesson('bolt', 7, 4, 23), () => rulerLesson('nail', 8, 8, 38), () => rulerLesson('screw', 12, 10, 74, 'cm')],
  'read-scale-gauge': [
    () => gaugeLesson({ kind: 'gauge', label: 'Thermometer', min: 40, max: 100, step: 2, labelEvery: 10, value: 74, unit: '°F' }),
    () => gaugeLesson({ kind: 'gauge', label: 'Kitchen scale', min: 0, max: 600, step: 25, labelEvery: 100, value: 375, unit: 'g' }),
    () => gaugeLesson({ kind: 'gauge', label: 'Gas gauge', min: 0, max: 1, step: 1 / 8, labelEvery: 1 / 2, value: 3 / 8, unit: 'tank' }),
  ],
  perimeter: [
    () => rectPerimeterLesson('A rectangular garden is 12 feet long and 8 feet wide. How many feet of fencing go all the way around it?', 12, 8, FEET, 'add'),
    () => rectPerimeterLesson('A rectangular parking lot is 15 yards long and 9 yards wide. How many yards of fencing go around it?', 15, 9, YARDS, 'double'),
    () => trianglePerimeterLesson('A shelf is a triangle with sides of 14, 18 and 21 inches. How many inches of trim go around its edge?', [14, 18, 21], INCHES),
    () => missingSideLesson(50, 15, FEET),
  ],
  'area-rect': [
    () => gridAreaLesson(6, 4, FEET),
    () => rectAreaLesson('A rectangular patio is 14 feet long and 9 feet wide. How many square feet of pavers will cover it?', 14, 9, FEET),
    () => rectAreaLesson('A square rug is 7 feet on each side. How many square feet of floor does it cover?', 7, 7, FEET),
    () => rectAreaLesson('A rectangular lawn is 12.5 meters long and 8 meters wide. How many square meters of sod will cover it?', 12.5, 8, METERS),
  ],
  'area-triangle': [
    () => triAreaLesson('A triangular sail has a base of 18 feet and a height of 10 feet. How many square feet does it cover?', 18, 10, FEET, 'half'),
    () => triAreaLesson('What is the area of this triangle, in square inches?', 14, 9, INCHES, 'halfFirst'),
    () => triAreaLesson('The triangle under a garage roof is 16 feet wide and 6 feet tall. Each sloped edge is 10 feet long. How many square feet of siding cover it?', 16, 6, FEET, 'half', 10),
    () => parallelogramAreaLesson(16, 9, 10, FEET),
  ],
  'area-composite': [
    () => lShapeLesson('This is the floor plan of an L-shaped room.', { a: 10, b: 8, c: 12, d: 10, e: 22, f: 18 }, 'b', FEET, 'split'),
    () => lShapeLesson('This drawing shows an L-shaped deck from above.', { a: 8, b: 6, c: 10, d: 8, e: 18, f: 14 }, 'c', FEET, 'subtract'),
    () => houseLesson('garage', 12, 8, 5),
    () => holeLesson({ outer: 'yard', inner: 'patio', rest: 'lawn' }, 40, 25, 12, 10, FEET),
  ],
  circumference: [
    () => circleLesson('circumference', 'This is a round rug. How many feet of binding go around its edge?', 'diameter', 8, FEET, 1, '3.14'),
    () => circleLesson('circumference', 'This is a pizza seen from above. How many inches long is the crust around its edge?', 'radius', 7, INCHES, 0, '3.14'),
    () => circleLesson('circumference', 'This is the drum of a garden hose reel. How many inches of hose does one full wrap around the drum take?', 'diameter', 12, INCHES, 1, 'key'),
  ],
  'circle-area': [
    () => circleLesson('area', 'This is a round lid seen from above. What is the area of its top, in square inches?', 'radius', 5, INCHES, 1, '3.14'),
    () => circleLesson('area', 'This is a pizza seen from above. How many square inches of pizza is it?', 'diameter', 12, INCHES, 0, '3.14'),
    () => circleLesson('area', 'This is the circle of lawn a sprinkler waters. How many square feet of lawn does it water?', 'radius', 10, FEET, 0, 'key'),
  ],
  'volume-box': [
    () => cubesLesson(4, 3, 3, FEET),
    () => boxVolumeLesson('This is a wooden crate. What is its volume, in cubic feet?', 6, 4, 3, FEET, 'base'),
    () => boxVolumeLesson('This is a toolbox. What is its volume, in cubic inches?', 20, 8, 10, INCHES, 'lwh'),
    () => boxVolumeLesson('A storage unit is 10 feet long, 8 feet wide and 9 feet tall. How many cubic feet of space does it have?', 10, 8, 9, FEET, 'lwh'),
  ],
  'formula-sheet': [
    () => cylinderVolumeLesson('This paint can is a cylinder. How many cubic inches of paint does it hold?', 3, 8, INCHES, 0),
    () => trapezoidLesson('This is a garden bed, shaped like a trapezoid. How many square feet of ground does it cover?', 6, 10, 5, FEET),
    () => boxSurfaceLesson('This gift box is a rectangular prism. How many square inches of wrapping paper cover it, with no overlap?', 10, 6, 4, INCHES, 'faces'),
    () => boxSurfaceLesson('This shipping box is a rectangular prism. How many square inches of cardboard make it, with no overlap?', 12, 8, 6, INCHES, 'formula'),
  ],
  pythagorean: [
    () => pythagoreanLesson('This ladder leans against a wall. How long is the ladder, in feet?', { up: 12, across: 5 }, FEET),
    () => pythagoreanLesson('This is a TV screen with its diagonal. How long is the diagonal, in inches?', { up: 12, across: 20 }, INCHES),
    () => pythagoreanLesson('This ladder leans against a wall. How high up the wall does it reach, in feet?', { long: 17, across: 8 }, FEET),
  ],
  'read-table': [
    () => tableCellLesson('The table shows monthly bills. How many dollars was the water bill in April?', BILLS, 'Water', 'April'),
    () => tableTwoLesson('Rosa keeps a table of monthly bills. How many dollars more was the internet bill than the phone bill in March?', BILLS, ['Internet', 'March'], ['Phone', 'March'], '−'),
    () => tableTwoLesson('The table shows hours worked. How many hours did Ben work on Saturday and Sunday together?', HOURS, ['Ben', 'Saturday'], ['Ben', 'Sunday'], '+'),
  ],
  'read-bar-graph': [
    () => graphReadLesson('The graph shows meals sold at a food truck. How many meals were sold on Monday?', MEALS, 'Monday'),
    () => graphReadLesson('The graph shows meals sold at a food truck. How many meals were sold on Tuesday?', MEALS, 'Tuesday'),
    () => graphDiffLesson('Lena runs a food truck and graphs her sales. How many more meals were sold on Thursday than on Saturday?', MEALS, 'Thursday', 'Saturday', 'subtract'),
    () => graphDiffLesson('Lena runs a food truck and graphs her sales. How many more meals were sold on Monday than on Friday?', MEALS, 'Monday', 'Friday', 'count'),
  ],
  'read-line-graph': [
    () => graphReadLesson('The graph shows the electric bill each month. How many dollars was the bill in May?', BILL, 'May'),
    () => graphDiffLesson('Marcus tracks his electric bill each month. How many dollars did the bill go down from June to July?', BILL, 'June', 'July', 'subtract'),
    () => graphDiffLesson('Marcus tracks his electric bill each month. How many dollars did the bill go down from June to July?', BILL, 'June', 'July', 'count'),
    () => biggestChangeLesson('Marcus tracks his electric bill. Between which two months did it drop the most? How many dollars did it drop?', BILL, 'drop'),
  ],
  'read-pie-chart': [
    () => pieLargestLesson('The pie chart shows a clothing store\'s sales last month. Which department had the largest share of sales?', SALES),
    () => pieAmountLesson('Jordan made a pie chart of his monthly budget. How many dollars of the budget go to rent?', BUDGET, 'Rent', 'tens'),
    () => pieAmountLesson('Jordan made a pie chart of his monthly budget. How many dollars of the budget go to gas?', BUDGET, 'Gas', 'decimal'),
    () => pieTogetherLesson('Jordan made a pie chart of his monthly budget. What percent of the budget goes to rent and food together?', BUDGET, 'Rent', 'Food'),
  ],
  'mode-range': [
    () => modeDotLesson('The dot plot shows how many hours each worker at a cafe worked on Saturday. What is the mode?', CAFE),
    () => modeListLesson('Find the mode: 9, 15, 5, 6, 11, 10, 12, 11', [9, 15, 5, 6, 11, 10, 12, 11]),
    () => rangeLesson('Tia worked 6, 5, 4, 8, 7, 10, 9 and 7 hours on her shifts this week. What is the range of her hours?', [6, 5, 4, 8, 7, 10, 9, 7], 'hours'),
  ],
  median: [
    () => medianCrossLesson('Find the median: 21, 13, 30, 14, 16', [21, 13, 30, 14, 16]),
    () => medianCrossLesson('The four cooks at a diner worked 33, 30, 45 and 38 hours last week. What is the median number of hours?', [33, 30, 45, 38], 'hours'),
    () => medianCountLesson('The dot plot shows how many hours each worker at a cafe worked on Saturday. What is the median?', CAFE2),
    () => medianCountLesson('Find the median: 21, 13, 30, 14, 16', [21, 13, 30, 14, 16]),
  ],
  mean: [
    () => meanLesson('Find the mean: 97, 72, 56', [97, 72, 56]),
    () => meanLesson('Marcus\'s electric bills for the last three months were $96.50, $101.96 and $81.59. What was his mean monthly bill?', [9650, 10196, 8159], true),
    () => meanBalanceLesson('Raj worked 6, 7 and 5 hours on three days. What is the mean number of hours?', [6, 7, 5]),
    () => meanBalanceLesson('Ana worked 8, 5, 6 and 9 hours on four shifts. What is the mean number of hours?', [8, 5, 6, 9]),
  ],
  probability: [
    () => probStoryLesson('A raffle sold 200 tickets. Rosa bought 9 of them. One winning ticket is drawn at random. What is the probability Rosa wins? Answer as a fraction.', 9, 200, 'tickets Rosa bought', 'tickets sold'),
    () => probTableLesson('The table shows raffle tickets sold. One winning ticket is drawn at random. What is the probability it was sold by Carla? Answer as a fraction.', RAFFLE, 'Carla'),
    () => probFormsLesson('A store gives a prize on 6 of every 8 scratch cards. What is the probability a card wins, as a fraction, a decimal and a percent?', 6, 8),
  ],
  sqrt: [
    () => rootTilesLesson(36),
    () => rootTryLesson('A square patio covers 196 square feet. How many feet long is each side?', 196, {
      why: 'Each side times itself makes the area, 196 square feet. So each side is the square root of 196.',
      answer: k => `Each side is ${k} feet long.`,
    }),
    () => rootRoundLesson(2500),
    () => rootBetweenLesson(50),
  ],
}

/** Skills with a Learn lesson so far. */
export const LESSON_SKILLS: string[] = Object.keys(EXAMPLES)

/** The nth worked example for a skill (wrapping round), or null when the skill has no lesson yet. */
export function lessonFor(skillId: string, n: number): AnyLesson | null {
  const list = EXAMPLES[skillId]
  if (!list) return null
  return list[((n % list.length) + list.length) % list.length]()
}
