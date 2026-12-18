import type { FracBar, Hops, LinesLesson, LinesStep, Span } from '../../domain/learn'
import { lineText, spanText } from '../../domain/learn/lines'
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
/** A line holding a fraction is taller: a number over a number. */
const TALL_EM = 3

/** A bar picture is a drawing, in SVG units; BAR_W units are BAR_EM em of the board's text. */
const BAR_W = 480
const BAR_H = 56
const BAR_OVER = 36
const BAR_EM = 11
/** A narrow bar: several of them sit side by side in one row (the wholes of a mixed number). */
const NARROW_W = 170
const barWidth = (b: FracBar): number => (b.narrow ? NARROW_W : BAR_W)
const barHeight = (b: FracBar): number => BAR_H + 8 + (b.over === undefined ? 0 : BAR_OVER)
/** Room one bar takes, in em: its drawing, or the fraction written beside it when that is taller. */
const barEm = (b: FracBar): number => Math.max((barHeight(b) / (BAR_W + 8)) * BAR_EM, b.label?.num === undefined ? 0 : 2.4) + 0.3
/** Room a whole bar picture takes: wide bars one under the other, then the narrow ones in a row. */
const barsEm = (bars: FracBar[]): number =>
  bars.filter(b => !b.narrow).reduce((sum, b) => sum + barEm(b), 0) + Math.max(0, ...bars.filter(b => b.narrow).map(barEm))
const isTall = (line: Span[]): boolean => line.some(s => s.num !== undefined)

/** The hops row is a drawing, in SVG units; 56 units are 1 em of the board's text, so its digits match the lines. */
const UNIT = 56
const CELL = 60
const PAD = 18
const BASE_Y = 58
const HOPS_HEIGHT = 112

/** What a screen reader hears for the board: the problem and the newest line of working. */
function boardLabel(lesson: LinesLesson, rows: LinesStep[], bars: FracBar[] | undefined): string {
  // The first line is the problem itself, unless the lesson opens with a picture and writes its first line later.
  const opens = lesson.steps[0].line || lesson.steps[0].hops ? 1 : 0
  const last = rows.length > opens ? rows[rows.length - 1] : undefined
  const n = last?.hops ? Math.abs(last.hops.to - last.hops.from) : 0
  const working = last?.line ? lineText(last.line) : last?.hops ? `the point hops ${n} ${n === 1 ? 'place' : 'places'} to the ${last.hops.to > last.hops.from ? 'right' : 'left'}` : ''
  const picture = (bars ?? []).map(barWords).join(' ')
  return speakMath(`Whiteboard. ${lesson.title}.${picture ? ` ${picture}` : ''}${working ? ` Working so far: ${working}.` : ''}`)
}

/** A bar in words, for a screen reader. */
function barWords(b: FracBar): string {
  const label = b.label ? ` for ${spanText(b.label)}` : ''
  const over = b.over === undefined ? '' : ` standing for ${b.over}`
  const striped = b.striped ? `, ${b.striped} more striped` : ''
  const crossed = b.crossed ? `, ${b.crossed} of them crossed out` : ''
  return `A bar${label}${over} cut into ${b.parts} equal parts, ${b.shaded} shaded${striped}${crossed}.`
}

