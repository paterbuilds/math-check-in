import type { Dec, VisualSpec } from '../../domain/types'
import { dec, decLabel, moneyLabel } from '../../domain/decimals'
import { formatNumber } from '../../domain/items/distractors'
import { MathText } from './MathText'
import { renderDataVisual } from './visuals/data'
import { renderGeometryVisual } from './visuals/geometry'

/**
 * Pictures that go with a question: base-ten blocks, a number line, dot groups, arrays, worked lines, fraction pictures,
 * measurement pictures (clock, ruler, gauge, measuring cup, money), decimal pictures (hundred grid, decimal line) or
 * ratio and percent pictures (ratio table, percent bar), a thermometer, or a square of tiles or cube of blocks. Stage 5
 * data and geometry pictures are drawn in visuals/data.tsx and visuals/geometry.tsx.
 * Every SVG draws in currentColor, and its aria-label says what the picture is, never the reading.
 */
export function Visual({ v }: { v: VisualSpec }) {
  switch (v.kind) {
    case 'baseTen':
      return (
        <div class="visual base-ten" role="img" aria-label="Base-ten blocks">
          <div class="bt-group">{Array.from({ length: v.hundreds }, (_, i) => <span key={i} class="bt-hundred" />)}</div>
          <div class="bt-group">{Array.from({ length: v.tens }, (_, i) => <span key={i} class="bt-ten" />)}</div>
          <div class="bt-group">{Array.from({ length: v.ones }, (_, i) => <span key={i} class="bt-one" />)}</div>
        </div>
      )
    case 'numberLine': {
      // Ruling R7: 10 equal steps; marks[0] is where the arrow points. Stage 4 §8.5: a line through zero labels 0 too.
      const x = (n: number): number => 40 + ((n - v.min) / (v.max - v.min)) * 520
      return (
        <svg class="visual number-line" viewBox="0 0 600 110" role="img" aria-label={v.marks.length > 1 ? 'Number line with arrows' : 'Number line with an arrow'}>
          <line x1="40" y1="70" x2="560" y2="70" stroke="currentColor" stroke-width="3" />
          {Array.from({ length: 11 }, (_, i) => <line key={i} x1={40 + i * 52} y1="58" x2={40 + i * 52} y2="82" stroke="currentColor" stroke-width="3" />)}
          <text x="40" y="106" text-anchor="middle" font-size="18" fill="currentColor">{signedLabel(v.min)}</text>
          {v.min < 0 && v.max > 0 && <text data-zero x={x(0)} y="106" text-anchor="middle" font-size="18" fill="currentColor">0</text>}
          <text x="560" y="106" text-anchor="middle" font-size="18" fill="currentColor">{signedLabel(v.max)}</text>
          {v.marks.map((m, i) => (
            <path key={i} d={`M ${x(m)} 54 l -10 -22 h 20 z`} fill="currentColor" />
          ))}
        </svg>
      )
    }
    case 'array':
      return (
        <div class="visual dot-array" role="img" aria-label="Rows of dots" style={{ gridTemplateColumns: `repeat(${v.cols}, auto)` }}>
          {Array.from({ length: v.rows * v.cols }, (_, i) => <span key={i} class="dot" />)}
        </div>
      )
    case 'dots':
      return (
        <div class="visual dot-groups" role="img" aria-label="Groups of dots">
          {v.groups.map((g, gi) => (
            <div key={gi} class="dot-group">
              {Array.from({ length: g }, (_, i) => (
                <span key={i} class={gi === v.groups.length - 1 && v.crossed !== undefined && i >= g - v.crossed ? 'dot crossed' : 'dot'} />
              ))}
            </div>
          ))}
        </div>
      )
    case 'worked':
      return <WorkedLines lines={v.lines} />
    case 'fractionBar':
      return <FractionBars parts={v.parts} shaded={v.shaded} count={v.bars ?? 1} />
    case 'fractionCircle':
      return <FractionCircles parts={v.parts} shaded={v.shaded} count={v.circles ?? 1} />
    case 'fractionLine':
      return <FractionLine max={v.max} parts={v.parts} mark={v.mark} />
    case 'clock':
      return <ClockFace hours={v.hours} minutes={v.minutes} />
    case 'ruler':
      return <Ruler {...v} />
    case 'gauge':
      return <Gauge {...v} />
    case 'measuringCup':
      return <MeasuringCup {...v} />
    case 'money':
      return <MoneyPicture bills={v.bills} coins={v.coins} />
    case 'grid100':
      return <HundredGrids shaded={v.shaded} count={v.grids ?? 1} />
    case 'decimalLine':
      return <DecimalLine min={v.min} max={v.max} ticks={v.ticks} mark={v.mark} />
    case 'ratioTable':
      return <RatioTable rows={v.rows} />
    case 'percentBar':
      return <PercentBar {...v} />
    case 'thermometer':
      return <Thermometer {...v} />
    case 'tileSquare':
      return v.cube ? <TileCube side={v.side} /> : <TileSquare side={v.side} />
    case 'dataTable':
    case 'barGraph':
    case 'lineGraph':
    case 'pieChart':
    case 'dotPlot':
      return renderDataVisual(v)
    case 'shape2d':
    case 'circle':
    case 'solid':
    case 'unitGrid':
      return renderGeometryVisual(v)
  }
}

