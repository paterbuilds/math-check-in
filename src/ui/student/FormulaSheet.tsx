import { useEffect, useRef } from 'preact/hooks'
import { GED_FORMULA_SHEET } from '../../domain/formulaSheet'
import type { SheetSection } from '../../domain/formulaSheet'
import { MathText } from './MathText'

const SECTIONS: SheetSection[] = ['Area', 'Perimeter', 'Surface area and volume', 'Pythagorean theorem']
/** Headings as the sheet prints them ("Area of a:"). */
const heading = (s: SheetSection): string => (s === 'Pythagorean theorem' ? s : `${s} of a:`)

interface Props {
  /** Speaks a line's words; absent when read aloud is off, so the lines have no speaker. */
  onSpeak?: (text: string) => void
  /** Closes the panel; `fromInside` is true when focus was in the panel, so the caller puts it back on the button. */
  onClose: (fromInside: boolean) => void
}

/** A small speaker drawn in currentColor (the button's name says what it does). */
const SpeakerIcon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
    <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
  </svg>
)

/**
 * The geometry part of the GED formula sheet (design §8.1, Ruling F5), opened from the Formula sheet button the way the
 * calculator opens. Each formula is drawn by MathText (stacked fractions, superscripts) and hidden from screen readers,
 * which hear the line's plain words instead; each line has a speaker. Escape closes it. Opening it records nothing.
 */
export function FormulaSheet({ onSpeak, onClose }: Props) {
  const root = useRef<HTMLElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      onClose(root.current?.contains(document.activeElement) === true)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <section ref={root} class="formula-sheet" aria-label="Formula sheet">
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
                      <button type="button" class="tool sheet-speak" aria-label="Read aloud" aria-describedby={`sheet-line-${i}`}
                        onClick={() => onSpeak(line.speak)}><SpeakerIcon /></button>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </section>
  )
}
