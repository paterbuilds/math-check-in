import { classifyGeometry } from '../../src/domain/errors/geometry'
import { classifyError } from '../../src/domain/errors/classify'
import { isCorrect } from '../../src/domain/answers'
import type { Item } from '../../src/domain/types'

// Rulings G1 and G5 (stage5-geometry-ledger): a rounded geometry item carries its rounding place in geoOperands.dims.roundPlaces.
// A correct value typed without the rounding the item asked for is `unknown` (spec §8.4, §10), never `formula`.
const base = { id: 'g', skillId: 'circle-area', format: 'symbolic', prompt: '', speak: '', seed: 1, templateId: 'g' } as const

/** A circle of radius 4, area to the nearest tenth: π gives 50.265… → 50.3, π = 3.14 gives 50.24 → 50.2. */
const circleTenth: Item = {
  ...base,
  answer: { kind: 'decimal', units: 503, places: 1, alsoAccept: [{ units: 502, places: 1 }] },
  geoOperands: { figure: 'circle', ask: 'area', dims: { r: 4, roundPlaces: 1 } },
}
/** A circle of radius 14, area to the nearest whole number: π gives 615.75… → 616, π = 3.14 gives 615.44 → 615. */
const circleWhole: Item = {
  ...base,
  answer: { kind: 'decimal', units: 616, places: 0, alsoAccept: [{ units: 615, places: 0 }] },
  geoOperands: { figure: 'circle', ask: 'area', dims: { r: 14, roundPlaces: 0 } },
}
/** A diagonal √52 ≈ 7.211, to the nearest tenth (no π, so no alsoAccept). */
const diagonal: Item = {
  ...base, skillId: 'pythagorean',
  answer: { kind: 'decimal', units: 72, places: 1 },
  geoOperands: { figure: 'rightTriangle', ask: 'hypotenuse', dims: { a: 4, b: 6, roundPlaces: 1 } },
}
/** Hundredths: 3.14 × 5² = 78.5 → 78.50; π → 78.54. */
const circleHundredth: Item = {
  ...base,
  answer: { kind: 'decimal', units: 7854, places: 2, alsoAccept: [{ units: 785, places: 1 }] },
  geoOperands: { figure: 'circle', ask: 'area', dims: { r: 5, roundPlaces: 2 } },
}
/** An exact (not rounded) geometry item: no roundPlaces. */
const rectangle: Item = {
  ...base, skillId: 'area-rectangle',
  answer: { kind: 'decimal', units: 245, places: 1 },
  geoOperands: { figure: 'rectangle', ask: 'area', dims: { l: 7, w: 3.5 } },
}

/** A circle of radius 9, area to the whole number: π gives 254.469… → 254 (its tenth 254.5 rounds on to 255); 3.14 gives 254.34. */
const circleNine: Item = {
  ...base,
  answer: { kind: 'decimal', units: 254, places: 0 },
  geoOperands: { figure: 'circle', ask: 'area', dims: { r: 9, roundPlaces: 0 } },
}
/** A circumference of radius 2.3 to the whole number: π gives 14.451… → 14; 3.14 gives 14.444. */
const circNear: Item = {
  ...base, skillId: 'circumference',
  answer: { kind: 'decimal', units: 14, places: 0 },
  geoOperands: { figure: 'circle', ask: 'circumference', dims: { r: 2.3, roundPlaces: 0 } },
}

describe('Ruling G23: rounded one place too far is unknown (Review Focus #2)', () => {
  test('pinned (found by search over radii in tenths): r = 9 area to the whole number, typed 254.5 (the exact value to the tenth)', () => {
    expect(isCorrect(circleNine, '254.5')).toBe(false)
    expect(classifyGeometry(circleNine, '254.5')).toBe('unknown')
    expect(classifyError(circleNine, '254.5')).toBe('unknown')
    // 3.14 to the tenth, and the π value to two places, are unknown too.
    expect(classifyGeometry(circleNine, '254.3')).toBe('unknown')
    expect(classifyGeometry(circleNine, '254.47')).toBe('unknown')
    expect(classifyGeometry(circleNine, '254.34')).toBe('unknown')
  })
  test('pinned: r = 2.3 circumference to the whole number, typed 14.5 (π) is unknown, and cut values still are', () => {
    expect(classifyGeometry(circNear, '14.5')).toBe('unknown')
    expect(classifyGeometry(circNear, '14.45')).toBe('unknown')
    expect(classifyGeometry(circNear, '14.4')).toBe('unknown')
    expect(classifyGeometry(circNear, '14.451')).toBe('unknown')
  })
  test('the existing cut-not-rounded cases stay unknown, and other values are not this rule', () => {
    expect(classifyGeometry(circleTenth, '50.26')).toBe('unknown')
    expect(classifyGeometry(circleTenth, '50.265')).toBe('unknown')
    expect(classifyGeometry(circleWhole, '615.7')).toBe('unknown')
    expect(classifyGeometry(circleNine, '254.6')).toBeNull()
    expect(classifyGeometry(circleNine, '255.5')).toBeNull()
  })
  test('a correctly rounded wrong keeps its tag', () => {
    // r = 9 whole: the diameter as the radius, 324π = 1017.876… → 1018 (formula); π × 2r = 56.5… → 57 (formula, G21).
    expect(classifyError(circleNine, '1018')).toBe('formula')
    expect(classifyError(circleNine, '57')).toBe('formula')
    expect(classifyError(circleTenth, '201.1')).toBe('formula')
  })
})

