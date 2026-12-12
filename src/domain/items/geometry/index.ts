import { registerTemplates } from '../generator'
import { POLYGON_TEMPLATES } from './polygons'

/** Every geometry template (Stage 5): perimeter, area-rect and area-triangle (Task G4). Idempotent. */
export function registerGeometry(): void {
  registerTemplates(POLYGON_TEMPLATES)
}
