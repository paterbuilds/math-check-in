import type { JSX } from 'preact'
import type { DataVisual } from '../../../domain/types'
import { formatNumber } from '../../../domain/items/distractors'
import { percentToFraction } from '../../../domain/items/data/drawable'
import './data.css'

type Bar = Extract<DataVisual, { kind: 'barGraph' }>
type Line = Extract<DataVisual, { kind: 'lineGraph' }>
type Pie = Extract<DataVisual, { kind: 'pieChart' }>
type Dots = Extract<DataVisual, { kind: 'dotPlot' }>
type Table = Extract<DataVisual, { kind: 'dataTable' }>

/**
 * Gridline strength in normal contrast: #1b1b1b at 0.55 over the page (#f7f6f2) blends to about #7e7e7c, 3.8:1, so
 * the half-step readings that depend on gridlines meet 3:1 for graphics. data.css raises it to 0.7 in high contrast.
 */
const GRID_OPACITY = 0.55

/** What each data picture is, for its aria-label: never a number or a reading. */
const LABEL: Record<DataVisual['kind'], string> = {
  dataTable: 'Table',
  barGraph: 'Bar graph',
  lineGraph: 'Line graph',
  pieChart: 'Pie chart',
  dotPlot: 'Dot plot',
}

/**
 * Data pictures (Stage 5 §8.6). A table is a real HTML table; graphs are SVGs 600 units wide and at most 360 tall
 * (drawn at most 36rem wide, so ≤ 432 px at the normal text size; data.css caps them at 450 px). Every mark draws in
 * currentColor; bars and slices are told apart by pattern, lines by dash and marker, never by colour. The picture prints
 * exactly the numbers tests/helpers/pictureCues.ts `printedNumbers` counts (Ruling F2): every axis tick from 0 (bars) or
 * min (lines) to max by step, every whole number on a dot plot, a pie's total, and each slice as a percent or, on a
 * fraction pie, a simplified fraction. Bars and points are drawn exactly at their value, also between gridlines.
 * The aria-label stays generic, so the read-aloud never gives a reading away.
 */
export function renderDataVisual(v: DataVisual): JSX.Element {
  return (
    <figure class={`visual data-visual ${v.kind}`} role="img" aria-label={LABEL[v.kind]}>
      {draw(v)}
    </figure>
  )
}

function draw(v: DataVisual): JSX.Element {
  switch (v.kind) {
    case 'dataTable': return <DataTable v={v} />
    case 'barGraph': return v.horizontal ? <HorizontalBars v={v} /> : <VerticalBars v={v} />
    case 'lineGraph': return <LineGraph v={v} />
    case 'pieChart': return <PieChart v={v} />
    case 'dotPlot': return <DotPlot v={v} />
  }
}

const W = 600
const FONT = 16
const TITLE_FONT = 19
/** A generous width per character at FONT, so labels are given room rather than measured. */
const CHAR = 0.6 * FONT
const LINE = 18

/** "−20" with the true minus sign; other numbers as formatNumber writes them ("1,200", "2.5"). */
const numberLabel = (n: number): string => (n < 0 ? `−${formatNumber(-n)}` : formatNumber(n))

/** min, min + step, …, max, rounded against floating-point drift (as pictureCues counts them). */
function ticks(min: number, max: number, step: number): number[] {
  const out: number[] = []
  for (let i = 0; min + i * step <= max + 1e-9; i++) out.push(Number((min + i * step).toFixed(9)))
  return out
}

/** A label split at spaces into at most two lines of about `chars` characters (a long word stays whole). */
function wrap(label: string, chars: number): string[] {
  if (label.length <= chars) return [label]
  const words = label.split(' ')
  let best = [label]
  let bestWidth = Infinity
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
    const width = Math.max(...lines.map(l => l.length))
    if (width < bestWidth) { best = lines; bestWidth = width }
  }
  return best
}


const PATTERN_COUNT = 7
const patternFill = (i: number): string => `url(#dv-p${i % PATTERN_COUNT})`

/**
 * Seven fill patterns, one per bar or slice: a light currentColor tint under lines, dots or hatching in currentColor.
 * Ids are fixed (dv-p0 … dv-p6) so a picture renders the same every time; every data picture defines the same patterns.
 */
