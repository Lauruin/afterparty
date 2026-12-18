import { describe, expect, it } from 'vitest'
import { createRobotEngine, pickVoice, ROBOT_PITCH, ROBOT_RATE, type SynthLike } from './robot.ts'

const voices = [
  { voiceURI: 'en-1', lang: 'en-US' },
  { voiceURI: 'de-1', lang: 'de-DE' },
  { voiceURI: 'de-2', lang: 'de_AT', default: true },
]

describe('pickVoice', () => {
  it('uses the preferred voice when it exists', () => {
    expect(pickVoice(voices, 'de', 'de-1')?.voiceURI).toBe('de-1')
  })
  it('falls back to the default voice of the language, then any of it', () => {
    expect(pickVoice(voices, 'de', 'gone')?.voiceURI).toBe('de-2')
    expect(pickVoice(voices, 'en', '')?.voiceURI).toBe('en-1')
  })
  it('returns null when no voice matches', () => {
    expect(pickVoice(voices, 'fr', '')).toBeNull()
    expect(pickVoice([], 'en', '')).toBeNull()
  })
})

describe('robot engine', () => {
  function fake() {
    const utterances: Array<Record<string, unknown>> = []
    let cancelled = 0
    const synth: SynthLike = {
      speak: (u) => void utterances.push(u as unknown as Record<string, unknown>),
      cancel: () => void cancelled++,
      getVoices: () => voices as unknown as SpeechSynthesisVoice[],
    }
    const make = (text: string) => ({ text }) as unknown as SpeechSynthesisUtterance
    return { synth, utterances, cancelled: () => cancelled, make }
  }

  it('sets the robot pitch/rate, language, volume and voice', async () => {
    const f = fake()
    const engine = createRobotEngine(f.synth, () => 'de-1', f.make)
    const p = engine.speak({ text: 'Hallo', lang: 'de', volume: 0.5 }, new AbortController().signal)
    const u = f.utterances[0] as Record<string, unknown> & { onend: () => void }
    expect(u).toMatchObject({
      text: 'Hallo',
      lang: 'de',
      pitch: ROBOT_PITCH,
      rate: ROBOT_RATE,
      volume: 0.5,
    })
    expect((u.voice as { voiceURI: string }).voiceURI).toBe('de-1')
    u.onend()
    await p
  })

  it('cancels the synthesis on abort and ignores cancel errors', async () => {
    const f = fake()
    const engine = createRobotEngine(f.synth, () => '', f.make)
    const ac = new AbortController()
    const p = engine.speak({ text: 'x', lang: 'en', volume: 1 }, ac.signal)
    ac.abort()
    await p
    expect(f.cancelled()).toBe(1)
    const p2 = engine.speak({ text: 'y', lang: 'en', volume: 1 }, new AbortController().signal)
    ;(f.utterances[1] as unknown as { onerror: (e: { error: string }) => void }).onerror({
      error: 'interrupted',
    })
    await p2
  })

  it('rejects on a real synthesis error', async () => {
    const f = fake()
    const engine = createRobotEngine(f.synth, () => '', f.make)
    const p = engine.speak({ text: 'x', lang: 'en', volume: 1 }, new AbortController().signal)
    ;(f.utterances[0] as unknown as { onerror: (e: { error: string }) => void }).onerror({
      error: 'synthesis-failed',
    })
    await expect(p).rejects.toThrow('synthesis-failed')
  })
})