/** "−20" with the true minus sign; non-negative numbers as formatNumber writes them. */
const signedLabel = (n: number): string => (n < 0 ? `−${formatNumber(-n)}` : formatNumber(n))

/**
 * A vertical thermometer (Stage 4 §8.5): a tube and bulb, a tick every `step`, longer labelled ticks every `labelEvery`
 * (negatives with "−"), the unit at the top, and the liquid up to `value`. Its aria-label names the unit, never the reading.
 */
function Thermometer({ unit, min, max, step, labelEvery, value }: { unit: 'F' | 'C'; min: number; max: number; step: number; labelEvery: number; value: number }) {
  const ticks = Math.round((max - min) / step)
  // 10 units between ticks at least (8 px at 13rem wide), so a scale of many small steps grows taller rather than cramming
  // its ticks; the generator keeps to 40 ticks, so the tallest drawing is 566 units (about 453 px at 13rem wide).
  const top = 80
  const bottom = top + Math.max(280, ticks * 10)
  const y = (i: number): number => Number(round2(bottom - (i * (bottom - top)) / ticks))
  const on = (i: number, every: number): boolean => { const q = (i * step) / every; return Math.abs(q - Math.round(q)) < 1e-9 }
  const level = y(Math.round((value - min) / step))
  const tubeL = 96
  const tubeR = 132
  const r = (tubeR - tubeL) / 2
  const cx = tubeL + r
  const bulbY = bottom + 50
  const tubeEnd = bulbY - 24 // where the tube walls meet the bulb (radius 30)
  return (
    <svg class="visual thermometer" viewBox={`0 0 260 ${bulbY + 36}`} role="img" aria-label={`Thermometer in degrees ${unit === 'F' ? 'Fahrenheit' : 'Celsius'}`}>
      <text x={cx} y="24" text-anchor="middle" font-size="22" font-weight="700" fill="currentColor">°{unit}</text>
      {/* The liquid: from the bulb up to the reading. */}
      <rect data-level x={cx - 8} y={level} width="16" height={round2(bulbY - level)} fill="currentColor" />
      <circle cx={cx} cy={bulbY} r="22" fill="currentColor" />
      <path d={`M ${tubeL} ${tubeEnd} L ${tubeL} ${top - 20} A ${r} ${r} 0 0 1 ${tubeR} ${top - 20} L ${tubeR} ${tubeEnd}`}
        fill="none" stroke="currentColor" stroke-width="3" />
      <circle cx={cx} cy={bulbY} r="30" fill="none" stroke="currentColor" stroke-width="3" />
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const length = on(i, labelEvery) ? 26 : on(i, labelEvery / 2) ? 18 : 11
        return <line key={i} data-tick={i} x1={tubeR} y1={y(i)} x2={tubeR + length} y2={y(i)} stroke="currentColor" stroke-width={length === 26 ? 3 : 2} />
      })}
      {Array.from({ length: ticks + 1 }, (_, i) => i).filter(i => on(i, labelEvery)).map(i => (
        <text key={i} x={tubeR + 34} y={y(i) + 7} text-anchor="start" font-size="20" fill="currentColor">{signedLabel(min + i * step)}</text>
      ))}
    </svg>
  )
}