function Patterns({ count }: { count: number }) {
  const line = (d: string) => <path class="dv-pat" d={d} stroke="currentColor" stroke-width="2" stroke-opacity="0.75" fill="none" />
  const marks: JSX.Element[] = [
    line('M -2 2 L 2 -2 M 0 12 L 12 0 M 10 14 L 14 10'), // diagonal /
    <circle class="dv-pat-dot" cx="6" cy="6" r="2.2" fill="currentColor" fill-opacity="0.75" />, // dots
    line('M 0 3 H 12 M 0 9 H 12'), // horizontal lines
    line('M 0 0 L 12 12 M 12 0 L 0 12'), // cross-hatch
    line('M 3 0 V 12 M 9 0 V 12'), // vertical lines
    line('M -2 10 L 2 14 M 0 0 L 12 12 M 10 -2 L 14 2'), // diagonal \
    line('M 0 6 H 12 M 6 0 V 12'), // grid
  ]
  return (
    <defs>
      {marks.slice(0, Math.min(count, PATTERN_COUNT)).map((m, i) => (
        <pattern key={i} id={`dv-p${i}`} patternUnits="userSpaceOnUse" width="12" height="12">
          <rect class="dv-tint" width="12" height="12" fill="currentColor" fill-opacity="0.08" />
          {m}
        </pattern>
      ))}
    </defs>
  )
}

/** A label of one or two lines, centred on (x, y) for its first line. */
function Lines({ lines, x, y, anchor = 'middle' }: { lines: string[]; x: number; y: number; anchor?: 'start' | 'middle' | 'end' }) {
  return (
    <text x={x} y={y} text-anchor={anchor} font-size={FONT} fill="currentColor">
      {lines.map((l, i) => <tspan key={i} x={x} dy={i === 0 ? 0 : LINE}>{l}</tspan>)}
    </text>
  )
}

const Title = ({ text }: { text: string }) => (
  <text data-title x={W / 2} y="24" text-anchor="middle" font-size={TITLE_FONT} font-weight="700" fill="currentColor">{text}</text>
)

/** Font size for axis tick labels so the longest fits its spacing (never below 11). */
const tickFont = (labels: string[], spacing: number): number =>
  Math.max(11, Math.min(FONT, (spacing - 4) / (0.6 * Math.max(...labels.map(l => l.length)))))

function VerticalBars({ v }: { v: Bar }) {
  const H = 360
  const values = ticks(0, v.max, v.step)
  const tickLabels = values.map(numberLabel)
  const left = Math.max(48, 16 + Math.max(...tickLabels.map(l => l.length)) * CHAR)
  const right = W - 12
  const top = 72
  const slot = (right - left) / v.categories.length
  const cats = v.categories.map(c => wrap(c, Math.max(3, Math.floor((slot - 4) / CHAR))))
  const lines = Math.max(...cats.map(c => c.length))
  const bottom = H - 12 - lines * LINE
  const y = (n: number): number => bottom - (n / v.max) * (bottom - top)
  const barW = slot * 0.6
  return (
    <svg class="data-svg bar-graph" viewBox={`0 0 ${W} ${H}`}>
      <Patterns count={v.categories.length} />
      <Title text={v.title} />
      <text x="8" y="54" font-size={FONT} fill="currentColor">{v.valueLabel}</text>
      {values.map((t, i) => (
        <g key={t}>
          <line class={t === 0 ? 'dv-axis' : 'dv-grid'} data-gridline={t} x1={left} x2={right} y1={y(t)} y2={y(t)}
            stroke="currentColor" stroke-width={t === 0 ? 3 : 1.5} stroke-opacity={t === 0 ? 1 : GRID_OPACITY} />
          <text data-tick-label x={left - 8} y={y(t) + 5} text-anchor="end" font-size={FONT} fill="currentColor">{tickLabels[i]}</text>
        </g>
      ))}
      <line class="dv-axis" x1={left} x2={left} y1={top} y2={bottom} stroke="currentColor" stroke-width="3" />
      {v.values.map((n, i) => (
        <rect key={i} data-bar={i} x={left + i * slot + (slot - barW) / 2} y={y(n)} width={barW} height={bottom - y(n)}
          fill={patternFill(i)} stroke="currentColor" stroke-width="2.5" />
      ))}
      {cats.map((c, i) => <Lines key={i} lines={c} x={left + (i + 0.5) * slot} y={bottom + 22} />)}
    </svg>
  )
}

