import { useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'

interface Props {
  onSave: (name: string, pin: string) => Promise<void>
  /** Restore from a backup instead (a replacement Chromebook). */
  restore?: ComponentChildren
}

/** First run, done by the teacher: the student's name and a 4-digit teacher PIN, typed twice. */
export function Setup({ onSave, restore }: Props) {
  const [restoring, setRestoring] = useState(false)
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (e: Event): Promise<void> => {
    e.preventDefault()
    if (saving) return
    if (name.trim() === '') return setError('Type the student’s first name.')
    if (!/^\d{4}$/.test(pin)) return setError('The PIN must be 4 digits.')
    if (pin !== pin2) return setError('The two PINs don’t match.')
    setError('')
    setSaving(true)
    try { await onSave(name.trim(), pin) } catch { setError('That didn’t save. Please try again.'); setSaving(false) }
  }
  const val = (set: (v: string) => void) => (e: Event) => set((e.currentTarget as HTMLInputElement).value)

  return (
    <main class="setup">
      <h1>Set up this Chromebook</h1>
      <p>For the teacher: enter the student’s name and choose a PIN for teacher mode.</p>
      <form onSubmit={submit}>
        <label>Student’s first name<input type="text" value={name} onInput={val(setName)} autoComplete="off" /></label>
        <label>Teacher PIN (4 digits)<input type="password" inputMode="numeric" maxLength={4} value={pin} onInput={val(setPin)} autoComplete="off" /></label>
        <label>Type the PIN again<input type="password" inputMode="numeric" maxLength={4} value={pin2} onInput={val(setPin2)} autoComplete="off" /></label>
        {error && <p class="quiet" role="alert">{error}</p>}
        <button type="submit" class="primary" disabled={saving}>Save</button>
      </form>
      {restore && (restoring ? restore
        : <button type="button" class="teacher-link" onClick={() => setRestoring(true)}>Restore from a backup</button>)}
    </main>
  )
}
