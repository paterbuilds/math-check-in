import { useState } from 'preact/hooks'
import type { StudentSettings } from '../../domain/types'
import { checkPin, hashPin } from '../../storage/db'
import type { Profile } from '../../storage/db'

interface Props {
  profile: Profile
  onUpdate: (fn: (p: Profile) => Profile) => void
  /** Like onUpdate, but resolves once the change is saved (rejects if it didn't save). */
  onSave: (fn: (p: Profile) => Profile) => Promise<void>
}

type Opt<T> = [T, string][]

function Choice<T extends string | number>({ label, value, options, onChange, describedBy }: {
  label: string; value: T; options: Opt<T>; onChange: (v: T) => void; describedBy?: string
}) {
  return (
    <label>{label}
      <select value={String(value)} aria-describedby={describedBy} onChange={e => {
        const raw = (e.currentTarget as HTMLSelectElement).value
        onChange(options.find(([v]) => String(v) === raw)![0])
      }}>
        {options.map(([v, text]) => <option key={String(v)} value={String(v)}>{text}</option>)}
      </select>
    </label>
  )
}

/** The teacher may change the PIN: the current PIN first, then the new 4-digit PIN twice. */
function ChangePin({ profile, onSave }: Pick<Props, 'profile' | 'onSave'>) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [message, setMessage] = useState('')
  const [working, setWorking] = useState(false)
  const val = (f: (v: string) => void) => (e: Event): void => f((e.currentTarget as HTMLInputElement).value)

  const submit = async (e: Event): Promise<void> => {
    e.preventDefault()
    if (working) return
    setWorking(true)
    try {
      if (!(await checkPin(current, profile.pinHash).catch(() => false))) { setMessage('That isn’t the current PIN.'); return }
      if (!/^\d{4}$/.test(next)) { setMessage('The new PIN must be 4 digits.'); return }
      if (next !== again) { setMessage('The two new PINs don’t match.'); return }
      const pinHash = await hashPin(next)
      await onSave(p => ({ ...p, pinHash }))
      setCurrent(''); setNext(''); setAgain('')
      setMessage('PIN changed.')
    } catch {
      setMessage('The PIN didn’t change. Please try again.')
    } finally {
      setWorking(false)
    }
  }

  const pinInput = (value: string, set: (v: string) => void) =>
    <input type="password" inputMode="numeric" maxLength={4} autoComplete="off" value={value} onInput={val(set)} />

  return (
    <form class="change-pin" onSubmit={e => void submit(e)}>
      <h3>Change PIN</h3>
      <div class="form-grid">
        <label>Current PIN{pinInput(current, setCurrent)}</label>
        <label>New PIN (4 digits){pinInput(next, setNext)}</label>
        <label>Type the new PIN again{pinInput(again, setAgain)}</label>
      </div>
      {message && <p class="quiet" role="status">{message}</p>}
      <button type="submit" class="secondary" disabled={working}>Change PIN</button>
    </form>
  )
}

/** Every per-student setting (spec §9.6). Changes save at once. */
export function Settings({ profile, onUpdate, onSave }: Props) {
  const s = profile.settings
  const set = <K extends keyof StudentSettings>(k: K) => (v: StudentSettings[K]): void => onUpdate(p => ({ ...p, settings: { ...p.settings, [k]: v } }))
  const breakOpts: Opt<number> = [[0, 'No breaks'], [5, 'Every 5 minutes'], [10, 'Every 10 minutes'], [15, 'Every 15 minutes']]

  return (
    <div class="settings">
      <h2>Settings</h2>
      <div class="form-grid">
        <Choice label="Read aloud" value={s.readAloud} onChange={set('readAloud')}
          options={[['off', 'Off'], ['button', 'Speaker button'], ['auto', 'Read each question automatically']]} />
        <Choice label="Text size" value={s.textSize} onChange={set('textSize')}
          options={[['normal', 'Normal'], ['large', 'Large'], ['xl', 'Extra large']]} />
        <Choice label="Font" value={s.font} onChange={set('font')} options={[['default', 'Default'], ['dyslexia', 'Dyslexia-friendly']]} />
        <Choice label="Contrast" value={s.contrast} onChange={set('contrast')} options={[['normal', 'Normal'], ['high', 'High']]} />
        <Choice label="Answer choices" value={s.choices} onChange={set('choices')} options={[[4, '4'], [3, '3'], [2, '2']]} />
        <Choice label="Session length" value={s.sessionMinutes} onChange={set('sessionMinutes')}
          options={[...new Set([10, 15, 20, 25, 30, s.sessionMinutes])].sort((a, b) => a - b).map(m => [m, `${m} minutes`] as [number, string])} />
        <Choice label="Break reminder" value={s.breakEveryMinutes ?? 0} onChange={v => set('breakEveryMinutes')(v === 0 ? null : v)}
          options={breakOpts.some(([v]) => v === (s.breakEveryMinutes ?? 0)) ? breakOpts : [...breakOpts, [s.breakEveryMinutes!, `Every ${s.breakEveryMinutes} minutes`]]} />
        <Choice label="Fact time allowance" value={s.fluencyMultiplier} onChange={set('fluencyMultiplier')} describedBy="fact-time-note"
          options={[...new Set([1, 1.5, 2, 3, s.fluencyMultiplier])].sort((a, b) => a - b).map(m => [m, m === 1 ? 'Standard (3 seconds)' : `${m} times longer (${3 * m} seconds)`] as [number, string])} />
        <label class="check">
          <input type="checkbox" checked={s.reducedMotion} onChange={e => set('reducedMotion')((e.currentTarget as HTMLInputElement).checked)} />
          Reduced motion (no snap animations)
        </label>
      </div>
      <p class="quiet" id="fact-time-note">The time measured for each fact includes any time spent reading the question aloud.</p>
      <p class="quiet">Read-aloud voices on this Chromebook: {s.speechAvailable ? 'available' : 'not available'}. This is checked each time the app opens.</p>
      <ChangePin profile={profile} onSave={onSave} />
    </div>
  )
}
