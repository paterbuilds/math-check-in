import { STRANDS } from '../../domain/skillmap'
import type { StrandId } from '../../domain/types'

/** Text on every block is near-black: on the strand colors it clears 4.5:1 (white would not). */
export const BLOCK_TEXT = '#111111'

const channel = (hex: string, i: number): number => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
const lin = (c: number): number => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
const luminance = (hex: string): number => 0.2126 * lin(channel(hex, 0)) + 0.7152 * lin(channel(hex, 1)) + 0.0722 * lin(channel(hex, 2))

/** WCAG contrast ratio between two #rrggbb colors. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** The faded (assumed / locked) shade: the strand color mixed 40% with white. */
export function fadedColor(hex: string): string {
  const mix = (i: number): string => Math.round(channel(hex, i) * 0.4 + 255 * 0.6).toString(16).padStart(2, '0')
  return `#${mix(0)}${mix(1)}${mix(2)}`
}

export const strandColor = (strand: StrandId): string => STRANDS.find(s => s.id === strand)?.color ?? '#888888'

interface Props {
  strand: StrandId
  label: string
  /** Skill status or zone, kept as a data attribute for styling and tests; never shown as text. */
  status?: string
  /** Teacher screens only. Student screens never pass it. */
  pct?: number
  dashed?: boolean
  faded?: boolean
  small?: boolean
  snap?: boolean
}

/** A snap-together skill block: solid = measured, faded = assumed or locked, dashed = ready to start next. */
export function Block({ strand, label, status, pct, dashed, faded, small, snap }: Props) {
  const color = strandColor(strand)
  const background = dashed ? '#ffffff' : faded ? fadedColor(color) : color
  const cls = ['block', dashed && 'block-dashed', faded && 'block-faded', small && 'block-small', snap && 'snap'].filter(Boolean).join(' ')
  return (
    <div class={cls} data-strand={strand} data-status={status} style={{ background, color: BLOCK_TEXT, borderColor: color }}>
      <span class="block-label">{label}</span>
      {pct !== undefined && <span class="block-pct">{Math.round(pct)}%</span>}
    </div>
  )
}
