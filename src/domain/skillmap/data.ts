import type { Format, Skill } from '../types'

const VWM: Format[] = ['visual', 'word', 'spotMistake']

const dt = (id: string, name: string, prereqs: string[], formats: Format[], calculator = false): Skill =>
  ({ id, strand: 'data', name, prereqs, formats, calculator })

/** Data and statistics strand (Stage 5 spec §7.1). Cross-strand prerequisites only make a skill wait (spec §7.3). */
export const DATA_SKILLS: Skill[] = [
  dt('read-table', 'Read a table', ['compare-order', 'add-multidigit'], VWM),
  dt('read-bar-graph', 'Read a bar graph', ['read-table', 'number-line'], VWM),
  dt('read-line-graph', 'Read a line graph', ['read-bar-graph', 'sub-multidigit'], VWM),
  dt('read-pie-chart', 'Read a pie chart', ['read-table', 'pct-of-number'], VWM),
  dt('mode-range', 'Mode and range', ['compare-order', 'sub-multidigit'], ['visual', 'symbolic', 'word']),
  dt('median', 'Median', ['mode-range', 'dec-add-sub'], ['visual', 'symbolic', 'word', 'spotMistake']),
  dt('mean', 'Mean (average)', ['median', 'add-multidigit', 'dec-divide'], ['symbolic', 'word', 'spotMistake'], true),
  dt('probability', 'Probability of one event', ['read-table', 'frac-simplify', 'pct-convert'], ['visual', 'symbolic', 'word']),
]

/**
 * The strand's entry skills, read by strands.ts (spec §13.1 item 12): the graphs and the measures (spec §7.1). Task D5:
 * probability is not an entry. As the second or the third entry it was first asked no earlier in knows-everything runs
 * (Q202–Q221 either way): it waits on its cross-strand prerequisite pct-convert, settled only once pct-of-number is
 * mastered (asked from Q212 in seed 17); read-pie-chart waits on pct-of-number the same way.
 */
export const DATA_ENTRIES: string[] = ['read-bar-graph', 'median']
