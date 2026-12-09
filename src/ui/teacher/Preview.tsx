import { useMemo, useState } from 'preact/hooks'
import { isCorrect } from '../../domain/answers'
import { classifyError } from '../../domain/errors/classify'
import { generateItem, registerAllTemplates, templatesFor } from '../../domain/items'
import { SKILLS, STRANDS } from '../../domain/skillmap'
import type { Format, Item } from '../../domain/types'
import type { Profile } from '../../storage/db'
import { speak } from '../speech'
import { Question } from '../student/Question'

interface Props { profile: Profile; onUpdate: (fn: (p: Profile) => Profile) => void; now: () => number }

const MEASURABLE = SKILLS.filter(s => !s.teacherCheckOnly)
const noop = (): void => {}

/** The correct answer as the student would read it. */
export function correctText(item: Item): string {
  const a = item.answer
  if (a.kind === 'choice') return item.choices?.find(c => c.id === a.choiceId)?.label ?? a.choiceId
  return String(a.value)
}

/**
 * Try any question as the student sees it. Answers here are shown to the teacher only: nothing is written to the
 * responses, the pending question or the queue.
 */
export function Preview({ profile, onUpdate, now }: Props) {
  registerAllTemplates()
  const [strandId, setStrandId] = useState(STRANDS[0].id)
  const [skillId, setSkillId] = useState(MEASURABLE.find(s => s.strand === STRANDS[0].id)!.id)
  const [rungId, setRungId] = useState<string | undefined>(undefined)
  const [format, setFormat] = useState<Format | undefined>(undefined)
  const [seed, setSeed] = useState(1)
  const [given, setGiven] = useState<string | null>(null)
  const [flagging, setFlagging] = useState(false)
  const [note, setNote] = useState('')
  const [speechOff, setSpeechOff] = useState(false)
  const readAloud = (text: string): void => { void speak(text).then(r => { if (r === 'unavailable') setSpeechOff(true) }) }

  const skills = MEASURABLE.filter(s => s.strand === strandId)
  const skill = MEASURABLE.find(s => s.id === skillId)!
  const formats = skill.formats.filter(f => templatesFor(skill.id, rungId).some(t => t.format === f))

  const made = useMemo(() => {
    try {
      return { item: generateItem(skillId, { seed, choices: profile.settings.choices, ...(format ? { format } : {}), ...(rungId ? { rungId } : {}) }) }
    } catch {
      return { item: null }
    }
  }, [skillId, rungId, format, seed, profile.settings.choices])
  const item = made.item
  const flag = item ? profile.flags.find(f => f.templateId === item.templateId) : undefined

  const reset = (): void => { setGiven(null); setFlagging(false); setNote('') }
  const pickStrand = (id: typeof strandId): void => {
    setStrandId(id); setSkillId(MEASURABLE.find(s => s.strand === id)!.id); setRungId(undefined); setFormat(undefined); reset()
  }
  const pickSkill = (id: string): void => { setSkillId(id); setRungId(undefined); setFormat(undefined); reset() }

  const saveFlag = (e: Event): void => {
    e.preventDefault()
    if (!item) return
    const sample = item
    const text = note.trim()
    onUpdate(p => (p.flags.some(f => f.templateId === sample.templateId)
      ? p
      : { ...p, flags: [...p.flags, { templateId: sample.templateId, note: text, at: now(), sampleItem: sample }] }))
    reset()
  }

  return (
    <div class="preview">
      <h2>Preview a question</h2>
      <p class="quiet">Answers here are for you only. Nothing is saved to the student’s record.</p>
      <div class="form-grid">
        <label>Strand
          <select value={strandId} onChange={e => pickStrand((e.currentTarget as HTMLSelectElement).value as typeof strandId)}>
            {STRANDS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label>Skill
          <select value={skillId} onChange={e => pickSkill((e.currentTarget as HTMLSelectElement).value)}>
            {skills.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {skill.ladder && (
          <label>Rung
            <select value={rungId ?? ''} onChange={e => { setRungId((e.currentTarget as HTMLSelectElement).value || undefined); setFormat(undefined); reset() }}>
              <option value="">Any rung</option>
              {skill.ladder.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
        )}
        <label>Format
          <select value={format ?? ''} onChange={e => { setFormat(((e.currentTarget as HTMLSelectElement).value || undefined) as Format | undefined); reset() }}>
            <option value="">Any format</option>
            {formats.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
      </div>
      {!item && <p role="status">No question is available for that choice.</p>}
      {item && (
        <>
          <div class="preview-actions">
            <button type="button" class="secondary" onClick={() => { setSeed(s => s + 1); reset() }}>New numbers</button>
            {flag
              ? <span class="quiet" role="status">This template is flagged.</span>
              : <button type="button" class="secondary" onClick={() => setFlagging(true)}>Flag</button>}
          </div>
          {flagging && (
            <form class="note-form" onSubmit={saveFlag}>
              <label>What is wrong with this question?
                <textarea rows={3} value={note} onInput={e => setNote((e.currentTarget as HTMLTextAreaElement).value)} />
              </label>
              <div>
                <button type="submit" class="primary">Save flag</button>
                <button type="button" class="secondary" onClick={() => setFlagging(false)}>Cancel</button>
              </div>
            </form>
          )}
          <div class="preview-frame">
            <Question key={`${item.id}`} item={item} settings={profile.settings} busy={false} tower={[]} speechUnavailable={speechOff}
              saveError={false} onSpeak={readAloud} onStop={noop} preview onAnswer={g => { if (g !== null) setGiven(g) }} />
          </div>
          <section class="preview-feedback" aria-label="Teacher feedback" aria-live="polite">
            <p data-template-id={item.templateId}>Template: {item.templateId}</p>
            <p>Correct answer: {correctText(item)}</p>
            {given !== null && (isCorrect(item, given)
              ? <p>That answer is correct.</p>
              : <p>That answer is wrong. Error type: {classifyError(item, given)}.</p>)}
          </section>
        </>
      )}
    </div>
  )
}
