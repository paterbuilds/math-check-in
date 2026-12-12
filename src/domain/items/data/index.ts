import { registerTemplates } from '../generator'
import { BAR_GRAPH_TEMPLATES } from './barGraphs'
import { TABLE_TEMPLATES } from './tables'

/** Every data and statistics template (Stage 5). Idempotent. */
export function registerData(): void {
  registerTemplates(TABLE_TEMPLATES)
  registerTemplates(BAR_GRAPH_TEMPLATES)
}
