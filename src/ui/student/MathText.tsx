import type { ComponentChildren } from 'preact'
import { hasSpokenSymbols, speakFrac, speakMath, SUPERSCRIPT_RUN } from '../../domain/speakMath'

/** "3/4" or "1 3/4", the same tokens speakMath reads as fractions. */
const FRAC = /\b(?:(\d+) )?(\d+)\/(\d+)\b/g

/** "⁻⁴" -> "−4": normal digits inside <sup>, so a font without superscript glyphs still draws them. */
const SUPER_TO_PLAIN: Record<string, string> = { '⁻': '−', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' }

/** Each superscript run ("3⁴", "10⁻⁴") as <sup class="math-sup"> with normal digits; other text as written. */
function withSups(text: string, key: string): ComponentChildren[] {
  const out: ComponentChildren[] = []
  let last = 0
  for (const m of text.matchAll(SUPERSCRIPT_RUN)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push(<sup key={`${key}-${m.index}`} class="math-sup">{[...m[0]].map(c => SUPER_TO_PLAIN[c]).join('')}</sup>)
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/**
 * Text with each fraction drawn stacked (numerator over denominator) and each power as a superscript. Screen readers
 * get the spoken form as visually hidden text, and the drawing is aria-hidden: an aria-label alone is not reliably read
 * inside a heading, which then announced "5 1/2" as "512". A fraction alone has its own spoken words; text with a
 * power, root, absolute value or sign is spoken whole by speakMath, so screen readers hear what Read aloud says.
 * `fractions={false}` (choice buttons, worked lines) leaves fractions as written, as they were before Stage 4.
 */
export function MathText({ text, fractions = true }: { text: string; fractions?: boolean }) {
  const symbols = hasSpokenSymbols(text)
  const out: ComponentChildren[] = []
  let last = 0
  for (const m of fractions ? text.matchAll(FRAC) : []) {
    const [whole, num, den] = [m[1], m[2], m[3]]
    if (Number(den) === 0) continue
    if (m.index > last) out.push(...withSups(text.slice(last, m.index), `t${last}`))
    const drawn = (
      <span class="frac" aria-hidden="true">
        {whole !== undefined && <span class="frac-whole">{whole}</span>}
        <span class="frac-stack"><span class="frac-num">{num}</span><span class="frac-den">{den}</span></span>
      </span>
    )
    out.push(symbols ? <span key={m.index}>{drawn}</span> : (
      <span key={m.index}>
        <span class="sr-only">{speakFrac({ whole: whole === undefined ? 0 : Number(whole), num: Number(num), den: Number(den) })}</span>
        {drawn}
      </span>
    ))
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(...withSups(text.slice(last), `t${last}`))
  if (!symbols) return <>{out}</>
  return <><span class="sr-only">{speakMath(text)}</span><span aria-hidden="true">{out}</span></>
}
