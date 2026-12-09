import { SKILLS } from '../../domain/skillmap'
import type { Profile } from '../../storage/db'
import { formatDate } from './view'

interface Props { profile: Profile; onUpdate: (fn: (p: Profile) => Profile) => void }

/** The flags as a JSON file: no network, only a download. Includes each note and the sample question's prompt. */
export function downloadFlags(profile: Profile): void {
  const body = profile.flags.map(f => ({
    templateId: f.templateId, skillId: f.sampleItem.skillId, note: f.note, at: new Date(f.at).toISOString(),
    samplePrompt: f.sampleItem.prompt, sampleItem: f.sampleItem,
  }))
  const blob = new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'flagged-questions.json'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

/** Flagged templates are never given to the student. Unflagging puts one back. */
export function Flags({ profile, onUpdate }: Props) {
  const unflag = (id: string): void => onUpdate(p => ({ ...p, flags: p.flags.filter(f => f.templateId !== id) }))
  return (
    <div class="flags">
      <h2>Flagged questions</h2>
      {profile.flags.length === 0
        ? <p class="quiet">No questions are flagged. Flag one from the preview if it looks wrong.</p>
        : (
          <>
            <p class="quiet">The student is never given these questions.</p>
            <ul>
              {profile.flags.map(f => (
                <li key={f.templateId} data-template={f.templateId}>
                  <strong>{f.templateId}</strong>
                  <span> · {SKILLS.find(s => s.id === f.sampleItem.skillId)?.name ?? f.sampleItem.skillId} · {formatDate(f.at)}</span>
                  <p>Note: {f.note || 'No note.'}</p>
                  <p>Sample: {f.sampleItem.prompt}</p>
                  <button type="button" class="small" onClick={() => unflag(f.templateId)}>Unflag</button>
                </li>
              ))}
            </ul>
            <button type="button" class="secondary" onClick={() => downloadFlags(profile)}>Export flags</button>
          </>
        )}
    </div>
  )
}