function HorizontalBars({ v }: { v: Bar }) {
  const values = ticks(0, v.max, v.step)
  const tickLabels = values.map(numberLabel)
  const cats = v.categories.map(c => wrap(c, 20))
  const left = Math.min(240, Math.max(70, 16 + Math.max(...cats.flat().map(l => l.length)) * CHAR))
  const right = W - 28
  const top = 48
  const slot = Math.min(48, 238 / v.categories.length)
  const bottom = top + slot * v.categories.length
  const H = bottom + 60
  const x = (n: number): number => left + (n / v.max) * (right - left)
  const font = tickFont(tickLabels, (right - left) / (values.length - 1))
  return (
    <svg class="data-svg bar-graph horizontal" viewBox={`0 0 ${W} ${H}`}>
      <Patterns count={v.categories.length} />
      <Title text={v.title} />
      {values.map((t, i) => (
        <g key={t}>
          <line class={t === 0 ? 'dv-axis' : 'dv-grid'} data-gridline={t} x1={x(t)} x2={x(t)} y1={top} y2={bottom}
            stroke="currentColor" stroke-width={t === 0 ? 3 : 1.5} stroke-opacity={t === 0 ? 1 : GRID_OPACITY} />
          <text data-tick-label x={x(t)} y={bottom + 22} text-anchor="middle" font-size={font} fill="currentColor">{tickLabels[i]}</text>
        </g>
      ))}
      <line class="dv-axis" x1={left} x2={right} y1={bottom} y2={bottom} stroke="currentColor" stroke-width="3" />
      {v.values.map((n, i) => (
        <rect key={i} data-bar={i} x={left} y={top + i * slot + slot * 0.2} width={x(n) - left} height={slot * 0.6}
          fill={patternFill(i)} stroke="currentColor" stroke-width="2.5" />
      ))}
      {cats.map((c, i) => <Lines key={i} lines={c} x={left - 8} y={top + (i + 0.5) * slot + 6 - ((c.length - 1) * LINE) / 2} anchor="end" />)}
      <text x={(left + right) / 2} y={bottom + 48} text-anchor="middle" font-size={FONT} fill="currentColor">{v.valueLabel}</text>
    </svg>
  )
}

/** Line styles: the first series solid with round markers, the second dashed with square markers. */
const DASH = ['none', '10 6']

function Marker({ series, x, y, point }: { series: number; x: number; y: number; point?: number }) {
  const data = point === undefined ? {} : { 'data-point': point, 'data-series-index': series }
  return series === 0
    ? <circle {...data} cx={x} cy={y} r="5.5" fill="currentColor" />
    : <rect {...data} x={x - 5.5} y={y - 5.5} width="11" height="11" fill="currentColor" />
}

function LineGraph({ v }: { v: Line }) {
  const H = 360
  const values = ticks(v.min, v.max, v.step)
  const tickLabels = values.map(numberLabel)
  const left = Math.max(48, 16 + Math.max(...tickLabels.map(l => l.length)) * CHAR)
  const right = W - 12
  // Legend: a sample of each line with its marker, then its label; on the value label's row when both fit.
  const itemWidth = (s: { label: string }): number => 40 + s.label.length * CHAR + 18
  const legendWidth = v.series.reduce((a, s) => a + itemWidth(s), 0)
  const ownRow = 8 + v.valueLabel.length * CHAR + 24 + legendWidth > right
  const legendY = ownRow ? 78 : 54
  const top = ownRow ? 96 : 72
  const slot = (right - left) / v.categories.length
  const cats = v.categories.map(c => wrap(c, Math.max(3, Math.floor((slot - 4) / CHAR))))
  const lines = Math.max(...cats.map(c => c.length))
  const bottom = H - 12 - lines * LINE
  const y = (n: number): number => bottom - ((n - v.min) / (v.max - v.min)) * (bottom - top)
  const x = (i: number): number => left + (i + 0.5) * slot
  let legendX = right - legendWidth
  return (
    <svg class="data-svg line-graph" viewBox={`0 0 ${W} ${H}`}>
      <Title text={v.title} />
      <text x="8" y="54" font-size={FONT} fill="currentColor">{v.valueLabel}</text>
      {v.series.map((s, k) => {
        const x0 = legendX
        legendX += itemWidth(s)
        return (
          <g key={k} data-legend={k}>
            <line x1={x0} x2={x0 + 32} y1={legendY - 5} y2={legendY - 5} stroke="currentColor" stroke-width="3" stroke-dasharray={DASH[k]} />
            <Marker series={k} x={x0 + 16} y={legendY - 5} />
            <text x={x0 + 40} y={legendY} font-size={FONT} fill="currentColor">{s.label}</text>
          </g>
        )
      })}
      {values.map((t, i) => (
        <g key={t}>
          <line class={i === 0 ? 'dv-axis' : 'dv-grid'} data-gridline={t} x1={left} x2={right} y1={y(t)} y2={y(t)}
            stroke="currentColor" stroke-width={i === 0 ? 3 : 1.5} stroke-opacity={i === 0 ? 1 : GRID_OPACITY} />
          <text data-tick-label x={left - 8} y={y(t) + 5} text-anchor="end" font-size={FONT} fill="currentColor">{tickLabels[i]}</text>
        </g>
      ))}
      <line class="dv-axis" x1={left} x2={left} y1={top} y2={bottom} stroke="currentColor" stroke-width="3" />
      {v.series.map((s, k) => (
        <g key={k}>
          <polyline data-series={k} points={s.values.map((n, i) => `${x(i)},${y(n)}`).join(' ')} fill="none"
            stroke="currentColor" stroke-width="3" stroke-dasharray={DASH[k]} stroke-linejoin="round" />
          {s.values.map((n, i) => <Marker key={i} series={k} point={i} x={x(i)} y={y(n)} />)}
        </g>
      ))}
      {cats.map((c, i) => <Lines key={i} lines={c} x={x(i)} y={bottom + 22} />)}
    </svg>
  )
}

