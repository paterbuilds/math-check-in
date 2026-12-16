import { useRef } from 'preact/hooks'
import { GED_FORMULA_SHEET } from '../../domain/formulaSheet'
import type { SheetLine, SheetSection } from '../../domain/formulaSheet'
import { MathText } from './MathText'

const SECTIONS: SheetSection[] = ['Area', 'Perimeter', 'Surface area and volume', 'Pythagorean theorem']
/** Headings as the sheet prints them ("Area of a:"). */
const heading = (s: SheetSection): string => (s === 'Pythagorean theorem' ? s : `${s} of a:`)

interface Props {
  /** Speaks a line's words; absent when read aloud is off, so the lines have no speaker. */
  onSpeak?: (text: string) => void
  /** Closes the sheet (Question puts focus back on the Formula sheet button). */
  onClose: () => void
}

/** A small speaker drawn in currentColor (the button's name says what it does). */
const SpeakerIcon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
    <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
  </svg>
)

/**
 * What a line's speaker reads, for its name (Task G9: 25 buttons named only "Read aloud" could not be told apart in a
 * screen reader's list of buttons): the words before "equals" ("area of a trapezoid"), or the note's or theorem's name.
 */
export const speakerName = (line: SheetLine): string =>
  `Read aloud: ${line.section === 'Pythagorean theorem' ? 'Pythagorean theorem' : line.shape === '' ? 'what p and capital B mean' : line.speak.split(' equals')[0]}`

/**
 * The geometry part of the GED formula sheet (design §8.1, Ruling F5), opened from the Formula sheet button the way the
 * calculator opens. Each formula is drawn by MathText (stacked fractions, superscripts) and hidden from screen readers,
 * which hear the line’s plain words instead; each line has a speaker. Question opens and closes it (Escape: Ruling G9);
 * opening it records nothing. Ruling G31: it opens as a panel fixed to the bottom of the screen, over the page, so the
 * question never moves; its lines scroll inside a focusable body (keyboard-scrollable with no speakers), which takes
 * focus when the sheet opens; a Close formula sheet button closes it.
 */
export function FormulaSheet({ onSpeak, onClose }: Props) {
  /** Focus goes into the body once, when it is first attached (a ref callback: the body exists by then). */
  const focused = useRef(false)
  const takeFocus = (el: HTMLDivElement | null): void => {
    if (el === null || focused.current) return
    focused.current = true
    el.focus({ preventScroll: true })
  }
  return (
    <section class="formula-sheet" aria-label="Formula sheet">
      <div class="sheet-bar">
        <h2 class="sheet-title">Formula sheet</h2>
        <button type="button" class="tool sheet-close" onClick={onClose}>Close formula sheet</button>
      </div>
      <div ref={takeFocus} class="sheet-body" data-sheet-body tabindex={0} role="group" aria-label="Formulas">
      {SECTIONS.map(section => {
        const lines = GED_FORMULA_SHEET.map((line, i) => ({ line, i })).filter(({ line }) => line.section === section)
        return (
          <div key={section} class="sheet-section">
            <h2 class="sheet-heading">{heading(section)}</h2>
            <ul class="sheet-lines">
              {lines.map(({ line, i }, n) => {
                const sameShape = n > 0 && lines[n - 1].line.shape === line.shape
                return (
                  <li key={i} class="sheet-line" data-sheet-line>
                    <span class="sr-only" id={`sheet-line-${i}`}>{line.speak}</span>
                    <span class="sheet-shape" aria-hidden="true">{sameShape ? '' : line.shape}</span>
                    <span class="sheet-formula" aria-hidden="true" data-sheet-formula><MathText text={line.text} /></span>
                    {onSpeak && (
                      <button type="button" class="tool sheet-speak" aria-label={speakerName(line)} aria-describedby={`sheet-line-${i}`}
                        onClick={() => onSpeak(line.speak)}><SpeakerIcon /></button>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
      </div>
    </section>
  )
}