/** One span: its text, with a power small and raised. A just-worked-out span is bold as well as coloured. */
function drawSpan(s: Span, key: number) {
  if (s.num !== undefined && s.den !== undefined) {
    return (
      <span key={key} class={`wb-mixed${s.fresh ? ' wb-fresh' : ''}`} data-frac={`${s.num}/${s.den}`}>
        {s.text}<span class="wb-frac"><span class="wb-frac-num">{s.num}</span><span class="wb-frac-den">{s.den}</span></span>
      </span>
    )
  }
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
 * A bar cut into equal parts. Shaded parts are filled solid, parts being added are striped and parts being taken away
 * have a cross over them, so pattern and shape tell them apart as well as colour.
 */
function Bar({ bar }: { bar: FracBar }) {
  const top = bar.over === undefined ? 4 : BAR_OVER
  const width = barWidth(bar)
  const w = width / bar.parts
  const x = (i: number): number => 4 + i * w
  // A number too wide for its part is written smaller.
  const size = (text: string): { fontSize: string } | undefined => (text.length * 16 + 8 > w ? { fontSize: `${Math.max(12, Math.floor((w - 8) / (0.62 * text.length)))}px` } : undefined)
  const striped = bar.striped ?? 0
  return (
    <div class={`wb-bar-row${bar.narrow ? ' wb-bar-narrow' : ''}`}>
      <svg class="wb-bar" viewBox={`0 0 ${width + 8} ${barHeight(bar)}`} data-bar={bar.parts} style={{ width: `${((BAR_EM * (width + 8)) / (BAR_W + 8)).toFixed(2)}em` }}>
        {bar.over !== undefined && (
          <g>
            <path class="wb-bar-over" d={`M4 ${top - 6} v-10 h${width} v10`} />
            <rect class="wb-bar-over-bg" x={width / 2 + 4 - 9 * bar.over.length - 8} y="0" width={18 * bar.over.length + 16} height="30" />
            <text class="wb-bar-num" data-over x={width / 2 + 4} y="25" text-anchor="middle">{bar.over}</text>
          </g>
        )}
        {Array.from({ length: bar.parts }, (_v, i) => {
          const kind = i < bar.shaded ? 'shaded' : i < bar.shaded + striped ? 'striped' : 'empty'
          const crossed = kind === 'shaded' && i >= bar.shaded - (bar.crossed ?? 0)
          const cell = bar.cells?.[i]
          return (
            <g key={i}>
              <rect class={`wb-bar-part${kind === 'shaded' ? ' wb-bar-shaded' : ''}`} data-part={crossed ? 'crossed' : kind} x={x(i)} y={top} width={w} height={BAR_H} />
              {kind === 'striped' && <path class="wb-bar-stripe" d={[0.25, 0.5, 0.75].map(f => `M${x(i) + w * f - 9} ${top + BAR_H - 5} L${x(i) + w * f + 9} ${top + 5}`).join(' ')} />}
              {crossed && <path class="wb-bar-cross" d={`M${x(i) + w / 2 - 14} ${top + 12} l28 32 M${x(i) + w / 2 + 14} ${top + 12} l-28 32`} />}
              {cell !== undefined && <text class={`wb-bar-num${kind === 'shaded' ? ' wb-bar-on' : ''}`} x={x(i) + w / 2} y={top + BAR_H / 2 + 9} text-anchor="middle" style={size(cell)}>{cell}</text>}
            </g>
          )
        })}
        <rect class="wb-bar-frame" x="4" y={top} width={width} height={BAR_H} />
      </svg>
      {bar.label && <span class="wb-bar-label">{drawSpan(bar.label, 0)}</span>}
    </div>
  )
}

/**
 * A whiteboard that writes working one line per step, each line under the last and starting with "=". The part a
 * step works on is underlined in the line above; the number it makes is bold in the new line. It is text, not a
 * drawing, so a long line wraps and the text follows the student's text size.
 */
export function LinesBoard({ lesson, step, animate }: Props) {
  const all = lesson.steps.map((s, si) => ({ s, si })).filter(r => r.s.line || r.s.hops)
  // Room for the tallest bar picture any step draws, so the lines under it do not move when it changes.
  const barsTall = Math.max(0, ...lesson.steps.map(s => (s.bars ? barsEm(s.bars) : 0)))
  const tall = (barsTall > 0 ? barsTall + 0.2 : 0) + all.reduce((sum, r) => sum + (r.s.hops ? HOPS_HEIGHT / UNIT : isTall(r.s.line!) ? TALL_EM : LINE_EM), 0)
  const rows = all.filter(r => r.si <= step)
  // The newest bar picture up to this step takes the place of the one before.
  const barStep = lesson.steps.reduce((found, s, si) => (si <= step && s.bars ? si : found), -1)
  const bars = barStep < 0 ? undefined : lesson.steps[barStep].bars
  return (
    <div
      class="whiteboard wb-lines" role="img" aria-label={boardLabel(lesson, rows.map(r => r.s), bars)}
      // As tall as the whole lesson from step 1, so the step text under it does not move.
      // A board with fractions or bars also counts its own border, so its last line does not nudge the step text.
      style={{ minHeight: `calc(${tall.toFixed(1)}em + 1.6rem${barsTall > 0 || all.some(r => r.s.line && isTall(r.s.line)) ? ' + 6px' : ''})` }}
    >
      {barsTall > 0 && (
        <div class={`wb-bars${barStep === step && animate ? ' wb-new' : ''}`} style={{ minHeight: `${barsTall.toFixed(2)}em` }}>
          {(bars ?? []).map((b, i) => <Bar key={i} bar={b} />)}
        </div>
      )}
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
          <div key={si} class={`wb-line${isTall(line) ? ' wb-tall' : ''}${si === step && animate ? ' wb-new' : ''}`} data-line={k}>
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
