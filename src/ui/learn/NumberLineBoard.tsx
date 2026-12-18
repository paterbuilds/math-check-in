import type { LineHop, LinePoint, NumberLineLesson } from '../../domain/learn'
import { num } from '../../domain/learn/numberline'
import { speakMath } from '../../domain/speakMath'

interface Props {
  lesson: NumberLineLesson
  /** Index of the step being shown; what every step up to it drew is on the board. */
  step: number
  /** False: marks appear at once, with no writing animation. */
  animate: boolean
}

const WIDTH = 640
const PAD = 46
const CELL = 34

/** An arrow hopping over the line from x1 to x2, rise high at its top, with its head at x2. */
function arc(x1: number, x2: number, y: number, rise: number): string {
  // The curve ends heading along (x2 - x1) / 2, 2 * rise; the head's two barbs lie either side of that direction.
  const angle = Math.atan2(2 * rise, (x2 - x1) / 2)
  const barb = (turn: number): string => `L ${(x2 - 11 * Math.cos(angle + turn)).toFixed(1)} ${(y - 11 * Math.sin(angle + turn)).toFixed(1)}`
  return `M ${x1.toFixed(1)} ${y} Q ${((x1 + x2) / 2).toFixed(1)} ${y - 2 * rise} ${x2.toFixed(1)} ${y} ${barb(0.5)} M ${x2.toFixed(1)} ${y} ${barb(-0.5)}`
}

/** What a screen reader hears: the problem, the line, the numbers marked on it and the note above it. */
function boardLabel(lesson: NumberLineLesson, points: LinePoint[], note: string | undefined): string {
  const marked = points.filter(p => p.label !== undefined).map(p => p.label)
  const text = `Whiteboard. ${lesson.title}${/[?.]$/.test(lesson.title) ? '' : '.'} A number line from ${num(lesson.min, lesson.decimals)} to ${num(lesson.max, lesson.decimals)}.`
    + (marked.length ? ` Marked: ${marked.join(', ')}.` : '') + (note ? ` ${note}.` : '')
  return speakMath(text.replace(/</g, 'is less than').replace(/>/g, 'is greater than'))
}

/**
 * A whiteboard with a number line: ticks, numbers under the longer ticks, and what the steps put on it (points, hops,
 * a halfway mark, a distance bracket, a note or lined-up numbers above). Colour is never the only cue: the answer
 * point is larger with a ring, hops have arrowheads and counts, 0 has a taller tick, a written-in 0 is bold.
 */
