import { registerTemplates } from '../generator'
import { BAR_GRAPH_TEMPLATES } from './barGraphs'
import { LINE_GRAPH_TEMPLATES } from './lineGraphs'
import { MEASURE_TEMPLATES } from './measures'
import { PIE_CHART_TEMPLATES } from './pieCharts'
import { PROBABILITY_TEMPLATES } from './probability'
import { TABLE_TEMPLATES } from './tables'

/** Every data and statistics template (Stage 5). Idempotent. */
export function registerData(): void {
  registerTemplates(TABLE_TEMPLATES)
  registerTemplates(BAR_GRAPH_TEMPLATES)
  registerTemplates(LINE_GRAPH_TEMPLATES)
  registerTemplates(PIE_CHART_TEMPLATES)
  registerTemplates(MEASURE_TEMPLATES)
  registerTemplates(PROBABILITY_TEMPLATES)
}
