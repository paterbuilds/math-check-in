import type { VisualSpec } from '../../domain/types'
import { formatNumber } from '../../domain/items/distractors'

/** Pictures that go with a question: base-ten blocks, a number line, dot groups, arrays, or worked lines. */
export function Visual({ v }: { v: VisualSpec }) {
  switch (v.kind) {
    case 'baseTen':
      return (
        <div class="visual base-ten" role="img" aria-label="Base-ten blocks">
          <div class="bt-group">{Array.from({ length: v.hundreds }, (_, i) => <span key={i} class="bt-hundred" />)}</div>
          <div class="bt-group">{Array.from({ length: v.tens }, (_, i) => <span key={i} class="bt-ten" />)}</div>
          <div class="bt-group">{Array.from({ length: v.ones }, (_, i) => <span key={i} class="bt-one" />)}</div>
        </div>
      )
    case 'numberLine': {
      // Ruling R7: 10 equal steps; marks[0] is where the arrow points.
      const x = (n: number): number => 40 + ((n - v.min) / (v.max - v.min)) * 520
      return (
        <svg class="visual number-line" viewBox="0 0 600 110" role="img" aria-label="Number line with an arrow">
          <line x1="40" y1="70" x2="560" y2="70" stroke="currentColor" stroke-width="3" />
          {Array.from({ length: 11 }, (_, i) => <line key={i} x1={40 + i * 52} y1="58" x2={40 + i * 52} y2="82" stroke="currentColor" stroke-width="3" />)}
          <text x="40" y="106" text-anchor="middle" font-size="18" fill="currentColor">{formatNumber(v.min)}</text>
          <text x="560" y="106" text-anchor="middle" font-size="18" fill="currentColor">{formatNumber(v.max)}</text>
          {v.marks.map((m, i) => (
            <path key={i} d={`M ${x(m)} 54 l -10 -22 h 20 z`} fill="currentColor" />
          ))}
        </svg>
      )
    }
    case 'array':
      return (
        <div class="visual dot-array" role="img" aria-label="Rows of dots" style={{ gridTemplateColumns: `repeat(${v.cols}, auto)` }}>
          {Array.from({ length: v.rows * v.cols }, (_, i) => <span key={i} class="dot" />)}
        </div>
      )
    case 'dots':
      return (
        <div class="visual dot-groups" role="img" aria-label="Groups of dots">
          {v.groups.map((g, gi) => (
            <div key={gi} class="dot-group">
              {Array.from({ length: g }, (_, i) => (
                <span key={i} class={gi === v.groups.length - 1 && v.crossed !== undefined && i >= g - v.crossed ? 'dot crossed' : 'dot'} />
              ))}
            </div>
          ))}
        </div>
      )
    case 'worked':
      return <WorkedLines lines={v.lines} />
  }
}

/** Numbered worked lines. When `pick` is given, the lines it allows become buttons (spot-the-mistake, Ruling R7). */
export function WorkedLines({ lines, pick, disabled }: {
  lines: string[]
  pick?: { ids: Set<string>; onPick: (id: string) => void }
  disabled?: boolean
}) {
  return (
    <ol class="worked">
      {lines.map((text, i) => {
        const id = `line${i + 1}`
        // Some generators already number their lines ("1. ..."); the "Line N" label replaces that number.
        const shown = text.startsWith(`${i + 1}. `) ? text.slice(`${i + 1}. `.length) : text
        const body = <><span class="worked-num">Line {i + 1}</span><span class="worked-text">{shown}</span></>
        return (
          <li key={id}>
            {pick?.ids.has(id)
              ? <button type="button" class="worked-line choice" data-choice={id} disabled={disabled} onClick={() => pick.onPick(id)}>{body}</button>
              : <div class="worked-line">{body}</div>}
          </li>
        )
      })}
    </ol>
  )
}
