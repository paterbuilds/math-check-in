import { useEffect, useState } from 'preact/hooks'
import { SPEECH_FORMATS } from '../../domain/engine/analysis'
import { SKILLS, STRANDS } from '../../domain/skillmap'
import type { Item, StrandId, StudentSettings } from '../../domain/types'
import { Block, strandColor } from '../blocks/Block'
import { AnswerInputs, picksLines } from './AnswerInputs'
import { MathText } from './MathText'
import { Visual } from './Visual'

/** What the speaker reads. writtenToSpoken: the prompt without the digits, then the choices (Ruling R7). */
export function spokenText(item: Item): string {
  if (item.format !== 'writtenToSpoken') return item.speak
  return [item.speak, ...(item.choices ?? []).map((c, i) => `Choice ${i + 1}: ${c.label}.`)].join(' ')
}

interface Props {
  item: Item
  settings: StudentSettings
  busy: boolean
  /** Strands of the blocks built this session, oldest first. */
  tower: StrandId[]
  speechUnavailable: boolean
  saveError: boolean
  onSpeak: (text: string) => void
  onAnswer: (given: string | null) => void
  onStop: () => void
  /** Teacher preview: no auto-read, no stop or "don't know" buttons. The caller keeps the answer out of the student's data. */
  preview?: boolean
}

export function Question({ item, settings, busy, tower, speechUnavailable, saveError, onSpeak, onAnswer, onStop, preview = false }: Props) {
  const skill = SKILLS.find(s => s.id === item.skillId)
  const strand = STRANDS.find(s => s.id === skill?.strand) ?? STRANDS[0]
  const showSpeaker = settings.readAloud !== 'off' || SPEECH_FORMATS.includes(item.format)
  const [calcOpen, setCalcOpen] = useState(false)

  useEffect(() => {
    if (settings.readAloud === 'auto' && !preview) onSpeak(spokenText(item))
    setCalcOpen(false)
  }, [item.id])

  return (
    <main class="question" data-item-id={item.id} data-busy={busy ? 'true' : 'false'}>
      <header class="q-top">
        <Block strand={strand.id} label={strand.name} small />
        <div class="q-tools">
          {showSpeaker && <button type="button" class="tool" onClick={() => onSpeak(spokenText(item))}>Read aloud</button>}
          {skill?.calculator && <button type="button" class="tool" aria-expanded={calcOpen} onClick={() => setCalcOpen(o => !o)}>Calculator</button>}
        </div>
        <div class="tower" aria-label={`${tower.length} blocks built`} role="img">
          {tower.map((s, i) => (
            <span key={i} class={`tower-block${i === tower.length - 1 && !settings.reducedMotion ? ' snap' : ''}`} style={{ background: strandColor(s) }} />
          ))}
        </div>
      </header>
      {speechUnavailable && <p class="quiet" role="status">Read aloud isn’t available on this device.</p>}
      {calcOpen && <Calculator />}
      <h1 class="prompt" data-prompt><MathText text={item.prompt} /></h1>
      {item.visual && !picksLines(item) && <Visual v={item.visual} />}
      <AnswerInputs item={item} disabled={busy} onAnswer={onAnswer} />
      {saveError && <p class="quiet" role="alert">That answer didn’t save. Please answer again.</p>}
      {!preview && (
        <footer class="q-bottom">
          <button type="button" class="secondary" disabled={busy} onClick={() => onAnswer(null)}>I don’t know this yet</button>
          <button type="button" class="secondary" disabled={busy} onClick={onStop}>Stop for today</button>
        </footer>
      )}
    </main>
  )
}

const OPS: Record<string, (a: number, b: number) => number> = { '+': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => a / b }

/** A plain four-function calculator, shown only for skills where the GED allows one. */
function Calculator() {
  const [shown, setShown] = useState('0')
  const [acc, setAcc] = useState<{ v: number; op: string } | null>(null)
  const [fresh, setFresh] = useState(true)
  const digit = (d: string): void => { setShown(s => (fresh || s === '0' ? d : s + d)); setFresh(false) }
  const apply = (): number => (acc ? OPS[acc.op](acc.v, Number(shown)) : Number(shown))
  const op = (o: string): void => { setAcc({ v: apply(), op: o }); setShown(String(apply())); setFresh(true) }
  const equals = (): void => { setShown(String(Number(apply().toFixed(8)))); setAcc(null); setFresh(true) }
  return (
    <div class="calculator" aria-label="Calculator">
      <output class="calc-display">{shown}</output>
      <div class="calc-keys">
        {['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '=', '+'].map(k => (
          <button key={k} type="button" onClick={() => (k === '=' ? equals() : k in OPS ? op(k) : digit(k))}>{k}</button>
        ))}
        <button type="button" class="calc-clear" onClick={() => { setShown('0'); setAcc(null); setFresh(true) }}>Clear</button>
      </div>
    </div>
  )
}