/**
 * A square of side × side tiles (Stage 4 §8.5: exp-meaning and sqrt). A fixed 300-unit drawing whatever the side, so
 * 3 × 3 and 10 × 10 are the same size (10 × 10 tiles are 28 units, about 22 px at 15rem wide). No numbers or labels:
 * items such as "7² = 7 × ?" are answered from the tiles alone. Its aria-label never gives the count.
 */
function TileSquare({ side }: { side: number }) {
  const pad = 10
  const t = (300 - 2 * pad) / side
  return (
    <svg class="visual tile-square" viewBox="0 0 300 300" role="img" aria-label="Square made of tiles">
      {Array.from({ length: side * side }, (_, i) => (
        <rect key={i} data-tile={i} x={round2(pad + (i % side) * t)} y={round2(pad + Math.floor(i / side) * t)} width={round2(t)} height={round2(t)}
          fill="currentColor" fill-opacity={TILE_OPACITY} stroke="currentColor" stroke-width="3" />
      ))}
    </svg>
  )
}

/** Tiles are lightly tinted, so their edges stay clear in both contrast modes. */
const TILE_OPACITY = 0.12

/**
 * A cube of side × side × side blocks as a simple 3-D stack (cabinet projection): the front face square, the top and right
 * faces drawn back at 45°, each face side × side blocks and shaded differently. 300 × 300 overall, so it is no taller
 * than the tile square. No numbers or labels; the aria-label never gives the count.
 */
function TileCube({ side }: { side: number }) {
  const x0 = 15
  const y0 = 85 // the front face's top-left corner
  const size = 200 // the front face's side
  const back = 70 // how far the top and right faces reach back (right and up)
  const u = size / side
  const k = back / side
  const cell = (key: string, face: string, opacity: number, corners: [number, number][]) => (
    <polygon key={key} data-tile={key} data-face={face} points={corners.map(([x, y]) => `${round2(x)},${round2(y)}`).join(' ')}
      fill="currentColor" fill-opacity={opacity} stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" />
  )
  const cells = []
  for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) {
    const x = x0 + c * u
    const y = y0 + r * u
    cells.push(cell(`f${r}-${c}`, 'front', 0.2, [[x, y], [x + u, y], [x + u, y + u], [x, y + u]]))
  }
  for (let d = 0; d < side; d++) for (let c = 0; c < side; c++) {
    // Top face: c along the front edge, d going back.
    const x = x0 + c * u + d * k
    const y = y0 - d * k
    cells.push(cell(`t${d}-${c}`, 'top', 0.06, [[x, y], [x + u, y], [x + u + k, y - k], [x + k, y - k]]))
  }
  for (let d = 0; d < side; d++) for (let r = 0; r < side; r++) {
    // Right face: d going back, r down the side.
    const x = x0 + size + d * k
    const y = y0 + r * u - d * k
    cells.push(cell(`r${d}-${r}`, 'right', 0.38, [[x, y], [x + k, y - k], [x + k, y + u - k], [x, y + u]]))
  }
  return (
    <svg class="visual tile-square tile-cube" viewBox="0 0 300 300" role="img" aria-label="Cube made of blocks">
      {cells}
    </svg>
  )
}

/** Fraction pictures draw in currentColor (shaded parts at part opacity), so they follow the text colour in high contrast. */
const SHADE_OPACITY = 0.4

const shadeProps = (shaded: boolean) => (shaded
  ? { 'data-part': 'shaded', fill: 'currentColor', 'fill-opacity': SHADE_OPACITY, class: 'frac-shade' }
  : { 'data-part': 'empty', fill: 'none' })

