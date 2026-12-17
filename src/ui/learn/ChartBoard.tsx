import type { ChartDots, ChartLesson, ChartStep, Counter, DotBlock } from '../../domain/learn'
import { speakMath } from '../../domain/speakMath'

interface Props {
  lesson: ChartLesson
  /** Index of the step being shown; what every step up to it drew is on the board. */
  step: number
  /** False: marks appear at once, with no writing animation. */
  animate: boolean
}

const WIDTH = 640
/** Distance between two counters next to each other. */
const P = 34
const GAP = 44
const SPLIT = 16

const COUNTER_WORDS: Record<Counter, [string, string]> = { dot: ['dot', 'dots'], ring: ['ring', 'rings'], gap: ['empty place', 'empty places'], cross: ['crossed out', 'crossed out'] }

/** An arrow hopping from x1 to x2, rise high at its top, with its head at x2. */
function arc(x1: number, x2: number, y: number, rise: number): string {
  const angle = Math.atan2(2 * rise, (x2 - x1) / 2)
  const barb = (turn: number): string => `L ${(x2 - 11 * Math.cos(angle + turn)).toFixed(1)} ${(y - 11 * Math.sin(angle + turn)).toFixed(1)}`
  return `M ${x1.toFixed(1)} ${y} Q ${((x1 + x2) / 2).toFixed(1)} ${y - 2 * rise} ${x2.toFixed(1)} ${y} ${barb(0.5)} M ${x2.toFixed(1)} ${y} ${barb(-0.5)}`
}

const rowsOf = (b: DotBlock): number => (b.frame ? 2 : Math.max(1, Math.ceil(b.cells.length / b.cols)))

