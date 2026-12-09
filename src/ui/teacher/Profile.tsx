import { needsMoreEvidence, strandLevel, struggleBoundary } from '../../domain/profile/derive'
import type { Zone } from '../../domain/profile/derive'
import { GRAPH } from '../../domain/engine/analysis'
import { STRANDS } from '../../domain/skillmap'
import type { Skill } from '../../domain/types'
import type { Profile as StudentProfile } from '../../storage/db'
import { Block } from '../blocks/Block'
import { moveSkill } from './moves'
import { displayUnit, MEASURED, pctOf } from './view'
import type { TeacherView } from './view'

interface Props {
  profile: StudentProfile
  view: TeacherView
  onUpdate: (fn: (p: StudentProfile) => StudentProfile) => void
  onOpen: (skillId: string) => void
}

const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1)

/** The teacher's profile: notices, where struggles start, levels, and the zones of blocks. */
export function Profile({ profile, view, onUpdate, onOpen }: Props) {
  const { zones, skills, units } = view
  const inZone = (z: Zone): Skill[] => MEASURED.filter(s => zones[s.id] === z)
  const boundary = struggleBoundary(skills)
  const move = (id: string, to: Zone): void => onUpdate(p => moveSkill(p, id, zones[id], to))
  const dismiss = (id: string): void => onUpdate(p => ({ ...p, notices: (p.notices ?? []).filter(n => n.id !== id) }))
  const clearSlipped = (id: string): void => onUpdate(p => ({ ...p, slipped: p.slipped.filter(x => x !== id) }))

  const drop = (to: Zone) => ({
    onDragOver: (e: DragEvent) => e.preventDefault(),
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      const id = e.dataTransfer?.getData('text/plain')
      if (id && id in zones && zones[id] !== to) move(id, to)
    },
  })

  const block = (s: Skill, z: Zone) => {
    const status = skills.get(s.id) ?? 'untested'
    const slipped = profile.slipped.includes(s.id)
    return (
      <div key={s.id} class="t-block" data-skill={s.id} draggable
        onDragStart={(e: DragEvent) => e.dataTransfer?.setData('text/plain', s.id)}>
        <button type="button" class="block-button" aria-label={`Open ${s.name}`} onClick={() => onOpen(s.id)}>
          <Block strand={s.strand} label={s.name} status={status} dashed={z === 'readyNext'}
            faded={z === 'notYet' || (z === 'canDo' && status === 'assumed')}
            pct={z === 'canDo' ? pctOf(units.get(displayUnit(s))?.evidence) : undefined} />
        </button>
        <div class="t-marks">
          {z === 'canDo' && status === 'assumed' && <span class="mark">Assumed, not checked</span>}
          {z === 'readyNext' && needsMoreEvidence(status) && <span class="mark">Needs more evidence</span>}
          {s.id in profile.manualZones && <span class="mark">Moved by you</span>}
          {slipped && <span class="mark mark-warn">slipped — review</span>}
          {slipped && <button type="button" class="small" aria-label={`Clear slipped flag for ${s.name}`} onClick={() => clearSlipped(s.id)}>Clear flag</button>}
          {z === 'readyNext' && (
            <button type="button" class="small" aria-label={`Move ${s.name} to Learning now`} onClick={() => move(s.id, 'learningNow')}>Move to Learning now</button>
          )}
        </div>
      </div>
    )
  }

  const column = (z: Zone, empty: string) => {
    const list = inZone(z)
    return list.length ? list.map(s => block(s, z)) : <p class="quiet">{empty}</p>
  }

  return (
    <div class="t-profile">
      {(profile.notices ?? []).length > 0 && (
        <ul class="notices" aria-label="Notices">
          {profile.notices!.map(n => (
            <li key={n.id}>
              <span>{n.text}</span>
              <button type="button" class="small" aria-label={`Dismiss: ${n.text}`} onClick={() => dismiss(n.id)}>Dismiss</button>
            </li>
          ))}
        </ul>
      )}
      <section class="summary">
        <h3>Where struggles start</h3>
        <ul>
          {STRANDS.map(st => {
            const id = boundary[st.id]
            return <li key={st.id}>{st.name}: {id ? `breaks at ${lowerFirst(GRAPH.get(id).name)}` : 'no break found yet'}</li>
          })}
        </ul>
        <h3>Level</h3>
        <ul>
          {STRANDS.map(st => {
            const { level, of } = strandLevel(skills, GRAPH, st.id)
            return <li key={st.id}>{st.name}: level {level} of {of}</li>
          })}
        </ul>
      </section>
      <div class="t-columns">
        <section data-zone-column="canDo" aria-label="Can do" {...drop('canDo')}>
          <h3>Can do</h3>
          <div class="block-column">{column('canDo', 'Nothing here yet.')}</div>
        </section>
        <section aria-label="Learning now">
          <div data-zone-column="learningNow" {...drop('learningNow')}>
            <h3>Learning now</h3>
            <div class="block-column">{column('learningNow', 'Drag a skill here, or tap Move to Learning now.')}</div>
          </div>
          <div data-zone-column="readyNext">
            <h4>Ready to start next</h4>
            <div class="block-column">{column('readyNext', 'Nothing is ready yet.')}</div>
          </div>
        </section>
        <section data-zone-column="notYet" aria-label="Not yet" {...drop('notYet')}>
          <h3>Not yet</h3>
          <div class="block-column">{column('notYet', 'Nothing here.')}</div>
        </section>
      </div>
    </div>
  )
}
