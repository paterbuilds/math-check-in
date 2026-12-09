import { SKILLS } from '../../domain/skillmap'
import type { Zone } from '../../domain/profile/derive'
import { Block } from '../blocks/Block'

interface Props {
  zones: Record<string, Zone>
  /** Measured status per skill; assumed skills show faded. */
  assumed: Set<string>
  /** Can do skills the student hasn't seen there before: they snap in. */
  newlyCanDo: Set<string>
  reducedMotion: boolean
  onBack: () => void
}

/** The student's own view: Can do and Learning now only. Never Not yet, percentages or levels. */
export function Progress({ zones, assumed, newlyCanDo, reducedMotion, onBack }: Props) {
  const inZone = (z: Zone) => SKILLS.filter(s => zones[s.id] === z)
  const canDo = inZone('canDo')
  const learning = inZone('learningNow')
  return (
    <main class="progress">
      <h1>My progress</h1>
      <div class="columns">
        <section>
          <h2>Can do</h2>
          <div class="block-column">
            {canDo.map(s => (
              <Block key={s.id} strand={s.strand} label={s.name} faded={assumed.has(s.id)} snap={newlyCanDo.has(s.id) && !reducedMotion} />
            ))}
            {canDo.length === 0 && <p class="quiet">Blocks you build show up here.</p>}
          </div>
        </section>
        <section>
          <h2>Learning now</h2>
          <div class="block-column">
            {learning.map(s => <Block key={s.id} strand={s.strand} label={s.name} />)}
            {learning.length === 0 && <p class="quiet">Your teacher will add skills to work on here.</p>}
          </div>
        </section>
      </div>
      <button type="button" class="secondary" onClick={onBack}>Back</button>
    </main>
  )
}