describe('classifyGeometry: a correct value left unrounded is unknown', () => {
  test.each([
    [circleTenth, '50.27'], [circleTenth, '50.265'], [circleTenth, '50.265482'], [circleTenth, '50.24'], [circleTenth, '50.25'],
    [circleTenth, '50.2499'], [circleTenth, '50.32'],
    [circleWhole, '615.75'], [circleWhole, '615.8'], [circleWhole, '615.44'], [circleWhole, '615.5'], [circleWhole, '615.75216'],
    [diagonal, '7.21'], [diagonal, '7.2111'], [diagonal, '7.15'],
    [circleHundredth, '78.539'], [circleHundredth, '78.5398'], [circleHundredth, '78.504'],
  ].map(([item, given]) => [(item as Item).geoOperands!.dims.roundPlaces, given, item]) as [number, string, Item][])(
    'rounding to %i places, %s is graded wrong and classified unknown', (_places, given, item) => {
    expect(isCorrect(item, given)).toBe(false)
    expect(classifyGeometry(item, given)).toBe('unknown')
    expect(classifyError(item, given)).toBe('unknown')
  })

  test('a value rounded the wrong way, or to the wrong place with no more places than asked, is not this rule', () => {
    expect(classifyGeometry(circleTenth, '50.1')).toBeNull()
    expect(classifyGeometry(circleTenth, '50')).toBeNull()
    expect(classifyGeometry(circleTenth, '50.35')).toBeNull()
    expect(classifyGeometry(circleTenth, '50.14')).toBeNull()
    expect(classifyGeometry(circleWhole, '617')).toBeNull()
    expect(classifyGeometry(circleWhole, '614.4')).toBeNull()
    expect(classifyGeometry(diagonal, '7.3')).toBeNull()
    expect(classifyGeometry(diagonal, '7.25')).toBeNull()
  })

  test('a correct entry is never classified (and is graded correct)', () => {
    for (const [item, given] of [[circleTenth, '50.3'], [circleTenth, '50.2'], [circleTenth, '50.20'], [circleWhole, '616'], [diagonal, '7.2'], [diagonal, '7.20'], [circleHundredth, '78.5']] as [Item, string][]) {
      expect(isCorrect(item, given)).toBe(true)
      expect(classifyGeometry(item, given)).toBeNull()
    }
  })

  test('exact items (no roundPlaces) are not this rule: extra places on them are an ordinary wrong value', () => {
    expect(classifyGeometry(rectangle, '24.54')).toBeNull()
    expect(classifyGeometry(rectangle, '24.5')).toBeNull()
  })

  test('unreadable entries and non-decimal answers are not this rule', () => {
    expect(classifyGeometry(circleTenth, '')).toBeNull()
    expect(classifyGeometry(circleTenth, 'abc')).toBeNull()
    const whole: Item = { ...base, answer: { kind: 'number', value: 50 }, geoOperands: { figure: 'circle', ask: 'area', dims: { r: 4, roundPlaces: 0 } } }
    expect(classifyGeometry(whole, '50.2')).toBeNull()
  })

  test('a roundPlaces outside 0–2 is ignored', () => {
    const odd: Item = { ...circleTenth, geoOperands: { figure: 'circle', ask: 'area', dims: { r: 4, roundPlaces: 3 } } }
    expect(classifyGeometry(odd, '50.27')).toBeNull()
  })
})

