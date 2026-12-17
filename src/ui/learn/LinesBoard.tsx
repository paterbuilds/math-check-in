import type { LinesLesson, LinesStep, Span } from '../../domain/learn'
import { lineText } from '../../domain/learn/lines'
import { speakMath } from '../../domain/speakMath'

interface Props {
  lesson: LinesLesson
  /** Index of the step being shown; lines from every step up to it are on the board. */
  step: number
  /** False: a line appears at once, with no writing animation. */
  animate: boolean
}

/** Height of one line of working, in em of the board's text. */
const LINE_EM = 1.7

/** What a screen reader hears for the board: the problem and the newest line of working. */
function boardLabel(lesson: LinesLesson, rows: LinesStep[]): string {
  const last = rows.length > 1 ? rows[rows.length - 1] : undefined
  return speakMath(`Whiteboard. ${lesson.title}.${last?.line ? ` Working so far: ${lineText(last.line)}.` : ''}`)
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
 * A whiteboard that writes working one line per step, each line under the last and starting with "=". The part a
 * step works on is underlined in the line above; the number it makes is bold in the new line. It is text, not a
 * drawing, so a long line wraps and the text follows the student's text size.
 */
export function LinesBoard({ lesson, step, animate }: Props) {
  const all = lesson.steps.map((s, si) => ({ s, si })).filter(r => r.s.line)
  const rows = all.filter(r => r.si <= step)
  return (
    <div
      class="whiteboard wb-lines" role="img" aria-label={boardLabel(lesson, rows.map(r => r.s))}
      // As tall as the whole lesson from step 1, so the step text under it does not move.
      style={{ minHeight: `calc(${(all.length * LINE_EM).toFixed(1)}em + 1.6rem)` }}
    >
      {rows.map(({ s, si }, k) => {
        const line = s.line!
        // The step that writes the next line says which part of this one it worked on.
        const under = rows[k + 1]?.s.under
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
