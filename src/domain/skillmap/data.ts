import type { Format, Skill } from '../types'

const VWM: Format[] = ['visual', 'word', 'spotMistake']

const dt = (id: string, name: string, prereqs: string[], formats: Format[]): Skill =>
  ({ id, strand: 'data', name, prereqs, formats, calculator: false })

/** Data and statistics strand (Stage 5 spec §7.1). Cross-strand prerequisites only make a skill wait (spec §7.3). */
export const DATA_SKILLS: Skill[] = [
  dt('read-table', 'Read a table', ['compare-order', 'add-multidigit'], VWM),
  dt('read-bar-graph', 'Read a bar graph', ['read-table', 'number-line'], VWM),
  dt('read-line-graph', 'Read a line graph', ['read-bar-graph', 'sub-multidigit'], VWM),
  dt('read-pie-chart', 'Read a pie chart', ['read-table', 'pct-of-number'], VWM),
]

/** The strand's entry skills, read by strands.ts (spec §13.1 item 12). `median` joins in Task D4. */
export const DATA_ENTRIES: string[] = ['read-bar-graph']
