import { useState } from 'preact/hooks'
import { LESSON_SKILLS } from '../../domain/learn'
import { SKILLS } from '../../domain/skillmap'
import type { Zone } from '../../domain/profile/derive'
import type { StudentSettings } from '../../domain/types'
import { Block } from '../blocks/Block'
import { Learn } from '../learn/Learn'

interface Props {
  zones: Record<string, Zone>
  /** Measured status per skill; assumed skills show faded. */
  assumed: Set<string>
  /** Can do skills the student hasn't seen there before: they snap in. */
  newlyCanDo: Set<string>
  reducedMotion: boolean
  /** Learn follows the student's read-aloud, contrast, text size and motion settings. */
  settings: StudentSettings
  onBack: () => void
}

/**
 * The student's own view: Can do and Learning now only. Never Not yet, percentages or levels. A block whose skill has a
 * lesson has a Learn button (ruling 2026-12-16): a worked example, nothing saved or scored; Back returns here.
 */
export function Progress({ zones, assumed, newlyCanDo, reducedMotion, settings, onBack }: Props) {
  const [learning, setLearning] = useState<string | null>(null)
  // Blocks snap in on the first view only, not again after coming back from Learn.
  const [snapped, setSnapped] = useState(false)
  if (learning) return <Learn skillId={learning} settings={settings} backLabel="Back to my progress" onBack={() => setLearning(null)} />
  const inZone = (z: Zone) => SKILLS.filter(s => zones[s.id] === z)
  const learn = (id: string, name: string) => LESSON_SKILLS.includes(id) && (
    <button type="button" class="small" aria-label={`Learn ${name}`} onClick={() => { setSnapped(true); setLearning(id) }}>Learn</button>
  )
  const canDo = inZone('canDo')
  const learningNow = inZone('learningNow')
  return (
    <main class="progress">
      <h1>My progress</h1>
      <div class="columns">
        <section>
          <h2>Can do</h2>
          <div class="block-column">
            {canDo.map(s => (
              <div key={s.id} class="progress-row">
                <Block strand={s.strand} label={s.name} faded={assumed.has(s.id)} snap={newlyCanDo.has(s.id) && !reducedMotion && !snapped} />
                {learn(s.id, s.name)}
              </div>
            ))}
            {canDo.length === 0 && <p class="quiet">Blocks you build show up here.</p>}
          </div>
        </section>
        <section>
          <h2>Learning now</h2>
          <div class="block-column">
            {learningNow.map(s => (
              <div key={s.id} class="progress-row">
                <Block strand={s.strand} label={s.name} />
                {learn(s.id, s.name)}
              </div>
            ))}
            {learningNow.length === 0 && <p class="quiet">Your teacher will add skills to work on here.</p>}
          </div>
        </section>
      </div>
      <button type="button" class="secondary" onClick={onBack}>Back</button>
    </main>
  )
}
