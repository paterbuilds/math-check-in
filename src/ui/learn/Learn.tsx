import { useEffect, useState } from 'preact/hooks'
import { lessonFor } from '../../domain/learn'
import { GRAPH } from '../../domain/engine/analysis'
import type { StudentSettings } from '../../domain/types'
import { speakMath } from '../../domain/speakMath'
import { speak } from '../speech'
import { ChartBoard } from './ChartBoard'
import { DivisionBoard } from './DivisionBoard'
import { FigureBoard } from './FigureBoard'
import { LinesBoard } from './LinesBoard'
import { NumberLineBoard } from './NumberLineBoard'
import { Whiteboard } from './Whiteboard'

interface Props {
  skillId: string
  settings: StudentSettings
  /** The back button's words: "Back to skill" on the teacher's skill page, "Back to my progress" for the student. */
  backLabel?: string
  onBack: () => void
}

/**
 * Learn: a worked example for one skill, written out on a whiteboard one step at a time. Opened from the skill page
 * in teacher mode, for the teacher and student to go through together, or by the student from My progress. Nothing here is saved or scored.
 */
export function Learn({ skillId, settings, backLabel = 'Back to skill', onBack }: Props) {
  const [example, setExample] = useState(0)
  const [step, setStep] = useState(0)
  const [speechOff, setSpeechOff] = useState(false)
  const lesson = lessonFor(skillId, example)
  const say = lesson?.steps[step].say ?? ''
  // Decimal and money steps are read through speakMath, so 12.75 is "12 point 7 5" and $6.35 is dollars and cents.
  // Lines of working and number lines always are: they hold signs, powers and decimals.
  const spoken = lesson !== null && (lesson.board === 'lines' || lesson.board === 'numberline' || lesson.board === 'chart' || lesson.board === 'figure' || lesson.decimals !== undefined)
  const readAloud = (text: string): void => { void speak(spoken ? speakMath(text) : text).then(r => { if (r === 'unavailable') setSpeechOff(true) }) }

  useEffect(() => {
    if (settings.readAloud === 'auto' && say) readAloud(say)
  }, [example, step])

  if (!lesson) return null
  const last = lesson.steps.length - 1
  const another = (): void => { setExample(e => e + 1); setStep(0) }

  return (
    <div class="learn">
      <button type="button" class="secondary" onClick={onBack}>{backLabel}</button>
      <h2>Learn: {GRAPH.get(skillId).name}</h2>
      <p class="learn-title">{lesson.title}</p>
      {lesson.board === 'division'
        ? <DivisionBoard lesson={lesson} step={step} animate={!settings.reducedMotion} />
        : lesson.board === 'lines'
          ? <LinesBoard lesson={lesson} step={step} animate={!settings.reducedMotion} />
          : lesson.board === 'numberline'
            ? <NumberLineBoard lesson={lesson} step={step} animate={!settings.reducedMotion} />
            : lesson.board === 'chart'
              ? <ChartBoard lesson={lesson} step={step} animate={!settings.reducedMotion} />
              : lesson.board === 'figure'
                ? <FigureBoard lesson={lesson} step={step} animate={!settings.reducedMotion} />
                : <Whiteboard lesson={lesson} step={step} animate={!settings.reducedMotion} />}
      <p class="learn-say" role="status" data-say>{say}</p>
      <p class="quiet">Step {step + 1} of {lesson.steps.length}</p>
      <div class="row">
        <button type="button" class="secondary" disabled={step === 0} onClick={() => setStep(s => s - 1)}>Back a step</button>
        {step < last
          ? <button type="button" class="primary big" onClick={() => setStep(s => s + 1)}>Next step</button>
          : <button type="button" class="primary big" onClick={another}>Another example</button>}
        {settings.readAloud !== 'off' && <button type="button" class="tool" onClick={() => readAloud(say)}>Read aloud</button>}
        {step > 0 && <button type="button" class="tool" onClick={() => setStep(0)}>Start over</button>}
      </div>
      {speechOff && <p class="quiet" role="status">Read aloud isn’t available on this device.</p>}
    </div>
  )
}
