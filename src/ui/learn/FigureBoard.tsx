import type { FigureLesson } from '../../domain/learn'
import { Visual } from '../student/Visual'
import { LinesBoard } from './LinesBoard'

/** Pictures too wide to sit beside the lines: they wrap above them. */
const WIDE: string[] = ['ruler', 'money', 'barGraph', 'lineGraph', 'pieChart', 'dotPlot']

interface Props {
  lesson: FigureLesson
  /** Index of the step being shown. */
  step: number
  /** False: the picture and the lines appear at once, with no animation. */
  animate: boolean
}

/**
 * The question's own picture (a clock, money, a ruler, a dial) beside lines of working. The picture is the one the
 * question draws, so it looks the same here as in the check-in; the newest one up to this step is shown. A wide
 * picture (a ruler, money, a graph, a pie or a dot plot) wraps above the lines. The lines are the lines board, so they work the same way.
 */
export function FigureBoard({ lesson, step, animate }: Props) {
  const at = lesson.steps.reduce((found, s, si) => (si <= step && s.figure ? si : found), -1)
  const figure = at < 0 ? undefined : lesson.steps[at].figure
  const wide = lesson.steps.some(s => s.figure !== undefined && WIDE.includes(s.figure.kind))
  return (
    <div class={`wb-figure-board${wide ? ' wb-figure-wide' : ''}`}>
      {figure && (
        <div class={`wb-figure${at === step && animate ? ' wb-new' : ''}`} data-figure={figure.kind}>
          <Visual v={figure} />
        </div>
      )}
      <LinesBoard lesson={{ board: 'lines', skillId: lesson.skillId, title: lesson.title, steps: lesson.steps }} step={step} animate={animate} />
    </div>
  )
}