// Task G4 (spec §10): typed wrongs on perimeter, rectangle and triangle items are matched against the same tagged
// builders that make the items' wrong choices (geoWrongs), before the generic rules.
describe('classifyGeometry: perimeter, rectangle and triangle wrongs (Task G4)', () => {
  const item = (figure: string, ask: string, dims: Record<string, number>, value: number): Item =>
    ({ ...base, skillId: 'perimeter', answer: { kind: 'number', value }, geoOperands: { figure, ask, dims } })
  const rectP = item('rectangle', 'perimeter', { l: 12, w: 5 }, 34)
  const rectA = item('rectangle', 'area', { l: 12, w: 7 }, 84)
  const square = item('square', 'area', { s: 9 }, 81)
  // A picture (a misread needs one); triWords and parWords are the same shapes in words.
  const pictured = (it: Item): Item => ({ ...it, format: 'visual', visual: { kind: 'shape2d', shape: it.geoOperands!.figure as 'triangle', labels: {} } })
  const triWords = item('triangle', 'area', { b: 12, h: 8, slant: 10 }, 48)
  const parWords = item('parallelogram', 'area', { b: 18, h: 8, slant: 10 }, 144)
  const tri = pictured(triWords)
  const par = pictured(parWords)
  const gridWords = item('unitGrid', 'area', { cols: 7, rows: 4 }, 28)
  const grid: Item = { ...gridWords, format: 'visual', visual: { kind: 'unitGrid', cols: 7, rows: 4 } }
  const sides = item('triangle', 'perimeter', { a: 9, b: 12, c: 15 }, 36)
  const missing = item('rectangle', 'missingSide', { P: 46, l: 15 }, 8)

  test.each([
    ['rectangle perimeter: the area', rectP, '60', 'formula'],
    ['rectangle perimeter: two sides only', rectP, '17', 'concept'],
    ['rectangle perimeter: a side missed', rectP, '29', 'lostTrack'],
    ['rectangle area: the perimeter', rectA, '38', 'formula'],
    ['rectangle area: the two sides added (Ruling G12)', rectA, '19', 'formula'],
    ['rectangle area: a times-table slip', rectA, '86', 'fact'],
    ['rectangle area: a carry dropped', rectA, '74', 'regrouping'],
    ['square area: the perimeter', square, '36', 'formula'],
    ['square area: side × 2', square, '18', 'concept'],
    ['triangle area: the ½ dropped', tri, '96', 'formula'],
    ['triangle area: the slanted side for the height', tri, '60', 'formula'],
    ['triangle area: the slanted side for the base', tri, '40', 'misread'],
    ['parallelogram area: the slanted side for the height', par, '180', 'formula'],
    ['parallelogram area: halved as a triangle', par, '72', 'formula'],
    ['parallelogram area: the perimeter', par, '56', 'formula'],
    ['parallelogram area: the slanted side for the base', par, '80', 'misread'],
    ['triangle area: base and height added (Ruling G12)', tri, '20', 'formula'],
    ['parallelogram area: base and height added (Ruling G12)', par, '26', 'formula'],
    ['triangle in words: the slanted side for the base (no picture to misread)', triWords, '40', 'formula'],
    ['parallelogram in words: the slanted side for the base', parWords, '80', 'formula'],
    ['unit grid: the two sides added (Ruling G12)', grid, '11', 'formula'],
    ['triangle area: a times-table slip', tri, '49', 'fact'],
    ['square area: a times-table slip', square, '90', 'fact'],
    ['missing side: the length not taken away', missing, '23', 'lostTrack'],
    ['unit grid: the squares around the edge', grid, '22', 'formula'],
    ['unit grid: a row miscounted', grid, '21', 'misread'],
    ['unit grid: a column miscounted', grid, '32', 'misread'],
    ['triangle perimeter: a side missed', sides, '21', 'lostTrack'],
    ['missing side: the length taken once', missing, '31', 'concept'],
    ['missing side: not halved', missing, '16', 'concept'],
  ] as [string, Item, string, string][])('%s (%s → %s)', (_name, it, given, tag) => {
    expect(classifyGeometry(it, given)).toBe(tag)
    expect(classifyError(it, given)).toBe(tag)
  })

  test('the key, unreadable entries and values that are no builder’s are left to the generic rules', () => {
    expect(classifyGeometry(rectA, '84')).toBeNull()
    expect(classifyGeometry(rectA, 'twelve')).toBeNull()
    expect(classifyGeometry(rectA, '500')).toBeNull()
    expect(classifyGeometry(rectA, '84.5')).toBeNull()
    // A unit grid with no picture has no row to miscount.
    expect(classifyGeometry(gridWords, '21')).toBeNull()
  })
})

