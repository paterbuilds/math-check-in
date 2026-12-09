import { useState } from 'preact/hooks'
import { STRANDS } from '../../domain/skillmap'
import type { Profile } from '../../storage/db'
import { enqueueRechecks, RECHECK_QUESTIONS, recheckLabel } from './rechecks'
import type { RecheckTarget } from './rechecks'
import { MEASURED } from './view'

interface Props { profile: Profile; onUpdate: (fn: (p: Profile) => Profile) => void }

const keyOf = (t: RecheckTarget): string => (t.rungId === undefined ? t.skillId : `${t.skillId}#${t.rungId}`)

/** Pick skills or ladder rungs; each is queued as a short check at the start of the student's next session. */
export function Recheck({ profile, onUpdate }: Props) {
  const [picked, setPicked] = useState<RecheckTarget[]>([])
  const [message, setMessage] = useState('')
  const has = (t: RecheckTarget): boolean => picked.some(x => keyOf(x) === keyOf(t))
  const toggle = (t: RecheckTarget): void => setPicked(has(t) ? picked.filter(x => keyOf(x) !== keyOf(t)) : [...picked, t])
  const waiting = profile.queue.filter(e => e.kind === 'recheck' && e.remaining > 0)

  const queue = (): void => {
    const added = enqueueRechecks(profile, picked).queue.length - profile.queue.length
    const targets = picked
    onUpdate(p => enqueueRechecks(p, targets))
    setPicked([])
    setMessage(added === 0 ? 'Those checks are already waiting.' : `Queued ${added} ${added === 1 ? 'check' : 'checks'} for the next session.`)
  }
  /** Removes the waiting recheck for that unit. */
  const remove = (e: RecheckTarget): void =>
    onUpdate(p => ({ ...p, queue: p.queue.filter(x => !(x.kind === 'recheck' && keyOf(x) === keyOf(e))) }))
  const box = (t: RecheckTarget, label: string) => (
    <label class="check"><input type="checkbox" checked={has(t)} onChange={() => toggle(t)} />{label}</label>
  )

  return (
    <div class="recheck">
      <h2>Recheck a skill</h2>
      <p class="quiet">Each pick is checked with {RECHECK_QUESTIONS} short questions in different formats at the start of the student’s next session.</p>
      {STRANDS.map(st => (
        <fieldset key={st.id}>
          <legend>{st.name}</legend>
          {MEASURED.filter(s => s.strand === st.id).map(s => (
            <div key={s.id}>
              {box({ skillId: s.id }, s.name)}
              {s.ladder && (
                <div class="rungs">
                  {s.ladder.map(r => <span key={r.id}>{box({ skillId: s.id, rungId: r.id }, r.label)}</span>)}
                </div>
              )}
            </div>
          ))}
        </fieldset>
      ))}
      <button type="button" class="primary" disabled={picked.length === 0} onClick={queue}>Queue rechecks</button>
      {message && <p role="status">{message}</p>}
      <h3>Waiting for the next session</h3>
      {waiting.length === 0 ? <p class="quiet">No rechecks waiting.</p> : (
        <ul>
          {waiting.map(e => (
            <li key={keyOf(e)}>
              {recheckLabel(e.skillId, e.rungId)}: {e.remaining} {e.remaining === 1 ? 'question' : 'questions'} left{' '}
              <button type="button" class="small" onClick={() => remove(e)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
