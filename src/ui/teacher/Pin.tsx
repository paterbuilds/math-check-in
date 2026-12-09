import { useState } from 'preact/hooks'
import { checkPin } from '../../storage/db'

interface Props { pinHash: string; onUnlock: () => void; onBack: () => void }

/** The teacher PIN gate. Unlocking only flips in-memory state in the app; a reload locks teacher mode again. */
export function Pin({ pinHash, onUnlock, onBack }: Props) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  const submit = async (e: Event): Promise<void> => {
    e.preventDefault()
    if (checking) return
    setChecking(true)
    const ok = await checkPin(pin, pinHash).catch(() => false)
    setChecking(false)
    if (ok) { onUnlock(); return }
    setPin('')
    setError('That PIN doesn’t match.')
  }

  return (
    <main class="center pin">
      <h1>Teacher mode</h1>
      <form onSubmit={submit}>
        <label>Teacher PIN
          <input type="password" inputMode="numeric" maxLength={4} autoComplete="off" value={pin}
            onInput={e => setPin((e.currentTarget as HTMLInputElement).value)} />
        </label>
        {error && <p class="quiet" role="alert">{error}</p>}
        <div class="row">
          <button type="submit" class="primary" disabled={checking}>Unlock</button>
          <button type="button" class="secondary" onClick={onBack}>Back</button>
        </div>
      </form>
    </main>
  )
}