/** `count` bars of `parts` equal parts; the first `shaded` parts (counting on from bar to bar) are shaded. */
function FractionBars({ parts, shaded, count }: { parts: number; shaded: number; count: number }) {
  const w = 480 / parts
  return (
    <svg class="visual fraction-bar" viewBox={`0 0 500 ${count * 76}`} role="img"
      aria-label={count > 1 ? 'Bars split into equal parts, some shaded' : 'A bar split into equal parts, some shaded'}>
      {Array.from({ length: count }, (_, b) => (
        <g key={b}>
          {Array.from({ length: parts }, (_, i) => (
            <rect key={i} x={10 + i * w} y={10 + b * 76} width={w} height={56} stroke="currentColor" stroke-width="3"
              {...shadeProps(b * parts + i < shaded)} />
          ))}
        </g>
      ))}
    </svg>
  )
}

/** `count` circles of `parts` equal slices; the first `shaded` slices (counting on from circle to circle) are shaded. */
function FractionCircles({ parts, shaded, count }: { parts: number; shaded: number; count: number }) {
  const r = 70
  const point = (cx: number, k: number): string => {
    const a = (k / parts) * 2 * Math.PI - Math.PI / 2
    return `${(cx + r * Math.cos(a)).toFixed(2)} ${(80 + r * Math.sin(a)).toFixed(2)}`
  }
  return (
    <svg class="visual fraction-circle" viewBox={`0 0 ${count * 170} 160`} role="img"
      aria-label={count > 1 ? 'Circles split into equal parts, some shaded' : 'A circle split into equal parts, some shaded'}>
      {Array.from({ length: count }, (_, c) => {
        const cx = 85 + c * 170
        return (
          <g key={c}>
            {Array.from({ length: parts }, (_, i) => {
              const props = { stroke: 'currentColor', 'stroke-width': 3, ...shadeProps(c * parts + i < shaded) }
              return parts === 1
                ? <circle key={i} cx={cx} cy={80} r={r} {...props} />
                : <path key={i} d={`M ${cx} 80 L ${point(cx, i)} A ${r} ${r} 0 0 1 ${point(cx, i + 1)} Z`} stroke-linejoin="round" {...props} />
            })}
          </g>
        )
      })}
    </svg>
  )
}

/** Number line from 0 to `max` with `parts` equal steps per whole, whole numbers labelled, and an arrow over tick `mark`. */
function FractionLine({ max, parts, mark }: { max: number; parts: number; mark: number }) {
  const steps = max * parts
  const x = (i: number): number => 40 + (i / steps) * 520
  return (
    <svg class="visual number-line fraction-line" viewBox="0 0 600 110" role="img" aria-label="A number line split into equal parts, with an arrow">
      <line x1="40" y1="70" x2="560" y2="70" stroke="currentColor" stroke-width="3" />
      {Array.from({ length: steps + 1 }, (_, i) => {
        const whole = i % parts === 0
        return <line key={i} data-tick={i} x1={x(i)} y1={whole ? 54 : 60} x2={x(i)} y2={whole ? 86 : 80} stroke="currentColor" stroke-width="3" />
      })}
      {Array.from({ length: max + 1 }, (_, n) => (
        <text key={n} x={x(n * parts)} y="106" text-anchor="middle" font-size="18" fill="currentColor">{n}</text>
      ))}
      <path d={`M ${x(mark)} 50 l -10 -22 h 20 z`} fill="currentColor" />
    </svg>
  )
}

// ---------- Decimal pictures ----------

/**
 * `count` grids of 10 × 10 equal squares. The first `shaded` squares (counting on from grid to grid) are shaded a
 * column at a time, so each full column is one tenth: 0.37 is three full columns and 7 squares of the fourth.
 */
function HundredGrids({ shaded, count }: { shaded: number; count: number }) {
  const cell = 20
  const side = cell * 10
  const gap = 24
  return (
    <svg class="visual hundred-grid" viewBox={`0 0 ${count * side + (count - 1) * gap + 8} ${side + 8}`} role="img"
      aria-label={count > 1 ? 'Square grids split into equal small squares, some shaded' : 'A square grid split into equal small squares, some shaded'}>
      {Array.from({ length: count }, (_, g) => {
        const left = 4 + g * (side + gap)
        return (
          <g key={g}>
            {Array.from({ length: 100 }, (_, k) => {
              const col = Math.floor(k / 10)
              const row = k % 10
              // 1.5 wide so the lines still show through the shading (≥ 3:1 in high contrast, theme.css).
              return <rect key={k} data-cell data-col={col} x={left + col * cell} y={4 + row * cell} width={cell} height={cell}
                stroke="currentColor" stroke-width="1.5" {...shadeProps(g * 100 + k < shaded)} />
            })}
            <rect x={left} y="4" width={side} height={side} fill="none" stroke="currentColor" stroke-width="3" />
          </g>
        )
      })}
    </svg>
  )
}