export function NumberLineBoard({ lesson, step, animate }: Props) {
  const hasStack = lesson.steps.some(s => s.stack)
  // A lesson with hops writes its numbers under the line, out of the hops' way.
  const below = lesson.steps.some(s => s.hops)
  // The board is as tall as the whole lesson needs from step 1, so nothing under it moves: room above the line for
  // hops or the halfway mark (or just a point's number), a note or the lined-up numbers over that, and room below.
  const has = (key: 'mark' | 'bracket' | 'note'): boolean => lesson.steps.some(s => s[key] !== undefined)
  const lineY = (below || has('mark') ? 104 : 62) + (has('note') ? 46 : 0) + (hasStack ? 124 : 0)
  const height = lineY + (has('bracket') ? 100 : below ? 86 : 56)
  // An open line is not to scale: every place the lesson uses gets the same room, in order.
  const stops = lesson.open ? [...new Set(lesson.steps.flatMap(s => [...(s.points ?? []).map(p => p.at), ...(s.hops ?? []).flatMap(h => [h.from, h.to])]))].sort((a, b) => a - b) : []
  const x = (v: number): number => (lesson.open
    ? PAD + 24 + (stops.findIndex(s => Math.abs(s - v) < 1e-9) / Math.max(1, stops.length - 1)) * (WIDTH - 2 * PAD - 48)
    : PAD + ((v - lesson.min) / (lesson.max - lesson.min)) * (WIDTH - 2 * PAD))
  const shown = lesson.steps.slice(0, step + 1)
  const last = <K extends 'mark' | 'bracket' | 'note' | 'stack'>(key: K) => {
    for (let i = shown.length - 1; i >= 0; i--) if (shown[i][key] !== undefined) return { v: shown[i][key]!, fresh: i === step && animate }
    return undefined
  }
  const points = new Map<number, { p: LinePoint; fresh: boolean }>()
  const hops: { h: LineHop; fresh: boolean }[] = []
  shown.forEach((s, si) => {
    for (const p of s.points ?? []) points.set(p.at, { p, fresh: si === step && animate })
    for (const h of s.hops ?? []) hops.push({ h, fresh: si === step && animate })
  })
  const [mark, bracket, note, stack] = [last('mark'), last('bracket'), last('note'), last('stack')]
  const cls = (base: string, fresh: boolean): string => `${base}${fresh ? ' wb-new' : ''}`
  const ticks = lesson.open ? -1 : Math.round((lesson.max - lesson.min) / lesson.tick)
  const stackX = (cols: number, i: number): number => WIDTH / 2 - ((cols - 1) * CELL) / 2 + i * CELL

  return (
    <svg
      class="whiteboard wb-nl" data-open={lesson.open ? '' : undefined} viewBox={`0 0 ${WIDTH} ${height}`} role="img"
      aria-label={boardLabel(lesson, [...points.values()].map(e => e.p), note?.v)}
    >
      <rect class="wb-surface" x="2" y="2" width={WIDTH - 4} height={height - 4} rx="14" />
      {note && <text class={cls('wb-nl-note', note.fresh)} data-note x={WIDTH / 2} y="40" text-anchor="middle">{note.v}</text>}
      {stack && (() => {
        const cols = Math.max(...stack.v.rows.map(r => r.length))
        return (
          <g data-stack>
            {stack.v.rows.map((r, ri) => r.map((c, ci) => (
              <text key={`${ri}-${ci}`} class={cls(`wb-nl-cell${c.fresh ? ' wb-nl-written' : ''}`, stack.fresh && c.fresh === true)} data-stack-row={ri} data-written={c.fresh ? '' : undefined} x={stackX(cols, ci)} y={62 + ri * 48} text-anchor="middle">{c.text}</text>
            )))}
            {stack.v.box !== undefined && <rect class={cls('wb-nl-box', stack.fresh)} data-box={stack.v.box} x={stackX(cols, stack.v.box) - 16} y="24" width="32" height={48 * stack.v.rows.length} rx="5" />}
            {stack.v.caption && <text class={cls('wb-nl-caption', stack.fresh)} data-caption x={stackX(cols, cols - 1) + 30} y={54 + 24 * (stack.v.rows.length - 1)}>{stack.v.caption}</text>}
          </g>
        )
      })()}
      <line class="wb-nl-axis" x1="14" y1={lineY} x2={WIDTH - 14} y2={lineY} />
      <path class="wb-nl-end" d={`M 6 ${lineY} l 13 -8 v 16 z M ${WIDTH - 6} ${lineY} l -13 -8 v 16 z`} />
      {Array.from({ length: ticks + 1 }, (_v, i) => {
        const v = lesson.min + i * lesson.tick
        const big = i % lesson.labelEvery === 0
        const zero = lesson.min < 0 && Math.abs(v) < 1e-9
        const half = zero ? 16 : big ? 12 : 7
        return (
          <g key={i}>
            <line class={`wb-nl-tick${zero ? ' wb-nl-zero' : ''}`} x1={x(v)} y1={lineY - half} x2={x(v)} y2={lineY + half} />
            {big && <text class={`wb-nl-label${zero ? ' wb-nl-zero' : ''}`} data-tick-label x={x(v)} y={lineY + 38} text-anchor="middle">{num(v, lesson.decimals)}</text>}
          </g>
        )
      })}
      {mark && (
        <g data-mark={mark.v.at}>
          <line class={cls('wb-nl-dash', mark.fresh)} x1={x(mark.v.at)} y1={lineY - 66} x2={x(mark.v.at)} y2={lineY + 16} />
          <text class={cls('wb-nl-word', mark.fresh)} x={x(mark.v.at)} y={lineY - 74} text-anchor="middle">{mark.v.label}</text>
        </g>
      )}
      {hops.map(({ h, fresh }, i) => {
        const [x1, x2] = [x(h.from), x(h.to)]
        const rise = Math.max(24, Math.min(44, Math.abs(x2 - x1) * 0.4))
        return (
          <g key={`h${i}`}>
            <path class={cls('wb-nl-hop', fresh)} data-hop={i + 1} d={arc(x1, x2, lineY - 13, rise)} />
            {h.label !== undefined && <text class={cls('wb-nl-hop-label', fresh)} x={(x1 + x2) / 2} y={lineY - 21 - rise} text-anchor="middle">{h.label}</text>}
          </g>
        )
      })}
      {bracket && (
        <g data-bracket>
          <path class={cls('wb-nl-bracket', bracket.fresh)} d={`M ${x(bracket.v.from)} ${lineY + 48} v 10 H ${x(bracket.v.to)} v -10`} />
          <text class={cls('wb-nl-word wb-nl-strong', bracket.fresh)} x={(x(bracket.v.from) + x(bracket.v.to)) / 2} y={lineY + 84} text-anchor="middle">{bracket.v.label}</text>
        </g>
      )}
      {[...points.values()].map(({ p, fresh }) => (
        <g key={`p${p.at}`} data-point={p.at} data-answer={p.answer ? '' : undefined}>
          {p.answer && <circle class={cls('wb-nl-ring', fresh)} cx={x(p.at)} cy={lineY} r="14" />}
          <circle class={cls(`wb-nl-dot${p.answer ? ' wb-nl-answer' : ''}`, fresh)} cx={x(p.at)} cy={lineY} r={p.answer ? 9 : 7} />
          {p.label !== undefined && <text class={cls(`wb-nl-num${p.answer ? ' wb-nl-answer' : ''}`, fresh)} x={x(p.at)} y={below ? lineY + 68 : lineY - 24} text-anchor="middle">{p.label}</text>}
        </g>
      ))}
    </svg>
  )
}
