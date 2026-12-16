/** A section of the sheet's geometry part, in the sheet's order. Circumference sits under Perimeter, as on the sheet. */
export type SheetSection = 'Area' | 'Perimeter' | 'Surface area and volume' | 'Pythagorean theorem'

export interface SheetLine {
  section: SheetSection
  /** The shape the line is for ("trapezoid"), or '' for a note or the Pythagorean theorem. */
  shape: string
  /** The formula as MathText draws it: "1/2 bh" is drawn as a stacked ½, "r²" as a superscript. */
  text: string
  /** The line read aloud in plain words, no symbols or digits. */
  speak: string
}

/**
 * The geometry part of the official GED Mathematical Reasoning formula sheet, as printed (design §8.1, Ruling F5):
 * https://www.ged.com/wp-content/uploads/math_formula_sheet.pdf, fetched 2026-12-12 (© 2014 GED Testing Service).
 * Formulas only, as text; no branding or layout. The Data definitions (mean, median) and the other Algebra lines are
 * left out (the algebra lines come in Stage 6). tests/fixtures/ged-formula-sheet.json holds the transcription.
 */
export const GED_FORMULA_SHEET: SheetLine[] = [
  { section: 'Area', shape: 'square', text: 'A = s²', speak: 'area of a square equals s squared' },
  { section: 'Area', shape: 'rectangle', text: 'A = lw', speak: 'area of a rectangle equals l times w' },
  { section: 'Area', shape: 'parallelogram', text: 'A = bh', speak: 'area of a parallelogram equals b times h' },
  { section: 'Area', shape: 'triangle', text: 'A = 1/2 bh', speak: 'area of a triangle equals one half times b times h' },
  { section: 'Area', shape: 'trapezoid', text: 'A = 1/2 h(b₁ + b₂)', speak: 'area of a trapezoid equals one half times h times the sum of b one and b two' },
  { section: 'Area', shape: 'circle', text: 'A = πr²', speak: 'area of a circle equals pi times r squared' },
  { section: 'Perimeter', shape: 'square', text: 'P = 4s', speak: 'perimeter of a square equals four times s' },
  { section: 'Perimeter', shape: 'rectangle', text: 'P = 2l + 2w', speak: 'perimeter of a rectangle equals two times l plus two times w' },
  { section: 'Perimeter', shape: 'triangle', text: 'P = s₁ + s₂ + s₃', speak: 'perimeter of a triangle equals s one plus s two plus s three' },
  {
    section: 'Perimeter', shape: 'Circumference of a circle', text: 'C = 2πr OR C = πd; π ≈ 3.14',
    speak: 'circumference of a circle equals two times pi times r, or pi times d. Pi is about three point one four',
  },
  { section: 'Surface area and volume', shape: 'rectangular prism', text: 'SA = 2lw + 2lh + 2wh', speak: 'surface area of a rectangular prism equals two times l times w, plus two times l times h, plus two times w times h' },
  { section: 'Surface area and volume', shape: 'rectangular prism', text: 'V = lwh', speak: 'volume of a rectangular prism equals l times w times h' },
  { section: 'Surface area and volume', shape: 'right prism', text: 'SA = ph + 2B', speak: 'surface area of a right prism equals p times h, plus two times capital B' },
  { section: 'Surface area and volume', shape: 'right prism', text: 'V = Bh', speak: 'volume of a right prism equals capital B times h' },
  { section: 'Surface area and volume', shape: 'cylinder', text: 'SA = 2πrh + 2πr²', speak: 'surface area of a cylinder equals two times pi times r times h, plus two times pi times r squared' },
  { section: 'Surface area and volume', shape: 'cylinder', text: 'V = πr²h', speak: 'volume of a cylinder equals pi times r squared times h' },
  { section: 'Surface area and volume', shape: 'pyramid', text: 'SA = 1/2 ps + B', speak: 'surface area of a pyramid equals one half times p times s, plus capital B' },
  { section: 'Surface area and volume', shape: 'pyramid', text: 'V = 1/3 Bh', speak: 'volume of a pyramid equals one third times capital B times h' },
  { section: 'Surface area and volume', shape: 'cone', text: 'SA = πrs + πr²', speak: 'surface area of a cone equals pi times r times s, plus pi times r squared' },
  { section: 'Surface area and volume', shape: 'cone', text: 'V = 1/3 πr²h', speak: 'volume of a cone equals one third times pi times r squared times h' },
  { section: 'Surface area and volume', shape: 'sphere', text: 'SA = 4πr²', speak: 'surface area of a sphere equals four times pi times r squared' },
  { section: 'Surface area and volume', shape: 'sphere', text: 'V = 4/3 πr³', speak: 'volume of a sphere equals four thirds times pi times r cubed' },
  {
    section: 'Surface area and volume', shape: '', text: '(p = perimeter of base with area B; π ≈ 3.14)',
    speak: 'In these formulas, p is the perimeter of the base, and capital B is the area of the base. Pi is about three point one four',
  },
  { section: 'Pythagorean theorem', shape: '', text: 'a² + b² = c²', speak: 'Pythagorean theorem: a squared plus b squared equals c squared' },
]
