// @vitest-environment jsdom
import { speak, speechAvailable } from '../../src/ui/speech'

function fakeSynth(initial: number) {
  let voices: unknown[] = Array.from({ length: initial }, () => ({}))
  const target = new EventTarget()
  const synth = {
    getVoices: () => voices,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    cancel: vi.fn(), speak: vi.fn(),
    load(n: number) { voices = Array.from({ length: n }, () => ({})); target.dispatchEvent(new Event('voiceschanged')) },
  }
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true })
  ;(globalThis as Record<string, unknown>).SpeechSynthesisUtterance = class { rate = 1; text: string; constructor(text: string) { this.text = text } }
  return synth
}

afterEach(() => {
  delete (window as unknown as Record<string, unknown>).speechSynthesis
  delete (globalThis as Record<string, unknown>).SpeechSynthesisUtterance
  vi.useRealTimers()
})

test('no speech API: unavailable, no crash', async () => {
  expect(await speechAvailable()).toBe(false)
  expect(await speak('hello')).toBe('unavailable')
})

test('voices that load late are waited for', async () => {
  const s = fakeSynth(0)
  const p = speechAvailable()
  setTimeout(() => s.load(2), 50)
  expect(await p).toBe(true)
  expect(await speak('hello')).toBe('ok')
  expect(s.speak).toHaveBeenCalledTimes(1)
})

test('no voices after 2 seconds: unavailable', async () => {
  vi.useFakeTimers()
  fakeSynth(0)
  const p = speechAvailable()
  vi.advanceTimersByTime(2000)
  expect(await p).toBe(false)
  expect(await speak('hello')).toBe('unavailable')
})