// Task G5 (spec §10): area-composite and volume-box. Calculator on, so lengths may have one decimal place and the key is
// typed on the decimal pad; typed wrongs are matched exactly (Dec), against the same geoWrongs that make the choices.
describe('classifyGeometry: composite areas and box volumes (Task G5)', () => {
  const dec = (figure: string, ask: string, dims: Record<string, number>, units: number, places: number, pictured: Item['visual'] = undefined): Item =>
    ({ ...base, skillId: ask === 'volume' ? 'volume-box' : 'area-composite', answer: { kind: 'decimal', units, places }, geoOperands: { figure, ask, dims }, ...(pictured ? { format: 'visual', visual: pictured } : {}) })
  const shape = { kind: 'shape2d', shape: 'lShape', labels: {} } as const
  // a 12, b 9, c 12.5, d 11 (e 24.5, f 20): a·f + c·d = 240 + 137.5 = 377.5. c is the side left to work out.
  const lShape = dec('lShape', 'area', { a: 12, b: 9, c: 12.5, d: 11, missing: 2 }, 3775, 1, shape)
  const lWords = dec('lShape', 'area', { a: 12, b: 9, c: 12.5, d: 11, missing: 2 }, 3775, 1)
  // Wall 12.5 × 7, roof 4 tall: 87.5 + 25 = 112.5.
  const house = dec('house', 'area', { w: 12.5, h: 7, r: 4 }, 1125, 1, { kind: 'shape2d', shape: 'houseShape', labels: {} })
  // Yard 40 × 25.5, patio 12 × 10: 1,020 − 120 = 900.
  const yard = dec('yard', 'area', { l: 40, w: 25.5, a: 12, b: 10 }, 900, 0)
  // Rectangle 10 × 6 with a triangle 3 wide at each end: 60 + 18 = 78.
  const bed = dec('rectTris', 'area', { w: 10, h: 6, t: 3 }, 78, 0)
  // Two rooms 14 × 12 and 8.5 × 6: 168 + 51 = 219.
  const rooms = dec('twoRects', 'area', { l: 14, w: 12, l2: 8.5, w2: 6 }, 219, 0)
  // A box 18 × 12.5 × 10: 2,250.
  const box = dec('box', 'volume', { l: 18, w: 12.5, h: 10 }, 2250, 0)
  const cubes: Item = { ...base, skillId: 'volume-box', format: 'visual', answer: { kind: 'number', value: 24 }, geoOperands: { figure: 'cubes', ask: 'volume', dims: { cols: 4, rows: 3, layers: 2 } }, visual: { kind: 'unitGrid', cols: 4, rows: 3, layers: 2 } }

  test.each([
    ['L-shape: the whole side used for the missing one', lShape, '509.5', 'misread'],
    ['L-shape: the corner not taken away', lShape, '490', 'concept'],
    ['L-shape: the perimeter', lShape, '89', 'formula'],
    ['L-shape: one piece only', lShape, '240', 'lostTrack'],
    ['L-shape in words: the whole side (no picture to misread) is not misread', lWords, '509.5', null],
    ['house: the ½ dropped', house, '137.5', 'formula'],
    ['house: the roof left off', house, '87.5', 'lostTrack'],
    ['house: wall and roof heights swapped', house, '93.75', 'misread'],
    ['house: all as one triangle', house, '68.75', 'formula'],
    ['yard: the patio not taken away', yard, '1020', 'lostTrack'],
    ['yard: the patio added', yard, '1,140', 'concept'],
    ['yard: the sides taken away, then multiplied', yard, '434', 'concept'],
    ['yard: the perimeters', yard, '87', 'formula'],
    ['bed: the triangles’ ½ dropped', bed, '96', 'formula'],
    ['bed: one triangle only', bed, '69', 'lostTrack'],
    ['bed: the rectangle only', bed, '60', 'lostTrack'],
    ['rooms: one room only', rooms, '168', 'lostTrack'],
    ['rooms: the sides added up', rooms, '81', 'formula'],
    ['box: the area of the base', box, '225', 'formula'],
    ['box: a side face', box, '180', 'formula'],
    ['box: the three lengths added', box, '40.5', 'formula'],
    ['box: the surface area', box, '1060', 'formula'],
    ['cubes: one layer', cubes, '12', 'formula'],
    ['cubes: the faces that show', cubes, '26', 'misread'],
    ['cubes: a layer miscounted', cubes, '36', 'misread'],
    ['cubes: the edges added', cubes, '9', 'formula'],
  ] as [string, Item, string, string | null][])('%s (%s → %s)', (_name, it, given, tag) => {
    expect(classifyGeometry(it, given)).toBe(tag)
    if (tag) expect(classifyError(it, given)).toBe(tag)
  })

  test('the key (with or without trailing zeros), unreadable entries and other values are not this rule', () => {
    expect(classifyGeometry(lShape, '377.5')).toBeNull()
    expect(classifyGeometry(lShape, '377.50')).toBeNull()
    expect(classifyGeometry(box, '2,250')).toBeNull()
    expect(classifyGeometry(box, 'lots')).toBeNull()
    expect(classifyGeometry(box, '2251')).toBeNull()
  })
})
