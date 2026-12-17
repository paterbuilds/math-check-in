import type { BoardRow, Lesson } from '../../domain/learn'
import { speakMath } from '../../domain/speakMath'

/** Board geometry, in SVG units. Carried digits are smaller and sit above the top number. */
const CELL = 64
const PAD = 28
const ROW_Y: Record<BoardRow, number> = { carry: 44, top: 112, bottom: 184, sum: 272 }
const RULE_Y = 208
const HEIGHT = 304
/** A second small digit in the same column is written this far in front of the first. */
const SMALL_DIGIT = 17
const SIGN_WORDS: Record<string, string> = { '+': 'plus', '−': 'minus', '×': 'times' }

interface Props {
  lesson: Lesson
  /** Index of the step being shown; marks from every step up to it are on the board. */
  step: number
  /** False: marks appear at once, with no writing animation. */
  animate: boolean
}

/** What a screen reader hears for the board: the working so far, row by row. */
function boardLabel(lesson: Lesson, step: number): string {
  // A point sits after the digit in its col, so it sorts half a column to the right.
  const at = (m: { col: number; text: string }): number => m.col - (m.text === '.' ? 0.5 : 0)
  const read = (row: BoardRow): string =>
    lesson.steps.slice(0, step + 1).flatMap(s => s.marks).filter(m => m.row === row).sort((a, b) => at(b) - at(a)).map(m => m.text).join('')
  const sum = read('sum')
  const label = `Whiteboard. ${read('top')} ${SIGN_WORDS[lesson.sign] ?? lesson.sign} ${read('bottom')}.${sum ? ` Answer so far: ${sum}.` : ''}`
  return lesson.decimals === undefined ? label : speakMath(label)
}

/**
 * A whiteboard that writes a stacked sum one step at a time. Marks written by the current step draw themselves in;
 * earlier marks stay. Colour is never the only cue: carried digits are also smaller and above the top number, and a
 * crossed-out digit has a line through it.
 */
export function Whiteboard({ lesson, step, animate }: Props) {
  const width = PAD * 2 + CELL * (lesson.cols + 1)
  const x = (col: number): number => width - PAD - CELL * col - CELL / 2
  const focus = lesson.steps[step].focusCol
  // Carried digits lean towards the column they came from; regrouped digits in a subtraction sit above their digit.
  const lean = lesson.sign === '−' ? 0 : -14
  const smallInCol = new Map<number, number>()
  let order = 0
  return (
    <svg class="whiteboard" viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={boardLabel(lesson, step)} style={{ maxWidth: `${width * 1.4}px` }}>
      <rect class="wb-surface" x="2" y="2" width={width - 4} height={HEIGHT - 4} rx="14" />
      {focus !== undefined && <rect class="wb-focus" data-focus-col={focus} x={x(focus) - CELL / 2 + 4} y="14" width={CELL - 8} height={HEIGHT - 28} rx="10" />}
      <text class="wb-mark wb-given" x={x(lesson.cols)} y={ROW_Y.bottom} text-anchor="middle">{lesson.sign}</text>
      <line class="wb-rule" x1={PAD} y1={RULE_Y} x2={width - PAD} y2={RULE_Y} />
      {lesson.steps.slice(0, step + 1).flatMap((s, si) => s.marks.map((m, mi) => {
        const fresh = si === step && animate
        const style = fresh ? { animationDelay: `${order++ * 260}ms` } : undefined
        if (m.strike) {
          return (
            <line
              key={`${si}-${mi}`} class={`wb-strike${fresh ? ' wb-new' : ''}`} data-strike={m.row} data-col={m.col}
              x1={x(m.col) - 22} y1={ROW_Y[m.row] + 4} x2={x(m.col) + 22} y2={ROW_Y[m.row] - 44} style={style}
            />
          )
        }
        if (m.text === '.') {
          // A decimal point: a dot on the line, between this column and the one to its right.
          return (
            <circle
              key={`${si}-${mi}`} class={`wb-point wb-${m.row === 'sum' ? 'sum' : 'given'}${fresh ? ' wb-new' : ''}`}
              data-point={m.row} data-col={m.col} cx={x(m.col) + CELL / 2} cy={ROW_Y[m.row] - 3} r="6" style={style}
            />
          )
        }
        const before = m.row === 'carry' ? smallInCol.get(m.col) ?? 0 : 0
        if (m.row === 'carry') smallInCol.set(m.col, before + 1)
        return (
          <text
            key={`${si}-${mi}`}
            class={`wb-mark wb-${m.row === 'top' || m.row === 'bottom' ? 'given' : m.row}${fresh ? ' wb-new' : ''}`}
            data-row={m.row} data-col={m.col}
            x={x(m.col) + (m.row === 'carry' ? lean - before * SMALL_DIGIT : 0)} y={ROW_Y[m.row]} text-anchor="middle"
            style={style}
          >{m.text}</text>
        )
      }))}
    </svg>
  )
}
