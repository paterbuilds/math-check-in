import { registerTemplates } from '../generator'
import { CIRCLE_TEMPLATES } from './circles'
import { COMPOSITE_TEMPLATES } from './composite'
import { POLYGON_TEMPLATES } from './polygons'
import { PYTHAGOREAN_TEMPLATES } from './pythagorean'
import { SHEET_SOLID_TEMPLATES } from './sheetSolids'
import { VOLUME_TEMPLATES } from './volume'

/** Every geometry template (Stage 5): perimeter, area-rect and area-triangle (Task G4); area-composite and volume-box (Task G5); circumference and circle-area (Task G6); formula-sheet (Task G7); pythagorean (Task G8). Idempotent. */
export function registerGeometry(): void {
  registerTemplates(POLYGON_TEMPLATES)
  registerTemplates(COMPOSITE_TEMPLATES)
  registerTemplates(VOLUME_TEMPLATES)
  registerTemplates(CIRCLE_TEMPLATES)
  registerTemplates(SHEET_SOLID_TEMPLATES)
  registerTemplates(PYTHAGOREAN_TEMPLATES)
}