/** What a block of counters holds, in words: "8 dots, 2 rings". */
function blockWords(b: DotBlock): string {
  const parts = (['dot', 'ring', 'cross', 'gap'] as Counter[]).map(k => [k, b.cells.filter(c => c === k).length] as const).filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} ${COUNTER_WORDS[k][n === 1 ? 0 : 1]}`)
  return (parts.length ? parts.join(', ') : 'empty') + (b.caption ? ` (${b.caption})` : '')
}

/** What a screen reader hears: the problem, then what is on the board. */
function boardLabel(lesson: ChartLesson, digits: Map<number, string>, words: string[], dots: ChartDots | undefined, grid: number | undefined, note: string | undefined): string {
  let text = `Whiteboard. ${lesson.title}${/[?.]$/.test(lesson.title) ? '' : '.'}`
  if (lesson.columns) {
    const written = lesson.columns.map((name, i) => (digits.has(i) ? `${name}: ${digits.get(i)}` : '')).filter(Boolean)
    text += ' A place value chart.' + (written.length ? ` ${written.join(', ')}.` : '') + (words.length ? ` ${words.join(', ')}.` : '')
  }
  if (dots) text += ` ${dots.blocks.map(blockWords).join('; ')}.`
  if (grid !== undefined) text += ` A square cut into 100 small squares, ${grid} shaded.`
  return speakMath(text + (note ? ` ${note}.` : ''))
}

function counter(kind: Counter, cx: number, cy: number, cls: string, key: string) {
  const at = { cx, cy }
  return (
    <g key={key} class={cls} data-counter={kind}>
      {kind === 'dot' && <circle class="wb-ch-dot" {...at} r="11" />}
      {kind === 'ring' && <circle class="wb-ch-ring" {...at} r="9" />}
      {kind === 'gap' && <circle class="wb-ch-gap" {...at} r="10" />}
      {kind === 'cross' && <circle class="wb-ch-gone" {...at} r="10" />}
      {kind === 'cross' && <path class="wb-ch-x" d={`M ${cx - 12} ${cy - 12} L ${cx + 12} ${cy + 12} M ${cx + 12} ${cy - 12} L ${cx - 12} ${cy + 12}`} />}
    </g>
  )
}

/**
 * A whiteboard with a place value chart (named columns, digits, a box round the columns being read, words under a
 * group) or a picture of counters (ten frames, rows with a running count, groups) or a hundred grid. Colour is never
 * the only cue: the second number's counters are rings, a moved counter leaves a dashed place, a taken one is crossed
 * out, a written-in 0 is underlined.
 */
export function ChartBoard({ lesson, step, animate }: Props) {
  const shown = lesson.steps.slice(0, step + 1)
  const cls = (base: string, fresh: boolean): string => `${base}${fresh && animate ? ' wb-new' : ''}`
  const latest = <K extends 'dots' | 'grid' | 'note'>(key: K): { v: NonNullable<ChartStep[K]>; at: number } | undefined => {
    for (let i = shown.length - 1; i >= 0; i--) if (shown[i][key] !== undefined) return { v: shown[i][key] as NonNullable<ChartStep[K]>, at: i }
    return undefined
  }
  const [dots, grid, note] = [latest('dots'), latest('grid'), latest('note')]
  const hasNote = lesson.steps.some(s => s.note !== undefined)
  const digits = new Map<number, { text: string; zero: boolean; fresh: boolean }>()
  const words = new Map<number, { cols: [number, number]; text: string; fresh: boolean }>()
  shown.forEach((s, si) => {
    for (const d of s.digits ?? []) digits.set(d.col, { text: d.text, zero: d.zero === true, fresh: si === step })
    for (const w of s.words ?? []) words.set(w.cols[0], { ...w, fresh: si === step })
  })
  const label = boardLabel(lesson, new Map([...digits].map(([c, d]) => [c, d.text])), [...words.values()].map(w => w.text), dots?.v, grid?.v, note?.v)
  const noteText = (y: number) => note && <text class={cls('wb-ch-note', note.at === step)} data-note x={WIDTH / 2} y={y} text-anchor="middle">{note.v}</text>

  if (lesson.columns) {
    const n = lesson.columns.length
    const colW = Math.min(120, (WIDTH - 24) / n)
    const x0 = (WIDTH - n * colW) / 2
    const headSize = colW >= 100 ? 18 : colW >= 80 ? 15 : 13
    const yHead = 16 + (lesson.groups ? 32 : 0)
    const yCell = yHead + 46
    const bottom = yCell + 72
    // Every group's words get a row of their own under the chart, so long words never run into each other.
    const wordRows = [...new Set(lesson.steps.flatMap(s => s.words ?? []).map(w => w.cols[0]))].sort((a, b) => a - b)
    const height = bottom + 14 + wordRows.length * 30 + (hasNote ? 52 : 0) + 8
    const groupsOn = shown.some(s => s.groups)
    const box = shown[step].box
    return (
      <svg class="whiteboard wb-ch" viewBox={`0 0 ${WIDTH} ${height}`} role="img" aria-label={label}>
        <rect class="wb-surface" x="2" y="2" width={WIDTH - 4} height={height - 4} rx="14" />
        {groupsOn && lesson.groups?.map(g => (
          <g key={g.name} data-group={g.name}>
            <rect class={cls('wb-ch-group', shown[step].groups === true)} x={x0 + g.cols[0] * colW} y="16" width={(g.cols[1] - g.cols[0] + 1) * colW} height="32" />
            <text class={cls('wb-ch-group-name', shown[step].groups === true)} x={x0 + ((g.cols[0] + g.cols[1] + 1) * colW) / 2} y="39" text-anchor="middle">{g.name}</text>
          </g>
        ))}
        {lesson.columns.map((name, i) => {
          const d = digits.get(i)
          const lines = name.split(' ')
          return (
            <g key={i}>
              <rect class="wb-ch-cell" x={x0 + i * colW} y={yHead} width={colW} height="118" />
              <line class="wb-ch-rule" x1={x0 + i * colW} y1={yCell} x2={x0 + (i + 1) * colW} y2={yCell} />
              {lines.map((ln, j) => <text key={j} class="wb-ch-head" data-head={i} style={{ fontSize: `${headSize}px` }} x={x0 + (i + 0.5) * colW} y={yHead + (lines.length === 1 ? 29 : 19 + j * 18)} text-anchor="middle">{ln}</text>)}
              {d && <text class={cls(`wb-ch-digit${d.zero ? ' wb-ch-zero' : ''}`, d.fresh)} data-digit={i} data-zero={d.zero ? '' : undefined} x={x0 + (i + 0.5) * colW} y={yCell + 54} text-anchor="middle">{d.text}</text>}
            </g>
          )
        })}
        {lesson.point !== undefined && <circle class="wb-ch-point" data-point cx={x0 + lesson.point * colW} cy={yCell + 54} r="6.5" />}
        {box && <rect class={cls('wb-ch-box', true)} data-box={`${box[0]}-${box[1]}`} x={x0 + box[0] * colW + 5} y={yCell + 5} width={(box[1] - box[0] + 1) * colW - 10} height="62" rx="7" />}
        {[...words.values()].map(w => {
          const half = w.text.length * 5.2
          const cx = Math.max(12 + half, Math.min(WIDTH - 12 - half, x0 + ((w.cols[0] + w.cols[1] + 1) * colW) / 2))
          return <text key={w.cols[0]} class={cls('wb-ch-words', w.fresh)} data-words x={cx} y={bottom + 34 + wordRows.indexOf(w.cols[0]) * 30} text-anchor="middle">{w.text}</text>
        })}
        {noteText(height - 26)}
      </svg>
    )
  }

  if (lesson.steps.some(s => s.grid !== undefined)) {
    const height = 16 + 260 + (hasNote ? 56 : 0) + 14
    const prev = shown.slice(0, grid?.at ?? 0).reverse().find(s => s.grid !== undefined)?.grid ?? 0
    return (
      <svg class="whiteboard wb-ch" viewBox={`0 0 ${WIDTH} ${height}`} role="img" aria-label={label}>
        <rect class="wb-surface" x="2" y="2" width={WIDTH - 4} height={height - 4} rx="14" />
        {Array.from({ length: 100 }, (_v, i) => {
          const on = grid !== undefined && i < grid.v
          return <rect key={i} class={cls(`wb-ch-square${on ? ' wb-ch-shade' : ''}`, on && grid.at === step && i >= prev)} data-shaded={on ? '' : undefined} x={190 + Math.floor(i / 10) * 26} y={16 + (i % 10) * 26} width="26" height="26" />
        })}
        <rect class="wb-ch-frame" x="190" y="16" width="260" height="260" />
        {noteText(height - 24)}
      </svg>
    )
  }

  // Dots. The layout comes from the whole lesson (the most blocks, the tallest and widest each one gets), so nothing moves.
  const all = lesson.steps.flatMap(s => (s.dots ? [s.dots] : []))
  const count = Math.max(0, ...all.map(d => d.blocks.length))
  const shape = Array.from({ length: count }, (_v, i) => {
    const bs = all.flatMap(d => (d.blocks[i] ? [d.blocks[i]] : []))
    const some = (f: (b: DotBlock) => boolean): boolean => bs.some(f)
    const cols = Math.max(...bs.map(b => b.cols))
    const inner = cols * P + (some(b => b.split !== undefined) ? SPLIT : 0)
    // A caption wider than its block pushes the blocks apart, so two captions never run together.
    const pad = Math.max(0, (Math.max(0, ...bs.map(b => (b.caption ?? '').length)) * 11.5 - inner) / 2)
    const left = (some(b => b.rowNumbers === true) ? 30 : 0) + pad
    return { cols, rows: Math.max(...bs.map(rowsOf)), left, inner, width: left + inner + pad + (some(b => b.rowEnds !== undefined) ? 52 : 0), counts: some(b => b.counts !== undefined), caption: some(b => b.caption !== undefined), outline: some(b => b.outline === true) }
  })
  const total = shape.reduce((w, s) => w + s.width, 0) + GAP * Math.max(0, count - 1)
  const xs: number[] = []
  shape.reduce((x, s, i) => { xs[i] = x; return x + s.width + GAP }, (WIDTH - total) / 2)
  const top = all.some(d => d.arrow) ? 62 : 24
  const tall = Math.max(0, ...shape.map(s => s.rows * P + (s.counts ? 28 : 0) + (s.caption ? 36 : 0) + (s.outline ? 10 : 0)))
  const height = top + tall + (hasNote ? 56 : 12) + 12
  const before = dots ? shown.slice(0, dots.at).reverse().find(s => s.dots)?.dots : undefined
  const now = dots !== undefined && dots.at === step
  return (
    <svg class="whiteboard wb-ch" viewBox={`0 0 ${WIDTH} ${height}`} role="img" aria-label={label}>
      <rect class="wb-surface" x="2" y="2" width={WIDTH - 4} height={height - 4} rx="14" />
      {dots?.v.blocks.map((b, bi) => {
        const s = shape[bi]
        const bx = xs[bi] + s.left
        const was = before?.blocks[bi]
        const cx = (i: number): number => bx + (i % b.cols) * P + P / 2 + (b.split !== undefined && i % b.cols >= b.split ? SPLIT : 0)
        const cy = (i: number): number => top + Math.floor(i / b.cols) * P + P / 2
        const under = top + s.rows * P + (s.counts ? 28 : 0) + (s.outline ? 10 : 0)
        return (
          <g key={bi} data-block={bi}>
            {b.frame && <path class="wb-ch-frame" data-frame d={`M ${bx} ${top} h ${5 * P} v ${2 * P} h ${-5 * P} z M ${bx} ${top + P} h ${5 * P} ${[1, 2, 3, 4].map(k => `M ${bx + k * P} ${top} v ${2 * P}`).join(' ')}`} />}
            {b.outline && <rect class="wb-ch-frame" data-outline x={bx - 8} y={top - 8} width={s.inner + 16} height={s.rows * P + 16} rx="10" />}
            {b.cells.map((k, i) => counter(k, cx(i), cy(i), cls('wb-ch-counter', now && was?.cells[i] !== k), `${bi}-${i}-${k}`))}
            {b.rowNumbers && Array.from({ length: rowsOf(b) }, (_v, r) => <text key={`n${r}`} class={cls('wb-ch-row', now && r >= (was ? rowsOf(was) : 0))} data-row-number x={xs[bi] + 12} y={top + r * P + 25} text-anchor="middle">{r + 1}</text>)}
            {b.rowEnds?.map((t, r) => <text key={`e${r}`} class={cls(`wb-ch-row${r === b.rowEnds!.length - 1 ? ' wb-ch-last' : ''}`, now && was?.rowEnds?.[r] !== t)} data-row-end x={bx + s.inner + 10} y={top + r * P + 25}>{t}</text>)}
            {b.counts?.map((t, i) => <text key={`c${i}`} class={cls('wb-ch-count', now && was?.counts?.[i] !== t)} data-count x={cx(i)} y={top + s.rows * P + 20} text-anchor="middle">{t}</text>)}
            {b.caption !== undefined && <text class={cls('wb-ch-caption', now && was?.caption !== b.caption)} data-caption x={bx + s.inner / 2} y={under + 27} text-anchor="middle">{b.caption}</text>}
          </g>
        )
      })}
      {dots?.v.arrow && (() => {
        const a = dots.v.arrow
        const mid = (i: number): number => xs[i] + shape[i].left + shape[i].inner / 2
        return (
          <g data-arrow>
            <path class={cls('wb-ch-arrow', now)} d={arc(mid(a.from), mid(a.to), top - 8, 17)} />
            <text class={cls('wb-ch-arrow-label', now)} x={(mid(a.from) + mid(a.to)) / 2} y={top - 31} text-anchor="middle">{a.label}</text>
          </g>
        )
      })()}
      {noteText(height - 26)}
    </svg>
  )
}
