import { useEffect, useRef, useState } from 'preact/hooks'
import { recordResponse, skillStatuses } from '../domain/engine/engine'
import { SPEECH_FORMATS } from '../domain/engine/analysis'
import { registerAllTemplates } from '../domain/items'
import { zones } from '../domain/profile/derive'
import { SKILLS } from '../domain/skillmap'
import type { Response, StrandId } from '../domain/types'
import { hashPin, openDb } from '../storage/db'
import type { Profile, Repo } from '../storage/db'
import { speak, speechAvailable } from './speech'
import { Progress } from './student/Progress'
import { Question } from './student/Question'
import { SessionEnd } from './student/SessionEnd'
import { Setup } from './student/Setup'
import { ImportBackup } from './teacher/Backup'
import { Pin } from './teacher/Pin'
import { applyRecheckResult, recheckResult } from './teacher/rechecks'
import { TeacherShell } from './teacher/TeacherShell'
import { DEFAULT_SETTINGS, advance, buildResponse, engineState, newId, responseId, sessionDots, sessionOver, withBaseline, withSkillBaselines } from './student/session'

type Screen = 'loading' | 'setup' | 'home' | 'question' | 'break' | 'end' | 'progress' | 'teacher'

interface Props { repo?: Repo }

/** Ruling R32: answers within this long of a question being shown are ignored (a double-tap's second tap lands on the next question). */
export const ANSWER_GUARD_MS = 400

const strandOf = (r: Response): StrandId => SKILLS.find(s => s.id === r.item.skillId)?.strand ?? 'numberSense'
const seenKey = (p: Profile): string => `progress-seen:${p.studentId}`
/** Ruling R33: the saved question comes from a template the teacher flagged after it was saved. */
const staleForFlags = (p: Profile): boolean => !!p.pending && p.flags.some(f => f.templateId === p.pending!.item.templateId)

/** Settings → body classes (text-large, text-xl, font-dyslexia, contrast-high, reduced-motion). */
function applyBodyClasses(p: Profile | null): void {
  const s = p?.settings
  const want: Record<string, boolean> = {
    'text-large': s?.textSize === 'large', 'text-xl': s?.textSize === 'xl', 'font-dyslexia': s?.font === 'dyslexia',
    'contrast-high': s?.contrast === 'high', 'reduced-motion': !!s?.reducedMotion,
  }
  for (const [c, on] of Object.entries(want)) document.body.classList.toggle(c, on)
}

