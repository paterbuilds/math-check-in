import { useState } from 'preact/hooks'
import type { Profile, TeacherCheck } from '../../storage/db'
import { newId } from '../student/session'
import { formatDate } from './view'

/** Spec §7.3's four, plus read-numbers (Ruling R1: a teacher check, not measured). */
export const DEFAULT_CHECKS: { id: string; label: string }[] = [
  { id: 'writes-numbers', label: 'Writes multi-digit numbers on paper confidently and correctly' },
  { id: 'writes-steps', label: 'Writes out steps instead of doing everything mentally' },
  { id: 'lines-up-columns', label: 'Lines up columns correctly on paper' },
  { id: 'uses-scratch-paper', label: 'Uses scratch paper without being reminded' },
  { id: 'read-numbers', label: 'Reads multi-digit numbers aloud correctly' },
]

/** The defaults (with any saved state) followed by the teacher's own checks. */
export function allChecks(saved: TeacherCheck[]): TeacherCheck[] {
  const defaults = DEFAULT_CHECKS.map(d => saved.find(c => c.id === d.id) ?? { ...d, checkedAt: null, custom: false })
  return [...defaults, ...saved.filter(c => c.custom)]
}

interface Props { profile: Profile; onUpdate: (fn: (p: Profile) => Profile) => void; now: () => number }

export function TeacherChecks({ profile, onUpdate, now }: Props) {
  const [label, setLabel] = useState('')
  const checks = allChecks(profile.teacherChecks)
  const save = (f: (cs: TeacherCheck[]) => TeacherCheck[]): void => onUpdate(p => ({ ...p, teacherChecks: f(allChecks(p.teacherChecks)) }))
  const toggle = (c: TeacherCheck): void =>
    save(cs => cs.map(x => (x.id === c.id ? { ...x, checkedAt: x.checkedAt === null ? now() : null } : x)))
  const add = (e: Event): void => {
    e.preventDefault()
    if (label.trim() === '') return
    const text = label.trim()
    save(cs => [...cs, { id: newId(), label: text, checkedAt: null, custom: true }])
    setLabel('')
  }

  return (
    <div class="checks">
      <h2>Teacher checks</h2>
      <p class="quiet">Things you see the student do on paper. The app doesn’t measure these.</p>
      <ul class="check-list">
        {checks.map(c => (
          <li key={c.id} data-check={c.id}>
            <label class="check">
              <input type="checkbox" checked={c.checkedAt !== null} onChange={() => toggle(c)} />{c.label}
            </label>
            {c.checkedAt !== null && <span class="quiet"> Checked {formatDate(c.checkedAt)}</span>}
            {c.custom && <button type="button" class="small" aria-label={`Remove ${c.label}`} onClick={() => save(cs => cs.filter(x => x.id !== c.id))}>Remove</button>}
          </li>
        ))}
      </ul>
      <form class="row" onSubmit={add}>
        <label>New teacher check <input type="text" value={label} onInput={e => setLabel((e.currentTarget as HTMLInputElement).value)} /></label>
        <button type="submit" class="secondary">Add</button>
      </form>
    </div>
  )
}
