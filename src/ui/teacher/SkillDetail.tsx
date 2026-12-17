import { useState } from 'preact/hooks'
import { GRAPH } from '../../domain/engine/analysis'
import { skillUnit } from '../../domain/engine/engine'
import { LESSON_SKILLS } from '../../domain/learn'
import { errorMix, ladderSummary, unsimplifiedCount } from '../../domain/profile/ladders'
import type { ErrorType, Format, Response } from '../../domain/types'
import type { Profile } from '../../storage/db'
import { Learn } from '../learn/Learn'
import { FactGrid } from './FactGrid'
import { moveSkill } from './moves'
import type { MoveTarget } from './moves'
import { recheckLabel } from './rechecks'
import { baselineEvidence, displayUnit, ERROR_LABEL, FORMAT_LABEL, formatDate, pctOf, STATUS_LABEL, ZONE_LABEL } from './view'
import type { TeacherView } from './view'

interface Props {
  profile: Profile
  responses: Response[]
  view: TeacherView
  skillId: string
  onUpdate: (fn: (p: Profile) => Profile) => void
  onBack: () => void
}

const HISTORY_LABEL = { mastered: 'mastered', slipped: 'slipped — review', notYet: 'not yet' } as const

const pctText = (n: number | undefined): string => (n === undefined ? 'not measured' : `${n}%`)

export function SkillDetail({ profile, responses, view, skillId, onUpdate, onBack }: Props) {
  const [learning, setLearning] = useState(false)
  const s = GRAPH.get(skillId)
  const mine = responses.filter(r => r.item.skillId === skillId)
  const nowPct = pctOf(view.units.get(displayUnit(s))?.evidence)
  const basePct = pctOf(baselineEvidence(profile, responses, displayUnit(s)))
  const history = (profile.recheckHistory ?? []).filter(h => h.skillId === skillId)
  const byFormat = new Map<Format, number>()
  for (const r of mine) byFormat.set(r.item.format, (byFormat.get(r.item.format) ?? 0) + 1)
  const unsimplified = unsimplifiedCount(responses, skillId)
  const errors = errorMix(responses, skillId)
  const maxErr = Math.max(1, ...Object.values(errors))
  const notes = profile.notes.filter(n => n.skillIds.includes(skillId)).sort((a, b) => b.at - a.at)
  const zone = view.zones[skillId]
  const slipped = profile.slipped.includes(skillId)
  const move = (to: MoveTarget): void => onUpdate(p => moveSkill(p, skillId, zone, to))

  if (learning) return <Learn skillId={skillId} settings={profile.settings} onBack={() => setLearning(false)} />

  return (
    <div class="skill-detail">
      <div class="row">
        <button type="button" class="secondary" onClick={onBack}>Back to profile</button>
        {/* Learn: a worked example on a whiteboard. Only skills with a lesson show the button. */}
        {LESSON_SKILLS.includes(skillId) && <button type="button" class="primary" onClick={() => setLearning(true)}>Learn</button>}
      </div>
      <h2>{s.name}</h2>
      <p>
        Status: {STATUS_LABEL[view.skills.get(skillId) ?? 'untested']}. Zone: {ZONE_LABEL[zone]}
        {skillId in profile.manualZones && ' (moved by you)'}
        {slipped && <span class="mark mark-warn">slipped — review</span>}
      </p>
      <div class="row">
        <label>Move to{' '}
          <select value={skillId in profile.manualZones ? zone : 'auto'} onChange={e => move((e.currentTarget as HTMLSelectElement).value as MoveTarget)}>
            <option value="auto">Where the program puts it</option>
            {(['canDo', 'learningNow', 'notYet'] as const).map(z => <option key={z} value={z}>{ZONE_LABEL[z]}</option>)}
          </select>
        </label>
        {profile.learningNow.includes(skillId) && <button type="button" class="small" onClick={() => move('auto')}>Take out of Learning now</button>}
        {slipped && <button type="button" class="small" onClick={() => onUpdate(p => ({ ...p, slipped: p.slipped.filter(x => x !== skillId) }))}>Clear slipped flag</button>}
      </div>

      <section aria-label="Confidence">
        <h3>Confidence</h3>
        <p>Now: {pctText(nowPct)}. At the start: {pctText(basePct)}.</p>
      </section>

      <section aria-label="Rechecks">
        <h3>Rechecks</h3>
        {history.length === 0 ? <p class="quiet">No rechecks yet.</p> : (
          <ul>
            {history.map(h => (
              <li key={`${h.at}-${h.rungId ?? ''}`}>
                {formatDate(h.at)}: {h.rungId !== undefined && `${recheckLabel(skillId, h.rungId)}, `}{HISTORY_LABEL[h.result]}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Questions asked">
        <h3>Questions asked</h3>
        {mine.length === 0 ? <p class="quiet">No questions yet.</p> : (
          <ul>
            <li>{mine.length} in all</li>
            {[...byFormat].map(([f, n]) => <li key={f}>{FORMAT_LABEL[f]}: {n}</li>)}
          </ul>
        )}
        {/* Spec §9: right but not in simplest form. Counted apart from the error types. Always on Fractions skills; on any
            other skill (Stage 5 §13.1: probability) once one of its answers carries the note. */}
        {(s.strand === 'fractions' || unsimplified > 0) && <p>Answers not simplified: {unsimplified}</p>}
      </section>

      <section aria-label="Error types">
        <h3>Error types</h3>
        {Object.values(errors).every(n => n === 0) ? <p class="quiet">No wrong answers to sort.</p> : (
          <ul class="bars">
            {(Object.keys(errors) as ErrorType[]).filter(e => errors[e] > 0).map(e => (
              <li key={e}>
                <span class="bar-label">{ERROR_LABEL[e]}</span>
                <span class="bar" style={{ width: `${(errors[e] / maxErr) * 12}rem` }} />
                <span>{errors[e]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {s.ladder && (
        <section aria-label="Size ladder">
          <h3>Size ladder</h3>
          <p>{ladderSummary(view.units, skillId).text}</p>
          <ul>
            {s.ladder.map(r => {
              const u = view.units.get(skillUnit(skillId, r.id))
              const p = pctOf(u?.evidence)
              return <li key={r.id}>{r.label}: {STATUS_LABEL[u?.status ?? 'untested']}{p !== undefined && ` (${p}%)`}</li>
            })}
          </ul>
        </section>
      )}

      {s.factOp && (
        <section aria-label="Fact grid">
          <h3>Fact grid</h3>
          <FactGrid title={`${s.name} grid`} op={s.factOp} responses={mine} multiplier={profile.settings.fluencyMultiplier} />
        </section>
      )}

      <section aria-label="Notes">
        <h3>Notes</h3>
        {notes.length === 0 ? <p class="quiet">No notes tagged to this skill.</p> : (
          <ul>{notes.map(n => <li key={n.id}><span class="quiet">{formatDate(n.at)}</span> {n.text}</li>)}</ul>
        )}
      </section>

      <section aria-label="Builds on">
        <h3>Builds on</h3>
        {GRAPH.ancestors(skillId).length === 0 ? <p class="quiet">Nothing. This is a starting skill.</p> : (
          <ol>
            {GRAPH.ancestors(skillId).map(id => {
              const a = GRAPH.get(id)
              return <li key={id}>{a.name}: {a.teacherCheckOnly ? 'teacher check' : STATUS_LABEL[view.skills.get(id) ?? 'untested']}</li>
            })}
          </ol>
        )}
      </section>
    </div>
  )
}