export function App({ repo: given }: Props) {
  const [repo, setRepo] = useState<Repo | null>(null)
  const [screen, setScreen] = useState<Screen>('loading')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [responses, setResponses] = useState<Response[]>([])
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [speechOff, setSpeechOff] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [newlyCanDo, setNewlyCanDo] = useState<Set<string>>(new Set())
  /** The teacher PIN session lives only here, in memory: a reload or leaving teacher mode locks it again. */
  const [teacherUnlocked, setTeacherUnlocked] = useState(false)
  const busyRef = useRef(false)
  const session = useRef({ id: '', startedAt: 0, lastBreakAt: 0 })
  const shownAt = useRef(Date.now())

  useEffect(() => { void load() }, [])

  async function load(): Promise<void> {
    try {
      registerAllTemplates()
      const r = repo ?? given ?? (await openDb())
      let p = await r.getProfile()
      setRepo(r)
      if (!p) { setScreen('setup'); return }
      // Ruling R13: record whether this device can speak, so the engine skips speech formats without voices.
      const avail = await speechAvailable()
      if (p.settings.speechAvailable !== avail) { p = { ...p, settings: { ...p.settings, speechAvailable: avail } }; await r.saveProfile(p) }
      const rs = await r.responses() // in answer order
      setResponses(rs)
      if (p.pending && (staleForFlags(p) || (!avail && SPEECH_FORMATS.includes(p.pending.item.format)))) {
        // Ruling R25: a speech item saved while voices existed can't be answered now; move on to the next step.
        // Ruling R33: so is a question whose template the teacher has since flagged.
        const now = Date.now()
        session.current = { id: newId(), startedAt: now, lastBreakAt: now }
        p = advance({ ...p, pending: null }, engineState(p, rs, now), session.current.id)
        await r.saveProfile(p)
        setProfile(p)
        setScreen(p.pending ? 'question' : 'home')
        return
      }
      if (p.pending) {
        // Resume on exactly the saved question; never regenerate it. The same sitting continues if its last answer
        // is recent; otherwise (e.g. the next day) a new sitting starts on that same question.
        const now = Date.now()
        const mine = rs.filter(x => x.sessionId === p!.pending!.sessionId).map(x => x.at)
        if (mine.length && now - Math.max(...mine) < p.settings.sessionMinutes * 60_000) {
          session.current = { id: p.pending.sessionId, startedAt: Math.min(...mine), lastBreakAt: Math.min(...mine) }
        } else {
          session.current = { id: newId(), startedAt: now, lastBreakAt: now }
          p = { ...p, pending: { ...p.pending, sessionId: session.current.id } }
          await r.saveProfile(p)
        }
        setProfile(p)
        setScreen('question')
        return
      }
      setProfile(p)
      setScreen('home')
    } catch {
      setLoadError(true)
    }
  }

  /** A backup replaced this Chromebook's data: lock teacher mode and load everything again. */
  function reload(): void {
    setTeacherUnlocked(false)
    setProfile(null)
    setResponses([])
    setScreen('loading')
    void load()
  }

  /** Teacher changes show at once; if the save fails, the stored profile is shown again and the error passed on. */
  async function saveTeacherProfile(p: Profile): Promise<void> {
    setProfile(p)
    try {
      await repo!.saveProfile(p)
    } catch (e) {
      const stored = await repo!.getProfile().catch(() => null)
      if (stored) setProfile(stored)
      throw e
    }
  }

  /** Ruling R33: if the teacher flagged the saved question's template, the student gets a fresh question instead. */
  async function leaveTeacher(): Promise<void> {
    setTeacherUnlocked(false)
    if (repo && profile?.pending && staleForFlags(profile)) {
      const p = advance({ ...profile, pending: null }, engineState(profile, responses, Date.now()), profile.pending.sessionId)
      try {
        await repo.saveProfile(p)
        setProfile(p)
      } catch { /* the stored question stays; the next load replaces it */ }
    }
    setScreen('home')
  }

  useEffect(() => applyBodyClasses(profile), [profile?.settings])
  useEffect(() => { if (screen === 'question') shownAt.current = Date.now() }, [screen, profile?.pending?.item.id])

  const thisSession = responses.filter(r => r.sessionId === session.current.id)
  const tower = thisSession.map(strandOf)

  async function createProfile(name: string, pin: string): Promise<void> {
    const p: Profile = {
      schema: 1, studentId: newId(), name, createdAt: Date.now(), pinHash: await hashPin(pin),
      settings: { ...DEFAULT_SETTINGS, speechAvailable: await speechAvailable() },
      learningNow: [], manualZones: {}, slipped: [], notes: [], teacherChecks: [], queue: [], flags: [],
      baselineAt: null, lastExportAt: null, pending: null,
    }
    await repo!.saveProfile(p)
    setProfile(p)
    setScreen('home')
  }

  async function startSession(): Promise<void> {
    if (!repo || !profile || busyRef.current) return
    const now = Date.now()
    session.current = { id: newId(), startedAt: now, lastBreakAt: now }
    const p = profile.pending
      ? { ...profile, pending: { ...profile.pending, sessionId: session.current.id } }
      : advance(profile, engineState(profile, responses, now), session.current.id)
    await repo.saveProfile(p)
    setProfile(p)
    setScreen(p.pending ? 'question' : 'end')
  }

  async function answer(givenAnswer: string | null): Promise<void> {
    // Double-tap guard: the ref flips before any await, so a second tap in the same frame is ignored. Ruling R32: a
    // second tap that lands on the next question (100–300 ms later) is ignored too, by the time since it was shown.
    if (busyRef.current || !repo || !profile?.pending) return
    // A clock corrected backwards makes the gap negative; never let that block answers.
    const sinceShown = Date.now() - shownAt.current
    if (sinceShown >= 0 && sinceShown < ANSWER_GUARD_MS) return
    busyRef.current = true
    setBusy(true)
    setSaveError(false)
    try {
      const { item, context = 'diagnostic' } = profile.pending
      const at = Date.now()
      const r = buildResponse(item, context, givenAnswer, Math.max(0, at - shownAt.current), at, session.current.id, responseId(responses.length))
      // Ruling R24: work out the next state first, then save the answer, the queue and the next question in one
      // transaction. If it fails nothing was saved, so "please answer again" is true and nothing here has changed.
      const before = engineState(profile, responses, at)
      const state = recordResponse(before, r)
      // Ruling R26: a finished recheck flags a slipped skill or notes a move to Can do for the teacher.
      const result = recheckResult(before, state, r)
      // Spec §9a: per-skill baselines ride in the same profile write as the answer.
      const advanced = advance(result ? applyRecheckResult(profile, result, at) : profile, state, session.current.id)
      const next = withBaseline(withSkillBaselines(advanced, state, r), state, r)
      await repo.commitAnswer(r, next)
      // The next question counts as shown from now (the shownAt effect runs only after it renders).
      shownAt.current = Date.now()
      setResponses(state.responses)
      setProfile(next)
      const answered = state.responses.filter(x => x.sessionId === session.current.id).length
      const breakMs = (next.settings.breakEveryMinutes ?? 0) * 60_000
      if (!next.pending || sessionOver(answered, session.current.startedAt, at, next.settings)) setScreen('end')
      else if (breakMs > 0 && at - session.current.lastBreakAt >= breakMs) { session.current.lastBreakAt = at; setScreen('break') }
    } catch {
      setSaveError(true)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  function progressZones(p: Profile) {
    const st = skillStatuses(engineState(p, responses, Date.now()))
    return { st, z: zones(st, p.learningNow, p.manualZones) }
  }

  /** Skills that reached Can do since the last progress view snap in (none on the very first view). */
  function openProgress(p: Profile): void {
    const { z } = progressZones(p)
    const canDo = Object.keys(z).filter(id => z[id] === 'canDo')
    let seen: string[] | null = null
    try { seen = JSON.parse(localStorage.getItem(seenKey(p)) ?? 'null') as string[] | null } catch { /* treat as first view */ }
    setNewlyCanDo(new Set(seen ? canDo.filter(id => !seen!.includes(id)) : []))
    try { localStorage.setItem(seenKey(p), JSON.stringify(canDo)) } catch { /* storage unavailable: no animation next time */ }
    setScreen('progress')
  }

  async function speakText(text: string): Promise<void> {
    if ((await speak(text)) === 'unavailable') setSpeechOff(true)
  }

  if (loadError) return <main class="center"><h1>This app couldn’t open its saved data.</h1><p>Ask your teacher for help.</p></main>
  if (screen === 'loading' || !repo) return <main class="center" aria-busy="true"><p>Loading…</p></main>
  if (screen === 'setup' || !profile) return <Setup onSave={createProfile} restore={<ImportBackup repo={repo} current={null} onImported={reload} />} />

  switch (screen) {
    case 'question':
      return profile.pending
        ? <Question item={profile.pending.item} settings={profile.settings} busy={busy} tower={tower} speechUnavailable={speechOff}
            saveError={saveError} onSpeak={t => void speakText(t)} onAnswer={g => void answer(g)} onStop={() => setScreen('end')} />
        : <main class="center"><p>Loading…</p></main>
    case 'break':
      return (
        <main class="center break">
          <h1>Time for a short break.</h1>
          <p>Stand up, stretch, or get some water. Come back when you’re ready.</p>
          <button type="button" class="primary" onClick={() => setScreen('question')}>Keep going</button>
        </main>
      )
    case 'end': {
      const st = skillStatuses(engineState(profile, responses, Date.now()))
      return (
        <SessionEnd tower={tower} mastered={SKILLS.filter(s => st.get(s.id) === 'mastered').map(s => s.id)}
          dots={sessionDots(responses, session.current.id, !profile.pending)} finished={!profile.pending}
          reducedMotion={profile.settings.reducedMotion} onDone={() => setScreen('home')} />
      )
    }
    case 'progress': {
      const { z, st } = progressZones(profile)
      const canDo = Object.keys(z).filter(id => z[id] === 'canDo')
      return <Progress zones={z} assumed={new Set(canDo.filter(id => st.get(id) === 'assumed'))} newlyCanDo={newlyCanDo}
        reducedMotion={profile.settings.reducedMotion} settings={profile.settings} onBack={() => setScreen('home')} />
    }
    case 'teacher':
      return teacherUnlocked
        ? <TeacherShell repo={repo} profile={profile} responses={responses} onSave={saveTeacherProfile} onImported={reload}
            onLeave={() => void leaveTeacher()} />
        : <Pin pinHash={profile.pinHash} onUnlock={() => setTeacherUnlocked(true)} onBack={() => setScreen('home')} />
    default:
      return (
        <main class="center home">
          <h1>Welcome, {profile.name}.</h1>
          <p>Answer what you can. If you haven’t learned something yet, that’s fine. Tap “I don’t know this yet” and move on.</p>
          <button type="button" class="primary big" onClick={() => void startSession()}>Start</button>
          <button type="button" class="secondary" onClick={() => openProgress(profile)}>My progress</button>
          <button type="button" class="teacher-link" onClick={() => setScreen('teacher')}>Teacher</button>
        </main>
      )
  }
}