/** A number line from `min` to `max` in `ticks` equal steps: only the ends are labelled, an arrow points at tick `mark`. */
function DecimalLine({ min, max, ticks, mark }: { min: Dec; max: Dec; ticks: number; mark: number }) {
  const x = (i: number): number => 50 + (i / ticks) * 500
  // A longer middle tick (when there is one) helps count the steps, like a ruler's half-inch mark.
  const long = (i: number): boolean => i === 0 || i === ticks || (ticks % 2 === 0 && i === ticks / 2)
  return (
    <svg class="visual number-line decimal-line" viewBox="0 0 600 110" role="img" aria-label="A number line split into equal steps, with an arrow">
      <line x1={x(0)} y1="70" x2={x(ticks)} y2="70" stroke="currentColor" stroke-width="3" />
      {Array.from({ length: ticks + 1 }, (_, i) => (
        <line key={i} data-tick={i} x1={x(i)} y1={long(i) ? 54 : 60} x2={x(i)} y2={long(i) ? 86 : 80} stroke="currentColor" stroke-width="3" />
      ))}
      <text x={x(0)} y="106" text-anchor="middle" font-size="18" fill="currentColor">{decLabel(min)}</text>
      <text x={x(ticks)} y="106" text-anchor="middle" font-size="18" fill="currentColor">{decLabel(max)}</text>
      <path data-arrow={mark} d={`M ${x(mark)} 50 l -10 -22 h 20 z`} fill="currentColor" />
    </svg>
  )
}

// ---------- Ratio and percent pictures ----------

/**
 * A ratio table as a real HTML table, so a screen reader reads every known number by row. The blank shows "?" and is
 * read as "blank", never its value (Stage 2 Ruling R19). Its accessible name is a screen-reader caption, "Ratio table".
 */
