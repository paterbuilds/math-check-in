import type { Hops, LinesLesson, LinesStep, Span } from '../../domain/learn'
import { lineText } from '../../domain/learn/lines'
import { speakMath } from '../../domain/speakMath'
import { hop } from './DivisionBoard'

interface Props {
  lesson: LinesLesson
  /** Index of the step being shown; lines from every step up to it are on the board. */
  step: number
  /** False: a line appears at once, with no writing animation. */
  animate: boolean
}

/** Height of one line of working, in em of the board's text. */
const LINE_EM = 1.7

/** The hops row is a drawing, in SVG units; 56 units are 1 em of the board's text, so its digits match the lines. */
const UNIT = 56
const CELL = 46
const PAD = 24
const BASE_Y = 58
const HOPS_HEIGHT = 112

/** What a screen reader hears for the board: the problem and the newest line of working. */
function boardLabel(lesson: LinesLesson, rows: LinesStep[]): string {
  const last = rows.length > 1 ? rows[rows.length - 1] : undefined
  const n = last?.hops ? Math.abs(last.hops.to - last.hops.from) : 0
  const working = last?.line ? lineText(last.line) : last?.hops ? `the point hops ${n} ${n === 1 ? 'place' : 'places'} to the ${last.hops.to > last.hops.from ? 'right' : 'left'}` : ''
  return speakMath(`Whiteboard. ${lesson.title}.${working ? ` Working so far: ${working}.` : ''}`)
}

/** One span: its text, with a power small and raised. A just-worked-out span is bold as well as coloured. */
function drawSpan(s: Span, key: number) {
  return (
    <span key={key} class={s.fresh ? 'wb-fresh' : undefined}>
      {s.text}{s.sup !== undefined && <sup>{s.sup.replace('-', '−')}</sup>}
    </span>
  )
}

/**
 * A row of digits with the point moving: the old point with a line through it, an arrow for each hop with its count
 * under it, and the new point. Colour is never the only cue: the old point is crossed out, the hops are counted and
 * the 0s written in are bold.
 */
function HopsRow({ hops, fresh }: { hops: Hops; fresh: boolean }) {
  const width = PAD * 2 + CELL * hops.digits.length
  const x = (pos: number): number => PAD + CELL * pos
  const dir = hops.to > hops.from ? 1 : -1
  const count = Math.abs(hops.to - hops.from)
  const cy = BASE_Y - 3
  let order = 0
  const cls = (base: string): string => `${base}${fresh ? ' wb-new' : ''}`
  const delay = (): { animationDelay: string } | undefined => (fresh ? { animationDelay: `${order++ * 220}ms` } : undefined)
  return (
    <svg class="wb-hops" viewBox={`0 0 ${width} ${HOPS_HEIGHT}`} data-hops={count} style={{ height: `${(HOPS_HEIGHT / UNIT).toFixed(2)}em` }}>
      {[...hops.digits].map((d, i) => {
        const zero = hops.zeros !== undefined && i >= hops.zeros[0] && i <= hops.zeros[1]
        return (<text key={`d${i}`} class={cls(`wb-mark ${zero ? 'wb-sum wb-zero' : 'wb-given'}`)} data-digit={i} data-zero={zero ? '' : undefined} x={x(i) + CELL / 2} y={BASE_Y} text-anchor="middle" style={delay()}>{d}</text>)
      })}
      <circle class={cls('wb-point wb-given')} data-point="old" cx={x(hops.from)} cy={cy} r="5" style={delay()} />
      <line class={cls('wb-strike')} data-strike="point" x1={x(hops.from) - 13} y1={cy + 15} x2={x(hops.from) + 13} y2={cy - 21} style={delay()} />
      {Array.from({ length: count }, (_v, j) => {
        const [x1, x2] = [x(hops.from + dir * j), x(hops.from + dir * (j + 1))]
        const style = delay()
        return (
          <g key={`h${j}`}>
            <path class={cls('wb-strike wb-hop')} data-hop={j + 1} d={hop(x1, x2, cy + 13)} style={style} />
            <text class={cls('wb-hop-count')} x={(x1 + x2) / 2} y={BASE_Y + 46} text-anchor="middle" style={style}>{j + 1}</text>
          </g>
        )
      })}
      <circle class={cls('wb-point wb-sum')} data-point="new" cx={x(hops.to)} cy={cy} r="7" style={delay()} />
    </svg>
  )
}

/**
 * A whiteboard that writes working one line per step, each line under the last and starting with "=". The part a
 * step works on is underlined in the line above; the number it makes is bold in the new line. It is text, not a
 * drawing, so a long line wraps and the text follows the student's text size.
 */
export function LinesBoard({ lesson, step, animate }: Props) {
  const all = lesson.steps.map((s, si) => ({ s, si })).filter(r => r.s.line || r.s.hops)
  const tall = all.reduce((sum, r) => sum + (r.s.hops ? HOPS_HEIGHT / UNIT : LINE_EM), 0)
  const rows = all.filter(r => r.si <= step)
  return (
    <div
      class="whiteboard wb-lines" role="img" aria-label={boardLabel(lesson, rows.map(r => r.s))}
      // As tall as the whole lesson from step 1, so the step text under it does not move.
      style={{ minHeight: `calc(${tall.toFixed(1)}em + 1.6rem)` }}
    >
      {rows.map(({ s, si }, k) => {
        if (s.hops) {
          return (
            <div key={si} class="wb-line" data-line={k}>
              <span class="wb-eq" />
              <HopsRow hops={s.hops} fresh={si === step && animate} />
            </div>
          )
        }
        const line = s.line!
        // The step that writes the next line says which part of this one it worked on.
        const under = rows.slice(k + 1).find(r => r.s.line)?.s.under
        return (
          <div key={si} class={`wb-line${si === step && animate ? ' wb-new' : ''}`} data-line={k}>
            <span class="wb-eq">{k > 0 && !s.note ? '=' : ''}</span>
            <span class="wb-expr">
              {under === undefined ? line.map(drawSpan) : [
                ...line.slice(0, under[0]).map(drawSpan),
                <span key="under" class="wb-under" data-under>{line.slice(under[0], under[1] + 1).map(drawSpan)}</span>,
                ...line.slice(under[1] + 1).map((p, i) => drawSpan(p, under[1] + 1 + i)),
              ]}
            </span>
          </div>
        )
      })}
    </div>
  )
}
