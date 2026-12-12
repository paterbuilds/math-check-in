import { registerTemplates } from '../generator'
import { COMPOSITE_TEMPLATES } from './composite'
import { POLYGON_TEMPLATES } from './polygons'
import { VOLUME_TEMPLATES } from './volume'

/** Every geometry template (Stage 5): perimeter, area-rect and area-triangle (Task G4); area-composite and volume-box (Task G5). Idempotent. */
export function registerGeometry(): void {
  registerTemplates(POLYGON_TEMPLATES)
  registerTemplates(COMPOSITE_TEMPLATES)
  registerTemplates(VOLUME_TEMPLATES)
}
