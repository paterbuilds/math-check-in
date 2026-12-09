import { useRef, useState } from 'preact/hooks'
import type { Response } from '../../domain/types'
import { needsBackupReminder } from '../../storage/db'
import type { Profile as StudentProfile, Repo } from '../../storage/db'
import { ExportBackup, ImportBackup } from './Backup'
import { Flags } from './Flags'
import { Notes } from './Notes'
import { Preview } from './Preview'
import { Profile } from './Profile'
import { Recheck } from './Recheck'
import { Settings } from './Settings'
import { SkillDetail } from './SkillDetail'
import { TeacherChecks } from './TeacherChecks'
import { teacherView } from './view'

/** Teacher tabs. */
export type TeacherTab = 'profile' | 'notes' | 'checks' | 'recheck' | 'preview' | 'flags' | 'settings' | 'backup'

const TABS: [TeacherTab, string][] = [
  ['profile', 'Profile'], ['notes', 'Notes'], ['checks', 'Teacher checks'], ['recheck', 'Recheck a skill'], ['preview', 'Preview'], ['flags', 'Flags'],
  ['settings', 'Settings'], ['backup', 'Export'],
]

interface Props {
  repo: Repo
  profile: StudentProfile
  responses: Response[]
  /** Shows the profile at once and saves it; rejects (after restoring the saved copy) if the save fails. */
  onSave: (p: StudentProfile) => Promise<void>
  /** A backup replaced this Chromebook's data: the app reloads everything (and locks teacher mode). */
  onImported: () => void
  onLeave: () => void
}

/** Teacher mode: header (student name, tabs, backup reminder) and the current tab. Only rendered behind the PIN. */
export function TeacherShell({ repo, profile, responses, onSave, onImported, onLeave }: Props) {
  const [tab, setTab] = useState<TeacherTab>('profile')
  const [skill, setSkill] = useState<string | null>(null)
  const [saveError, setSaveError] = useState(false)
  const now = Date.now()
  // Updates build on the newest profile, even when several land before the next render.
  const latest = useRef(profile)
  latest.current = profile
  const update = (fn: (p: StudentProfile) => StudentProfile): Promise<void> => {
    const next = fn(latest.current)
    latest.current = next
    setSaveError(false)
    return onSave(next).catch(e => { setSaveError(true); throw e })
  }
  const save = (fn: (p: StudentProfile) => StudentProfile): void => { update(fn).catch(() => {}) }
  const go = (t: TeacherTab): void => { setTab(t); setSkill(null) }
  const view = tab === 'profile' ? teacherView(profile, responses, now) : null

  return (
    <main class="teacher">
      <header class="t-header">
        <h1>{profile.name}</h1>
        <nav aria-label="Teacher">
          {TABS.map(([t, label]) => (
            <button key={t} type="button" class={tab === t ? 'tab active' : 'tab'} aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}>{label}</button>
          ))}
          <button type="button" class="tab leave" onClick={onLeave}>Leave teacher mode</button>
        </nav>
      </header>
      {needsBackupReminder(profile, now) && tab !== 'backup' && (
        <div class="banner" role="status">
          <span>{profile.lastExportAt === null ? 'This student’s data has never been backed up.' : 'The last backup is more than 14 days old.'}</span>
          <button type="button" class="small" onClick={() => go('backup')}>Export now</button>
        </div>
      )}
      {saveError && <p class="banner" role="alert">That change didn’t save. Please try again.</p>}
      {tab === 'profile' && view && (skill
        ? <SkillDetail profile={profile} responses={responses} view={view} skillId={skill} onUpdate={save} onBack={() => setSkill(null)} />
        : <Profile profile={profile} view={view} onUpdate={save} onOpen={setSkill} />)}
      {tab === 'notes' && <Notes profile={profile} onUpdate={save} now={Date.now} />}
      {tab === 'checks' && <TeacherChecks profile={profile} onUpdate={save} now={Date.now} />}
      {tab === 'recheck' && <Recheck profile={profile} onUpdate={save} />}
      {tab === 'preview' && <Preview profile={profile} onUpdate={save} now={Date.now} />}
      {tab === 'flags' && <Flags profile={profile} onUpdate={save} />}
      {tab === 'settings' && <Settings profile={profile} onUpdate={save} onSave={update} />}
      {tab === 'backup' && (
        <div class="backup">
          <h2>Export and import</h2>
          <ExportBackup repo={repo} profile={profile} onUpdate={update} now={Date.now} />
          <ImportBackup repo={repo} current={profile} onImported={onImported} />
        </div>
      )}
    </main>
  )
}