const r2 = (n: number): number => Number(n.toFixed(2))

function PieChart({ v }: { v: Pie }) {
  const H = 360
  const r = 115
  const cx = W / 2
  const cy = v.total ? 184 : 192
  /** A point at `deg` degrees clockwise from the top, `radius` from the centre. */
  const at = (deg: number, radius: number): [number, number] => {
    const a = ((deg - 90) * Math.PI) / 180
    return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)]
  }
  let start = 0
  const slices = v.slices.map((s, i) => {
    const end = i === v.slices.length - 1 ? 360 : start + s.percent * 3.6
    const slice = { ...s, i, start, end, mid: (start + end) / 2 }
    start = end
    return slice
  })
  // Labels sit just outside their slice at its middle. A label too long for the space beside the pie puts its value on a
  // second line. On each side, labels too close together are spread apart, downwards and then back up, so every label
  // stays between the title and the total (or the bottom edge); a moved label goes out far enough to clear the circle and
  // is joined to its slice by a leader line.
  const out = r + 16
  const value = (p: number): string => {
    if (v.show !== 'fraction') return `${formatNumber(p)}%`
    const [n, d] = percentToFraction(p)
    return `${n}/${d}`
  }
  const room = W / 2 - 4 - (out + 6)
  const labels = slices.map(s => {
    const [lx, ly] = at(s.mid, out)
    const text = value(s.percent)
    const lines = (s.label.length + 1 + text.length) * CHAR > room ? 2 : 1
    // Above the centre a two-line label grows upwards, away from the pie.
    const want = ly + 5 - (ly < cy ? (lines - 1) * LINE : 0)
    return { ...s, text, lines, lx, want, ly: want, right: lx >= cx }
  })
  const extra = (l: { lines: number }): number => (l.lines - 1) * LINE // how far a label's last line sits below its first
  const minY = 46 // the first baseline, below the title
  const maxY = v.total ? H - 30 : H - 6 // the last baseline, above the total or the bottom edge
  for (const side of [true, false]) {
    const col = labels.filter(l => l.right === side).sort((a, b) => a.want - b.want)
    for (let k = 0; k < col.length; k++) col[k].ly = Math.max(col[k].want, k === 0 ? minY : col[k - 1].ly + 20 + extra(col[k - 1]))
    for (let k = col.length - 1; k >= 0; k--) {
      col[k].ly = Math.min(col[k].ly, k === col.length - 1 ? maxY - extra(col[k]) : col[k + 1].ly - 20 - extra(col[k]))
    }
    for (const l of col) {
      if (Math.abs(l.ly - l.want) <= 3) continue
      // Clear the circle: the part of the label nearest the centre's height sits at least `out` across from it.
      const top = l.ly - 15, bottom = l.ly + 5 + extra(l)
      const dy = cy >= top && cy <= bottom ? 0 : Math.min(Math.abs(top - cy), Math.abs(bottom - cy))
      const clear = dy < out ? Math.sqrt(out * out - dy * dy) + 6 : 0
      l.lx = cx + (side ? 1 : -1) * Math.max(Math.abs(l.lx - cx), clear)
    }
  }
  const total = v.total && (v.total.unit === '$' ? `Total: $${formatNumber(v.total.value)}` : `Total: ${formatNumber(v.total.value)} ${v.total.unit}`)
  return (
    <svg class="data-svg pie-chart" viewBox={`0 0 ${W} ${H}`} data-cx={cx} data-cy={cy} data-r={r}>
      <Patterns count={v.slices.length} />
      <Title text={v.title} />
      {slices.map(s => {
        const [x0, y0] = at(s.start, r)
        const [x1, y1] = at(s.end, r)
        return (
          <path key={s.i} data-slice={s.i} data-start={s.start} data-end={s.end} fill={patternFill(s.i)} stroke="currentColor" stroke-width="2.5"
            stroke-linejoin="round" d={`M ${cx} ${cy} L ${r2(x0)} ${r2(y0)} A ${r} ${r} 0 ${s.end - s.start > 180 ? 1 : 0} 1 ${r2(x1)} ${r2(y1)} Z`} />
        )
      })}
      {labels.map(l => {
        const [ex, ey] = at(l.mid, r)
        return (
          <g key={l.i}>
            {Math.abs(l.ly - l.want) > 3 && <line x1={r2(ex)} y1={r2(ey)} x2={r2(l.lx + (l.right ? -2 : 2))} y2={r2(l.ly - 5)} stroke="currentColor" stroke-width="1.5" />}
            <text data-slice-label={l.i} x={r2(l.lx)} y={r2(l.ly)} text-anchor={l.right ? 'start' : 'end'} font-size={FONT} fill="currentColor">
              <tspan>{l.label}</tspan>
              {l.lines === 2
                ? <tspan data-slice-value x={r2(l.lx)} dy={LINE} font-weight="700">{l.text}</tspan>
                : <tspan data-slice-value dx="6" font-weight="700">{l.text}</tspan>}
            </text>
          </g>
        )
      })}
      {total && <text data-total x={cx} y={H - 10} text-anchor="middle" font-size={FONT} fill="currentColor">{total}</text>}
    </svg>
  )
}

