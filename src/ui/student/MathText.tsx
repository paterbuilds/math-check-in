import type { ComponentChildren } from 'preact'
import { speakFrac } from '../../domain/speakMath'

/** "3/4" or "1 3/4", the same tokens speakMath reads as fractions. */
const FRAC = /\b(?:(\d+) )?(\d+)\/(\d+)\b/g

/**
 * Text with each fraction drawn stacked (numerator over denominator). Screen readers get the spoken form ("five and a
 * half") as visually hidden text, and the stacked digits are aria-hidden: an aria-label alone is not reliably read
 * inside a heading, which then announced "5 1/2" as "512".
 */
export function MathText({ text }: { text: string }) {
  const out: ComponentChildren[] = []
  let last = 0
  for (const m of text.matchAll(FRAC)) {
    const [whole, num, den] = [m[1], m[2], m[3]]
    if (Number(den) === 0) continue
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push(
      <span key={m.index}>
        <span class="sr-only">{speakFrac({ whole: whole === undefined ? 0 : Number(whole), num: Number(num), den: Number(den) })}</span>
        <span class="frac" aria-hidden="true">
          {whole !== undefined && <span class="frac-whole">{whole}</span>}
          <span class="frac-stack"><span class="frac-num">{num}</span><span class="frac-den">{den}</span></span>
        </span>
      </span>,
    )
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return <>{out}</>
}
