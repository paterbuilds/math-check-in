import { useEffect, useRef, useState } from 'preact/hooks'
import { SPEECH_FORMATS } from '../../domain/engine/analysis'
import { SKILLS, STRANDS } from '../../domain/skillmap'
import type { Item, StrandId, StudentSettings } from '../../domain/types'
import { Block, strandColor } from '../blocks/Block'
import { AnswerInputs, picksLines } from './AnswerInputs'
import { Calculator } from './Calculator'
import { FormulaSheet } from './FormulaSheet'
import { MathText } from './MathText'
import { Visual } from './Visual'

/** What the speaker reads. writtenToSpoken: the prompt without the digits, then the choices (Ruling R7). */
export function spokenText(item: Item): string {
  if (item.format !== 'writtenToSpoken') return item.speak
  return [item.speak, ...(item.choices ?? []).map((c, i) => `Choice ${i + 1}: ${c.label}.`)].join(' ')
}

/** The tool panels a question can open, and the class of each panel's root (to tell where focus is). */
type Panel = 'calc' | 'sheet'
const PANEL_CLASS: Record<Panel, string> = { calc: '.calculator', sheet: '.formula-sheet' }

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
  /** The open tool panels, oldest first. Opening or closing one records nothing. */
  const [open, setOpen] = useState<Panel[]>([])
  const calcOpen = open.includes('calc')
  const sheetOpen = open.includes('sheet')
  const toggle = (p: Panel): void => setOpen(o => (o.includes(p) ? o.filter(x => x !== p) : [...o, p]))
  const buttons = { calc: useRef<HTMLButtonElement>(null), sheet: useRef<HTMLButtonElement>(null) }
  /** Ruling G31: the sheet, closing, always gives focus back to its button (without scrolling the question). */
  const closeSheet = (): void => {
    setOpen(o => o.filter(x => x !== 'sheet'))
    buttons.sheet.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (settings.readAloud === 'auto' && !preview) onSpeak(spokenText(item))
    setOpen([])
  }, [item.id])

  /**
   * Ruling G9: one Escape closes exactly one panel. Focus inside a panel closes that panel and goes back to its button;
   * otherwise the most recently opened panel closes and focus stays where it is — except the sheet, whose closing always
   * gives focus back to its button (Ruling G31).
   */
  // The listener reads the panels open now (a ref set on every render), not the list from when it was added: a second
  // Escape pressed before effects re-run must not act on a panel that already closed (Task G9 fix round 1).
  const openNow = useRef(open)
  openNow.current = open
  useEffect(() => {
    if (open.length === 0) return
    const onKey = (e: KeyboardEvent): void => {
      const open = openNow.current
      if (e.key !== 'Escape' || open.length === 0) return
      const focused = document.activeElement
      const inside = (Object.keys(PANEL_CLASS) as Panel[]).find(p => open.includes(p) && focused?.closest(PANEL_CLASS[p]))
      const target = inside ?? open[open.length - 1]
      if (target === 'sheet') return closeSheet()
      setOpen(o => o.filter(x => x !== target))
      if (inside) buttons[inside].current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <main class={`question${sheetOpen ? ' sheet-open' : ''}`} data-item-id={item.id} data-busy={busy ? 'true' : 'false'}>
      <header class="q-top">
        <Block strand={strand.id} label={strand.name} small />
        <div class="q-tools">
          {showSpeaker && <button type="button" class="tool" onClick={() => onSpeak(spokenText(item))}>Read aloud</button>}
          {skill?.calculator && <button ref={buttons.calc} type="button" class="tool" aria-expanded={calcOpen} onClick={() => toggle('calc')}>Calculator</button>}
          {skill?.formulaSheet && <button ref={buttons.sheet} type="button" class="tool" aria-expanded={sheetOpen} onClick={() => toggle('sheet')}>Formula sheet</button>}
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
      {/* Ruling G31: after the question in the page, drawn fixed over the bottom of the screen, so nothing above moves. */}
      {sheetOpen && <FormulaSheet onSpeak={showSpeaker ? onSpeak : undefined} onClose={closeSheet} />}
      {!preview && (
        <footer class="q-bottom">
          <button type="button" class="secondary" disabled={busy} onClick={() => onAnswer(null)}>I don’t know this yet</button>
          <button type="button" class="secondary" disabled={busy} onClick={onStop}>Stop for today</button>
        </footer>
      )}
    </main>
  )
}