function DotPlot({ v }: { v: Dots }) {
  const left = 30
  const right = W - 30
  const numbers = ticks(v.min, v.max, 1)
  const spacing = (right - left) / (v.max - v.min)
  const counts = new Map<number, number>()
  for (const n of v.values) counts.set(n, (counts.get(n) ?? 0) + 1)
  const tallest = Math.max(...counts.values())
  const step = Math.min(24, 276 / tallest)
  const radius = Math.min(9, step * 0.4, spacing * 0.4)
  const axisY = 12 + tallest * step + 12
  const H = axisY + 60
  const x = (n: number): number => left + (n - v.min) * spacing
  const seen = new Map<number, number>()
  return (
    <svg class="data-svg dot-plot" viewBox={`0 0 ${W} ${H}`}>
      <line class="dv-axis" x1={left - 14} x2={right + 14} y1={axisY} y2={axisY} stroke="currentColor" stroke-width="3" />
      {numbers.map(n => (
        <g key={n}>
          <line x1={x(n)} x2={x(n)} y1={axisY - 6} y2={axisY + 6} stroke="currentColor" stroke-width="2" />
          <text data-tick-label x={x(n)} y={axisY + 24} text-anchor="middle" font-size={FONT} fill="currentColor">{numberLabel(n)}</text>
        </g>
      ))}
      {v.values.map((n, i) => {
        const k = seen.get(n) ?? 0
        seen.set(n, k + 1)
        return <circle key={i} data-dot={n} cx={x(n)} cy={axisY - 12 - (k + 0.5) * step} r={radius} fill="currentColor" />
      })}
      <text x={W / 2} y={axisY + 50} text-anchor="middle" font-size={FONT} fill="currentColor">{v.label}</text>
    </svg>
  )
}

/** A real table: column headers scoped by column, the first cell of each row scoped by row. Nothing is highlighted. */
function DataTable({ v }: { v: Table }) {
  return (
    <table class="data-table">
      {v.title && <caption>{v.title}</caption>}
      <thead>
        <tr>{v.columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr>
      </thead>
      <tbody>
        {v.rows.map((r, i) => (
          <tr key={i}>
            <th scope="row">{r[0]}</th>
            {r.slice(1).map((cell, j) => <td key={j}>{cell}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
