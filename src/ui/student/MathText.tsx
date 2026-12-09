import type { ComponentChildren } from 'preact'
import { speakFrac } from '../../domain/speakMath'

/** "3/4" or "1 3/4", the same tokens speakMath reads as fractions. */
const FRAC = /\b(?:(\d+) )?(\d+)\/(\d+)\b/g

/** Text with each fraction drawn stacked (numerator over denominator), labelled with its spoken form ("three fourths"). */
export function MathText({ text }: { text: string }) {
  const out: ComponentChildren[] = []
  let last = 0
  for (const m of text.matchAll(FRAC)) {
    const [whole, num, den] = [m[1], m[2], m[3]]
    if (Number(den) === 0) continue
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push(
      <span key={m.index} class="frac" role="img" aria-label={speakFrac({ whole: whole === undefined ? 0 : Number(whole), num: Number(num), den: Number(den) })}>
        {whole !== undefined && <span class="frac-whole">{whole}</span>}
        <span class="frac-stack"><span class="frac-num">{num}</span><span class="frac-den">{den}</span></span>
      </span>,
    )
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return <>{out}</>
}
