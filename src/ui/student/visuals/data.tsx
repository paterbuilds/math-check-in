import type { JSX } from 'preact'
import type { DataVisual } from '../../../domain/types'
import './data.css'

/** What each data picture is, for its aria-label: never a number or a reading. */
const LABEL: Record<DataVisual['kind'], string> = {
  dataTable: 'Table',
  barGraph: 'Bar graph',
  lineGraph: 'Line graph',
  pieChart: 'Pie chart',
  dotPlot: 'Dot plot',
}

/**
 * Data pictures (Stage 5 §8.6). F3 placeholder: a figure with the picture's generic label; the Data part draws them.
 */
export function renderDataVisual(v: DataVisual): JSX.Element {
  return <figure class={`visual data-visual ${v.kind}`} role="img" aria-label={LABEL[v.kind]} />
}
