import type { BoardRow, Lesson } from '../../domain/learn'

/** Board geometry, in SVG units. Carried digits are smaller and sit above the top number. */
const CELL = 64
const PAD = 28
const ROW_Y: Record<BoardRow, number> = { carry: 44, top: 112, bottom: 184, sum: 272 }
const RULE_Y = 208
const HEIGHT = 304

interface Props {
  lesson: Lesson
  /** Index of the step being shown; marks from every step up to it are on the board. */
  step: number
  /** False: marks appear at once, with no writing animation. */
  animate: boolean
}

/** What a screen reader hears for the board: the working so far, row by row. */
function boardLabel(lesson: Lesson, step: number): string {
  const read = (row: BoardRow): string =>
    lesson.steps.slice(0, step + 1).flatMap(s => s.marks).filter(m => m.row === row).sort((a, b) => b.col - a.col).map(m => m.text).join('')
  const sum = read('sum')
  return `Whiteboard. ${read('top')} ${lesson.sign === '+' ? 'plus' : lesson.sign} ${read('bottom')}.${sum ? ` Answer so far: ${sum}.` : ''}`
}

/**
 * A whiteboard that writes a stacked sum one step at a time. Marks written by the current step draw themselves in;
 * earlier marks stay. Colour is never the only cue: carried digits are also smaller and above the top number.
 */
export function Whiteboard({ lesson, step, animate }: Props) {
  const width = PAD * 2 + CELL * (lesson.cols + 1)
  const x = (col: number): number => width - PAD - CELL * col - CELL / 2
  const focus = lesson.steps[step].focusCol
  let order = 0
  return (
    <svg class="whiteboard" viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={boardLabel(lesson, step)} style={{ maxWidth: `${width * 1.4}px` }}>
      <rect class="wb-surface" x="2" y="2" width={width - 4} height={HEIGHT - 4} rx="14" />
      {focus !== undefined && <rect class="wb-focus" data-focus-col={focus} x={x(focus) - CELL / 2 + 4} y="14" width={CELL - 8} height={HEIGHT - 28} rx="10" />}
      <text class="wb-mark wb-given" x={x(lesson.cols)} y={ROW_Y.bottom} text-anchor="middle">{lesson.sign}</text>
      <line class="wb-rule" x1={PAD} y1={RULE_Y} x2={width - PAD} y2={RULE_Y} />
      {lesson.steps.slice(0, step + 1).flatMap((s, si) => s.marks.map(m => {
        const fresh = si === step && animate
        return (
          <text
            key={`${si}-${m.row}-${m.col}`}
            class={`wb-mark wb-${m.row === 'top' || m.row === 'bottom' ? 'given' : m.row}${fresh ? ' wb-new' : ''}`}
            data-row={m.row} data-col={m.col}
            x={x(m.col) + (m.row === 'carry' ? -14 : 0)} y={ROW_Y[m.row]} text-anchor="middle"
            style={fresh ? { animationDelay: `${order++ * 260}ms` } : undefined}
          >{m.text}</text>
        )
      }))}
    </svg>
  )
}
