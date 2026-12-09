import { useState } from 'preact/hooks'
import type { Note, Profile } from '../../storage/db'
import { newId } from '../student/session'
import { formatDate } from './view'
import { GRAPH } from '../../domain/engine/analysis'

interface Props { profile: Profile; onUpdate: (fn: (p: Profile) => Profile) => void; now: () => number }

const TAGGABLE = GRAPH.topo().map(id => GRAPH.get(id))

function TagPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const toggle = (id: string): void => onChange(value.includes(id) ? value.filter(x => x !== id) : [...value, id])
  return (
    <fieldset class="tags">
      <legend>Tag skills</legend>
      {TAGGABLE.map(s => (
        <label key={s.id} class="check">
          <input type="checkbox" checked={value.includes(s.id)} onChange={() => toggle(s.id)} />{s.name}
        </label>
      ))}
    </fieldset>
  )
}

function NoteEditor({ initial, submitLabel, onSubmit, onCancel }: {
  initial: { text: string; skillIds: string[] }; submitLabel: string
  onSubmit: (text: string, skillIds: string[]) => void; onCancel?: () => void
}) {
  const [text, setText] = useState(initial.text)
  const [tags, setTags] = useState(initial.skillIds)
  const submit = (e: Event): void => {
    e.preventDefault()
    if (text.trim() === '') return
    onSubmit(text.trim(), tags)
    if (!onCancel) { setText(''); setTags([]) }
  }
  return (
    <form class="note-form" onSubmit={submit}>
      <label>{onCancel ? 'Edit note' : 'New note'}
        <textarea rows={3} value={text} onInput={e => setText((e.currentTarget as HTMLTextAreaElement).value)} />
      </label>
      <TagPicker value={tags} onChange={setTags} />
      <div class="row">
        <button type="submit" class="primary">{submitLabel}</button>
        {onCancel && <button type="button" class="secondary" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  )
}

/** Dated free-text notes, optionally tagged to skills (they then show in that skill's detail). */
export function Notes({ profile, onUpdate, now }: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const notes = [...profile.notes].sort((a, b) => b.at - a.at)
  const setNotes = (f: (ns: Note[]) => Note[]): void => onUpdate(p => ({ ...p, notes: f(p.notes) }))
  const name = (id: string): string => GRAPH.get(id).name

  return (
    <div class="notes">
      <h2>Notes</h2>
      <NoteEditor initial={{ text: '', skillIds: [] }} submitLabel="Add note"
        onSubmit={(text, skillIds) => setNotes(ns => [...ns, { id: newId(), at: now(), text, skillIds }])} />
      {notes.length === 0 && <p class="quiet">No notes yet.</p>}
      <ul class="note-list">
        {notes.map(n => (
          <li key={n.id}>
            {editing === n.id ? (
              <NoteEditor initial={n} submitLabel="Save" onCancel={() => setEditing(null)}
                onSubmit={(text, skillIds) => { setNotes(ns => ns.map(x => (x.id === n.id ? { ...x, text, skillIds } : x))); setEditing(null) }} />
            ) : (
              <>
                <p><span class="quiet">{formatDate(n.at)}</span> {n.text}</p>
                {n.skillIds.length > 0 && <p class="quiet">Skills: {n.skillIds.map(name).join(', ')}</p>}
                {deleting === n.id ? (
                  <div class="row">
                    <span>Delete this note? It can’t be undone.</span>
                    <button type="button" class="small" onClick={() => { setNotes(ns => ns.filter(x => x.id !== n.id)); setDeleting(null) }}>Delete</button>
                    <button type="button" class="small" onClick={() => setDeleting(null)}>Keep</button>
                  </div>
                ) : (
                  <div class="row">
                    <button type="button" class="small" onClick={() => setEditing(n.id)}>Edit</button>
                    <button type="button" class="small" onClick={() => setDeleting(n.id)}>Delete</button>
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
