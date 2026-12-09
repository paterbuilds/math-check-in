/** Browser text-to-speech (Chromebook voices work offline). Never throws. */

const synth = (): SpeechSynthesis | null =>
  typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis ? window.speechSynthesis : null

const voices = (s: SpeechSynthesis): SpeechSynthesisVoice[] => {
  try { return s.getVoices() ?? [] } catch { return [] }
}

/** True when at least one voice is installed. Voices often load late, so this waits up to 2 s for `voiceschanged`. */
export function speechAvailable(waitMs = 2000): Promise<boolean> {
  const s = synth()
  if (!s) return Promise.resolve(false)
  if (voices(s).length > 0) return Promise.resolve(true)
  return new Promise(resolve => {
    let done = false
    const finish = (): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      try { s.removeEventListener('voiceschanged', finish) } catch { /* ignore */ }
      resolve(voices(s).length > 0)
    }
    const timer = setTimeout(finish, waitMs)
    try { s.addEventListener('voiceschanged', finish) } catch { /* ignore: the timer still finishes */ }
  })
}

/** Reads text aloud, interrupting anything already being read. */
export async function speak(text: string): Promise<'ok' | 'unavailable'> {
  const s = synth()
  if (!s || typeof SpeechSynthesisUtterance === 'undefined' || voices(s).length === 0) return 'unavailable'
  try {
    s.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.rate = 0.95
    s.speak(u)
    return 'ok'
  } catch {
    return 'unavailable'
  }
}