function RatioTable({ rows }: { rows: { label: string; values: (number | null)[] }[] }) {
  return (
    <table class="visual ratio-table">
      <caption class="sr-only">Ratio table</caption>
      <tbody>
        {rows.map((r, ri) => (
          <tr key={ri}>
            <th scope="row">{r.label}</th>
            {r.values.map((v, i) => (v === null
              ? <td key={i} data-blank class="ratio-blank"><span aria-hidden="true">?</span><span class="sr-only">blank</span></td>
              : <td key={i}>{formatNumber(v)}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * A 0%–100% bar over a 0-to-total bar, both in `parts` equal parts with the first `shaded` shaded, joined by a dashed
 * line where the shading ends. Labelled: 0%, the shaded percent (it is in the prompt) and 100% above; 0 and the total
 * below. The amount at the dashed line (the answer) is never labelled. A plain total has no unit: the prompt names it.
 */
function PercentBar({ parts, shaded, total, money }: { parts: number; shaded: number; total: number; money: boolean }) {
  const x = (i: number): number => 40 + (i / parts) * 520
  const bar = (name: string, y: number) => (
    <g data-bar={name}>
      {Array.from({ length: parts }, (_, i) => (
        <rect key={i} x={x(i)} y={y} width={520 / parts} height="46" stroke="currentColor" stroke-width="3" {...shadeProps(i < shaded)} />
      ))}
    </g>
  )
  const amount = (n: number): string => (money ? (n === 0 ? '$0' : moneyLabel(dec(Math.round(n * 100), 2))) : formatNumber(n))
  return (
    <svg class="visual percent-bar" viewBox="0 0 600 196" role="img"
      aria-label="Two bars split into equal parts, some shaded: percents on the top bar, amounts on the bottom bar">
      <text x={x(0)} y="24" text-anchor="middle" font-size="18" fill="currentColor">0%</text>
      <text x={x(shaded)} y="24" text-anchor="middle" font-size="18" font-weight="700" fill="currentColor">{formatNumber((100 * shaded) / parts)}%</text>
      <text x={x(parts)} y="24" text-anchor="middle" font-size="18" fill="currentColor">100%</text>
      {bar('percent', 34)}
      {bar('amount', 112)}
      <line x1={x(shaded)} y1="30" x2={x(shaded)} y2="162" stroke="currentColor" stroke-width="3" stroke-dasharray="6 5" />
      <text x={x(0)} y="186" text-anchor="middle" font-size="18" fill="currentColor">{amount(0)}</text>
      <text x={x(parts)} y="186" text-anchor="middle" font-size="18" fill="currentColor">{amount(total)}</text>
    </svg>
  )
}

// ---------- Measurement pictures ----------

/** Water stays light in every mode, so the marks under it can still be counted. */
const WATER_OPACITY = 0.22
const SHADE = { class: 'shade', fill: 'currentColor', 'fill-opacity': SHADE_OPACITY }
const round2 = (n: number): string => n.toFixed(2)

/** An analog clock: minute marks, the numbers 1–12, an hour hand and a longer, thinner minute hand. */
function ClockFace({ hours, minutes }: { hours: number; minutes: number }) {
  const at = (deg: number, r: number): [string, string] => {
    const a = (deg * Math.PI) / 180
    return [round2(100 + r * Math.sin(a)), round2(100 - r * Math.cos(a))]
  }
  return (
    <svg class="visual clock" viewBox="0 0 200 200" role="img" aria-label="A clock face with an hour hand and a minute hand">
      <circle cx="100" cy="100" r="95" fill="none" stroke="currentColor" stroke-width="4" />
      {Array.from({ length: 60 }, (_, i) => {
        const five = i % 5 === 0
        const [x1, y1] = at(i * 6, five ? 82 : 87)
        const [x2, y2] = at(i * 6, 92)
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" stroke-width={five ? 3 : 1.5} />
      })}
      {Array.from({ length: 12 }, (_, i) => {
        const [x, y] = at((i + 1) * 30, 68)
        return <text key={i} x={x} y={Number(y) + 7} text-anchor="middle" font-size="20" fill="currentColor">{i + 1}</text>
      })}
      <line data-hand="hour" x1="100" y1="100" x2="100" y2="54" stroke="currentColor" stroke-width="8" stroke-linecap="round"
        transform={`rotate(${(hours % 12) * 30 + minutes / 2} 100 100)`} />
      <line data-hand="minute" x1="100" y1="100" x2="100" y2="22" stroke="currentColor" stroke-width="4" stroke-linecap="round"
        transform={`rotate(${minutes * 6} 100 100)`} />
      <circle cx="100" cy="100" r="7" fill="currentColor" />
    </svg>
  )
}

/**
 * A ruler from 0 to `units`, whole units numbered. Inch marks get shorter from halves to eighths; centimeter rulers
 * have a longer mark every 5 mm. An object lies from 0 to tick `mark`, with an arrow at its end.
 */
function Ruler({ unit, units, ticksPerUnit, mark }: { unit: 'in' | 'cm'; units: number; ticksPerUnit: number; mark: number }) {
  const steps = units * ticksPerUnit
  const x = (i: number): number => 30 + (i / steps) * 860
  const tickLength = (i: number): number => {
    if (i % ticksPerUnit === 0) return 40
    if (unit === 'cm') return i % 5 === 0 ? 28 : 16
    if ((i * 2) % ticksPerUnit === 0) return 30
    return (i * 4) % ticksPerUnit === 0 ? 22 : 14
  }
  return (
    <svg class="visual ruler" viewBox="0 0 920 150" role="img"
      aria-label={`A ruler marked in ${unit === 'in' ? 'inches' : 'centimeters'}, with an object along it and an arrow`}>
      <rect x="30" y="8" width={x(mark) - 30} height="22" rx="4" stroke="currentColor" stroke-width="2" {...SHADE} />
      <path d={`M ${x(mark)} 50 l -9 -15 h 18 z`} fill="currentColor" />
      <rect x="12" y="50" width="896" height="92" rx="4" fill="none" stroke="currentColor" stroke-width="3" />
      {Array.from({ length: steps + 1 }, (_, i) => (
        <line key={i} data-tick={i} x1={x(i)} y1="50" x2={x(i)} y2={50 + tickLength(i)} stroke="currentColor" stroke-width={i % ticksPerUnit === 0 ? 3 : 2} />
      ))}
      {Array.from({ length: units + 1 }, (_, n) => (
        <text key={n} x={x(n * ticksPerUnit)} y="114" text-anchor="middle" font-size="20" fill="currentColor">{n}</text>
      ))}
      <text x="900" y="136" text-anchor="end" font-size="16" fill="currentColor">{unit === 'in' ? 'inches' : 'cm'}</text>
    </svg>
  )
}

/**
 * A half-circle dial from `min` (left) to `max` (right): a mark every `step`, longer every `labelEvery` and numbered
 * there outside the arc (clear of the needle), and a needle at `value`. unit '' = no unit shown; unit 'tank' = a gas
 * gauge labelled E, 1/2, F (types.ts).
 */
function Gauge({ label, min, max, step, labelEvery, value, unit }: { label: string; min: number; max: number; step: number; labelEvery: number; value: number; unit: string }) {
  const cx = 210
  const cy = 206
  const r = 150
  const point = (v: number, radius: number): [string, string] => {
    const a = Math.PI * (1 - (v - min) / (max - min))
    return [round2(cx + radius * Math.cos(a)), round2(cy - radius * Math.sin(a))]
  }
  const on = (v: number, every: number): boolean => { const q = (v - min) / every; return Math.abs(q - Math.round(q)) < 1e-9 }
  const tank = unit === 'tank'
  const labelText = (v: number): string => (tank ? (v <= min ? 'E' : v >= max ? 'F' : '1/2') : formatNumber(v))
  const values = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step)
  const [nx, ny] = point(value, r - 8)
  return (
    <svg class="visual gauge" viewBox="0 0 420 290" role="img" aria-label={`${label} with a needle`}>
      <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} fill="none" stroke="currentColor" stroke-width="3" />
      {values.map((v, i) => {
        const length = on(v, labelEvery) ? 24 : on(v, labelEvery / 2) ? 16 : 9
        const [x1, y1] = point(v, r)
        const [x2, y2] = point(v, r - length)
        return <line key={i} data-tick={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" stroke-width={length === 24 ? 3 : 2} />
      })}
      {values.filter(v => on(v, labelEvery)).map((v, i) => {
        const [x, y] = point(v, r + 26)
        return <text key={i} x={x} y={Number(y) + 7} text-anchor="middle" font-size="19" fill="currentColor">{labelText(v)}</text>
      })}
      <line data-needle x1={cx} y1={cy} x2={nx} y2={ny} stroke="currentColor" stroke-width="5" stroke-linecap="round" />
      <circle cx={cx} cy={cy} r="10" fill="currentColor" />
      {unit !== '' && !tank && <text x={cx} y="246" text-anchor="middle" font-size="22" font-weight="700" fill="currentColor">{unit}</text>}
      <text x={cx} y="278" text-anchor="middle" font-size="20" fill="currentColor">{label}</text>
    </svg>
  )
}

/** A measuring cup marked every 1/ticksPerCup cup, whole cups labelled, with water up to mark `level`. */
function MeasuringCup({ cups, ticksPerCup, level }: { cups: number; ticksPerCup: number; level: number }) {
  const bottom = 300
  const perTick = 240 / (cups * ticksPerCup)
  const y = (i: number): number => bottom - i * perTick
  return (
    <svg class="visual measuring-cup" viewBox="0 0 260 316" role="img" aria-label="A measuring cup with water in it">
      <rect x="92" y={y(level)} width="116" height={level * perTick} class="water" fill="currentColor" fill-opacity={WATER_OPACITY} />
      <line x1="92" y1={y(level)} x2="208" y2={y(level)} stroke="currentColor" stroke-width="3" />
      <path d={`M 90 36 L 90 ${bottom + 2} L 210 ${bottom + 2} L 210 36`} fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" />
      <path d="M 210 84 C 252 84 252 196 210 196" fill="none" stroke="currentColor" stroke-width="4" />
      {Array.from({ length: cups * ticksPerCup }, (_, k) => {
        const i = k + 1
        const whole = i % ticksPerCup === 0
        return <line key={i} data-tick={i} x1="90" y1={y(i)} x2={whole ? 136 : 116} y2={y(i)} stroke="currentColor" stroke-width={whole ? 3 : 2} />
      })}
      {Array.from({ length: cups }, (_, k) => (
        <text key={k} x="82" y={y((k + 1) * ticksPerCup) + 6} text-anchor="end" font-size="18" fill="currentColor">{k + 1} {k === 0 ? 'cup' : 'cups'}</text>
      ))}
    </svg>
  )
}

const COIN_RADIUS: Record<number, number> = { 25: 30, 5: 26, 1: 24, 10: 22 }
const chunk = <T,>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n))

/** Bills (labelled "$20") in rows of 4, then coins (labelled "25¢", sized like real coins) in rows of 6. Values in cents. */
function MoneyPicture({ bills, coins }: { bills: number[]; coins: number[] }) {
  const gap = 14
  const bw = 150
  const bh = 72
  const slot = 2 * 30 + gap
  const width = Math.max(Math.min(bills.length, 4) * (bw + gap), Math.min(coins.length, 6) * slot) + gap
  const billRows = chunk(bills, 4)
  const coinRows = chunk(coins, 6)
  const coinTop = gap + billRows.length * (bh + gap)
  const height = coinTop + coinRows.length * (60 + gap)
  const label = bills.length && coins.length ? 'Bills and coins' : bills.length ? 'Paper bills' : 'Coins'
  return (
    <svg class="visual money" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      {billRows.flatMap((row, ri) => row.map((b, i) => {
        const x = gap + i * (bw + gap)
        const y = gap + ri * (bh + gap)
        return (
          <g key={`b${ri}-${i}`} data-bill={b}>
            <rect x={x} y={y} width={bw} height={bh} rx="6" fill="none" stroke="currentColor" stroke-width="3" />
            <rect x={x + 8} y={y + 8} width={bw - 16} height={bh - 16} rx="4" fill="none" stroke="currentColor" stroke-width="1.5" />
            <text x={x + bw / 2} y={y + bh / 2 + 9} text-anchor="middle" font-size="26" font-weight="700" fill="currentColor">${b / 100}</text>
          </g>
        )
      }))}
      {coinRows.flatMap((row, ri) => row.map((c, i) => {
        const cx = gap + 30 + i * slot
        const cy = coinTop + 30 + ri * (60 + gap)
        const r = COIN_RADIUS[c] ?? 26
        return (
          <g key={`c${ri}-${i}`} data-coin={c}>
            <circle cx={cx} cy={cy} r={r} fill="none" stroke="currentColor" stroke-width="3" />
            <circle cx={cx} cy={cy} r={r - 5} fill="none" stroke="currentColor" stroke-width="1.5" />
            <text x={cx} y={cy + 6} text-anchor="middle" font-size="17" font-weight="700" fill="currentColor">{c}¢</text>
          </g>
        )
      }))}
    </svg>
  )
}

/** Numbered worked lines. When `pick` is given, the lines it allows become buttons (spot-the-mistake, Ruling R7). */
export function WorkedLines({ lines, pick, disabled }: {
  lines: string[]
  pick?: { ids: Set<string>; onPick: (id: string) => void }
  disabled?: boolean
}) {
  return (
    <ol class="worked">
      {lines.map((text, i) => {
        const id = `line${i + 1}`
        // Some generators already number their lines ("1. ..."); the "Line N" label replaces that number.
        const shown = text.startsWith(`${i + 1}. `) ? text.slice(`${i + 1}. `.length) : text
        const body = <><span class="worked-num">Line {i + 1}</span><span class="worked-text"><MathText text={shown} fractions={false} /></span></>
        return (
          <li key={id}>
            {pick?.ids.has(id)
              ? <button type="button" class="worked-line choice" data-choice={id} disabled={disabled} onClick={() => pick.onPick(id)}>{body}</button>
              : <div class="worked-line">{body}</div>}
          </li>
        )
      })}
    </ol>
  )
}
