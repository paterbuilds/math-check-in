import { useState } from 'preact/hooks'
import type { Profile, Repo } from '../../storage/db'
import { applyImport, exportData, parseImport } from '../../storage/exportImport'
import type { ExportFile } from '../../storage/exportImport'
import { formatDate } from './view'

const fileName = (p: Profile, at: number): string => {
  const d = new Date(at)
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return `math-check-in-${p.name.replace(/[^\p{L}\p{N}-]+/gu, '-')}-${ymd}.json`
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

interface ExportProps { repo: Repo; profile: Profile; onUpdate: (fn: (p: Profile) => Profile) => Promise<void>; now: () => number }

/** Download a backup file, optionally locked with a password. Ruling R22: a successful download sets lastExportAt. */
export function ExportBackup({ repo, profile, onUpdate, now }: ExportProps) {
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setStatus('')
    try {
      const at = now()
      download(await exportData(repo, password || undefined), fileName(profile, at))
      await onUpdate(p => ({ ...p, lastExportAt: at }))
      setStatus('Backup downloaded. Keep the file somewhere safe, like a USB drive or the school’s shared drive.')
    } catch {
      setStatus('The backup didn’t download. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Export">
      <h3>Export a backup</h3>
      <p class="quiet">{profile.lastExportAt === null ? 'No backup yet.' : `Last backup: ${formatDate(profile.lastExportAt)}.`}</p>
      <label>Password (optional)
        <input type="password" autoComplete="new-password" value={password} onInput={e => setPassword((e.currentTarget as HTMLInputElement).value)} />
      </label>
      {password && <p class="warning" role="note">If this password is lost, the backup can’t be opened. There is no way to recover it.</p>}
      <button type="button" class="primary" disabled={busy} onClick={() => void run()}>Download backup</button>
      {status && <p role="status">{status}</p>}
    </section>
  )
}

interface ImportProps { repo: Repo; current: Profile | null; onImported: () => void }

/**
 * Validate a backup file, then (if this Chromebook already has data) confirm before replacing it.
 * Nothing is written before validation passes and the teacher confirms.
 */
export function ImportBackup({ repo, current, onImported }: ImportProps) {
  const [file, setFile] = useState<File | null>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState<ExportFile | null>(null)
  const [busy, setBusy] = useState(false)

  const apply = async (data: ExportFile): Promise<void> => {
    setBusy(true)
    try {
      await applyImport(repo, data, 'replace')
      onImported()
    } catch {
      setError('The backup couldn’t be loaded. Nothing was changed.')
      setBusy(false)
    }
  }

  const check = async (): Promise<void> => {
    if (!file || busy) return
    setError('')
    setBusy(true)
    const parsed = await parseImport(file, password || undefined)
    setBusy(false)
    if (!parsed.ok) { setError(parsed.reason); return }
    if (current) setConfirm(parsed.data)
    else await apply(parsed.data)
  }

  if (confirm) {
    const question = confirm.studentId !== current?.studentId
      ? `Replace this Chromebook's data with ${confirm.profile.name}'s backup?`
      : `Replace this Chromebook's data with the backup from ${formatDate(confirm.exportedAt)}?`
    return (
      <section aria-label="Import" class="confirm">
        <h3>Import a backup</h3>
        <p role="alert">{question}</p>
        <div class="row">
          <button type="button" class="primary" disabled={busy} onClick={() => void apply(confirm)}>Replace</button>
          <button type="button" class="secondary" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button>
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
    )
  }

  return (
    <section aria-label="Import">
      <h3>Import a backup</h3>
      <label>Backup file
        <input type="file" accept=".json,application/json" onChange={e => { setFile((e.currentTarget as HTMLInputElement).files?.[0] ?? null); setError('') }} />
      </label>
      <label>Backup password (if it has one)
        <input type="password" autoComplete="off" value={password} onInput={e => setPassword((e.currentTarget as HTMLInputElement).value)} />
      </label>
      <button type="button" class="secondary" disabled={!file || busy} onClick={() => void check()}>Import</button>
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
