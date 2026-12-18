import type { DivisionLesson, DivisionMark, DivisionRow } from '../../domain/learn'
import { speakMath } from '../../domain/speakMath'

/** Board geometry, in SVG units. */
const CELL = 64
const PAD = 28
/** Room between the divisor and the dividend for the bracket. */
const GAP = 44
const QUOTIENT_Y = 70
const BRACKET_Y = 90
const DIVIDEND_Y = 152
/** Distance between lines of working. */
const PITCH = 62
/** The board is never drawn taller than this, so the step text under it stays on a Chromebook screen. */
const MAX_HEIGHT_PX = 470

interface Props {
  lesson: DivisionLesson
  /** Index of the step being shown; marks from every step up to it are on the board. */
  step: number
  /** False: marks appear at once, with no writing animation. */
  animate: boolean
}

const rowY = (row: DivisionRow): number => row === 'quotient' ? QUOTIENT_Y : typeof row === 'number' ? DIVIDEND_Y + PITCH * row : DIVIDEND_Y

/** An arrow hopping under the digits from a crossed-out point at x1 to where the point is now, x2, with its head there. */
export function hop(x1: number, x2: number, y: number): string {
  const dip = 20
  // The curve ends heading along (x2 - x1) / 2, -dip; the head's two barbs lie either side of that direction.
  const angle = Math.atan2(-dip, (x2 - x1) / 2)
  const barb = (turn: number): string => `L ${(x2 - 12 * Math.cos(angle + turn)).toFixed(1)} ${(y - 12 * Math.sin(angle + turn)).toFixed(1)}`
  return `M ${x1} ${y} Q ${(x1 + x2) / 2} ${y + dip} ${x2} ${y} ${barb(0.5)} M ${x2} ${y} ${barb(-0.5)}`
}

/** What a screen reader hears for the board: the problem and the answer so far. */
function boardLabel(lesson: DivisionLesson, step: number): string {
  const at = (m: DivisionMark): number => m.col - (m.text === '.' ? 0.5 : 0)
  const answer = lesson.steps.slice(0, step + 1).flatMap(s => s.marks).filter(m => m.row === 'quotient' && !m.strike).sort((a, b) => at(b) - at(a)).map(m => m.text).join('')
  const label = `Whiteboard. ${lesson.title.replace('÷', 'divided by')}.${answer ? ` Answer so far: ${answer}.` : ''}`
  return lesson.decimals === undefined ? label : speakMath(label)
}

/**
 * A whiteboard that writes a long division one step at a time: the divisor outside the bracket, the answer on top,
 * the working going down. Colour is never the only cue: the answer is above the bracket, and a subtracted number has
 * a minus sign in front and a line under it.
 */
export function DivisionBoard({ lesson, step, animate }: Props) {
  const lastRow = Math.max(0, ...lesson.steps.flatMap(s => s.marks).map(m => typeof m.row === 'number' ? m.row : 0))
  const width = PAD * 2 + CELL * (lesson.divisorCols + lesson.cols) + GAP
  const height = DIVIDEND_Y + PITCH * lastRow + 30
  const x = (col: number): number => width - PAD - CELL * col - CELL / 2
  const bracketX = x(lesson.cols - 1) - CELL / 2 - 10
  const markX = (m: DivisionMark): number => m.row === 'divisor' ? bracketX - 26 - CELL * m.col - CELL / 2 : x(m.col)
  const focus = lesson.steps[step].focusCol
  const shown = lesson.steps.slice(0, step + 1)
  // Each subtracted number gets a minus sign in front and a line under it, one column wider than the number, so the
  // line also runs under the number above it.
  const subs = new Map<number, { left: number; right: number; fresh: boolean }>()
  shown.forEach((s, si) => s.marks.forEach(m => {
    if (!m.sub || typeof m.row !== 'number') return
    const was = subs.get(m.row)
    subs.set(m.row, { left: Math.max(was?.left ?? m.col, m.col), right: Math.min(was?.right ?? m.col, m.col), fresh: si === step && animate })
  }))
  let order = 0
  return (
    <svg
      class="whiteboard" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={boardLabel(lesson, step)}
      style={{ maxWidth: `${Math.round(Math.min(width * 1.4, MAX_HEIGHT_PX * width / height))}px` }}
    >
      <rect class="wb-surface" x="2" y="2" width={width - 4} height={height - 4} rx="14" />
      {focus !== undefined && <rect class="wb-focus" data-focus-col={focus} x={x(focus) - CELL / 2 + 4} y="14" width={CELL - 8} height={height - 28} rx="10" />}
      <path
        class="wb-bracket"
        d={`M ${bracketX - 8} ${DIVIDEND_Y + 14} Q ${bracketX + 12} ${(DIVIDEND_Y + 14 + BRACKET_Y) / 2} ${bracketX - 8} ${BRACKET_Y} L ${width - PAD + 6} ${BRACKET_Y}`}
      />
      {[...subs].map(([row, s]) => (
        <g key={`sub-${row}`}>
          <text class={`wb-mark wb-given${s.fresh ? ' wb-new' : ''}`} data-minus={row} x={x(s.left) - CELL * 0.85} y={rowY(row)} text-anchor="middle">−</text>
          <line class="wb-rule" data-rule={row} x1={x(s.left) - CELL * 1.2} y1={rowY(row) + 16} x2={x(s.right) + CELL / 2 - 6} y2={rowY(row) + 16} />
        </g>
      ))}
      {shown.flatMap((s, si) => s.marks.map((m, mi) => {
        const fresh = si === step && animate
        const style = fresh ? { animationDelay: `${order++ * 260}ms` } : undefined
        if (m.text === '.') {
          // A decimal point: a dot on the line after this digit. A moved point keeps its dot and gets a line through it.
          const cx = markX(m) + CELL / 2
          const cy = rowY(m.row) - 3
          if (m.strike) {
            const to = m.to === undefined ? cx : markX({ ...m, col: m.to }) + CELL / 2
            return (
              <g key={`${si}-${mi}`}>
                <line class={`wb-strike${fresh ? ' wb-new' : ''}`} data-strike={m.row} data-col={m.col} x1={cx - 16} y1={cy + 17} x2={cx + 16} y2={cy - 23} style={style} />
                {m.to !== undefined && <path class={`wb-strike wb-hop${fresh ? ' wb-new' : ''}`} data-hop={m.row} data-to={m.to} data-x2={to} d={hop(cx + 6, to, cy + 13)} style={style} />}
              </g>
            )
          }
          return (<circle key={`${si}-${mi}`} class={`wb-point wb-${m.row === 'quotient' ? 'sum' : 'given'}${fresh ? ' wb-new' : ''}`} data-point={m.row} data-col={m.col} cx={cx} cy={cy} r="6" style={style} />)
        }
        return (
          <text
            key={`${si}-${mi}`} class={`wb-mark wb-${m.row === 'quotient' ? 'sum' : 'given'}${fresh ? ' wb-new' : ''}`}
            data-row={m.row} data-col={m.col} x={markX(m)} y={rowY(m.row)} text-anchor="middle"
            style={style}
          >{m.text}</text>
        )
      }))}
    </svg>
  )
}
