import { SKILLS } from '../../domain/skillmap'
import type { StrandId } from '../../domain/types'
import { Block, strandColor } from '../blocks/Block'

interface Props {
  tower: StrandId[]
  /** Skill ids the student has shown they can do (Mastered only; never assumed, never gaps). */
  mastered: string[]
  dots: { filled: number; total: number }
  finished: boolean
  reducedMotion: boolean
  onDone: () => void
}

/** End of a sitting: the tower built today, session dots, and only the skills they showed they can do. */
export function SessionEnd({ tower, mastered, dots, finished, reducedMotion, onDone }: Props) {
  const skills = SKILLS.filter(s => mastered.includes(s.id))
  const n = tower.length
  return (
    <main class="session-end">
      <h1>You built {n} {n === 1 ? 'block' : 'blocks'} today.</h1>
      <div class="tower tower-big" role="img" aria-label={`${n} blocks`}>
        {tower.map((s, i) => <span key={i} class={`tower-block${reducedMotion ? '' : ' snap'}`} style={{ background: strandColor(s) }} />)}
      </div>
      <p class="dots" role="img" aria-label={`Session ${dots.filled} of about ${dots.total}`}>
        {Array.from({ length: dots.total }, (_, i) => <span key={i} class={i < dots.filled ? 'dot-session filled' : 'dot-session'} />)}
      </p>
      {finished && <p>You have finished the check-in. Your teacher will go over it with you.</p>}
      {skills.length > 0 && (
        <section>
          <h2>Skills you showed you can do</h2>
          <div class="block-column">
            {skills.map(s => <Block key={s.id} strand={s.strand} label={s.name} status="mastered" />)}
          </div>
        </section>
      )}
      <button type="button" class="primary" onClick={onDone}>Done for today</button>
    </main>
  )
}
