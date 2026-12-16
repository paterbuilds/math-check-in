import type { Format, Skill } from '../types'

const VWS: Format[] = ['visual', 'word', 'spotMistake']
const VSW: Format[] = ['visual', 'symbolic', 'word']

/** Every Geometry skill offers the formula sheet (Stage 5 §8.1). */
const geo = (id: string, name: string, prereqs: string[], formats: Format[], calculator: boolean): Skill =>
  ({ id, strand: 'geometry', name, prereqs, formats, calculator, formulaSheet: true })

/** Geometry strand (Stage 5 spec §7.2). Cross-strand prerequisites only make a skill wait until they are known. */
export const GEOMETRY_SKILLS: Skill[] = [
  geo('perimeter', 'Perimeter', ['add-multidigit', 'mul-facts'], VWS, false),
  geo('area-rect', 'Area of rectangles and squares', ['perimeter', 'mul-multidigit'], VSW, false),
  geo('area-triangle', 'Area of triangles and parallelograms', ['area-rect', 'div-facts'], VWS, false),
  geo('area-composite', 'Area of combined shapes', ['area-triangle'], VWS, true),
  geo('circumference', 'Circumference', ['dec-multiply'], VSW, true),
  geo('circle-area', 'Area of a circle', ['circumference', 'exp-evaluate'], VWS, true),
  geo('volume-box', 'Volume of a box', ['area-rect'], VSW, true),
  geo('formula-sheet', 'Use the formula sheet', ['volume-box', 'circle-area'], VWS, true),
  geo('pythagorean', 'Pythagorean theorem', ['area-rect', 'sqrt'], VSW, true),
]

/**
 * The strand's entry skills, read by strands.ts (spec §13.1 item 12). Task G4: the polygon chain enters at area-triangle;
 * Task G6: the circles at circle-area; Task G8: pythagorean, the third cluster (design §7.2).
 */
export const GEOMETRY_ENTRIES: string[] = ['area-triangle', 'circle-area', 'pythagorean']
