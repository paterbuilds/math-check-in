import type { VisualSpec } from '../../domain/types'
import { formatNumber } from '../../domain/items/distractors'

/** Pictures that go with a question: base-ten blocks, a number line, dot groups, arrays, worked lines, or fraction pictures. */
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
      // Ruling R7: 10 equal steps; marks[0] is where the arrow points.
      const x = (n: number): number => 40 + ((n - v.min) / (v.max - v.min)) * 520
      return (
        <svg class="visual number-line" viewBox="0 0 600 110" role="img" aria-label="Number line with an arrow">
          <line x1="40" y1="70" x2="560" y2="70" stroke="currentColor" stroke-width="3" />
          {Array.from({ length: 11 }, (_, i) => <line key={i} x1={40 + i * 52} y1="58" x2={40 + i * 52} y2="82" stroke="currentColor" stroke-width="3" />)}
          <text x="40" y="106" text-anchor="middle" font-size="18" fill="currentColor">{formatNumber(v.min)}</text>
          <text x="560" y="106" text-anchor="middle" font-size="18" fill="currentColor">{formatNumber(v.max)}</text>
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
  }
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
        const body = <><span class="worked-num">Line {i + 1}</span><span class="worked-text">{shown}</span></>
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
