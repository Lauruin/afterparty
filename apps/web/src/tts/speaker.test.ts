import { describe, expect, it } from 'vitest'
import type { SpeechEngine } from './queue.ts'
import { defaultTtsSettings, type TtsSettings } from './settings.ts'
import { createSpeaker, SERVER_RETRY_MS } from './speaker.ts'

function setup(patch: Partial<TtsSettings> = {}, opts: { muted?: boolean } = {}) {
  const spoken: string[] = []
  let settings: TtsSettings = { ...defaultTtsSettings(), enabled: true, ...patch }
  let muted = opts.muted ?? false
  let serverFails = false
  let clock = 1000
  const fallbacks: unknown[] = []
  const robot: SpeechEngine = { speak: async (j) => void spoken.push(`robot:${j.lang}:${j.text}`) }
  const server: SpeechEngine = {
    speak: async (j) => {
      if (serverFails) throw new Error('down')
      spoken.push(`server:${j.lang}:${j.text}`)
    },
  }
  const speaker = createSpeaker({
    getSettings: () => settings,
    isMuted: () => muted,
    getLang: () => 'de',
    robot,
    server,
    onFallback: (e) => fallbacks.push(e),
    now: () => clock,
  })
  return {
    speaker,
    spoken,
    fallbacks,
    set: (p: Partial<TtsSettings>) => {
      settings = { ...settings, ...p }
    },
    mute: (m: boolean) => {
      muted = m
    },
    failServer: (f: boolean) => {
      serverFails = f
    },
    advance: (ms: number) => {
      clock += ms
    },
  }
}

describe('speaker', () => {
  it('says nothing when off, muted, silent or empty', async () => {
    const a = setup({ enabled: false })
    expect(await a.speaker.speak('Hi')).toBeNull()
    const b = setup({}, { muted: true })
    expect(await b.speaker.speak('Hi')).toBeNull()
    const c = setup({ volume: 0 })
    expect(await c.speaker.speak('Hi')).toBeNull()
    const d = setup()
    expect(await d.speaker.speak(' <br> ')).toBeNull()
    expect([...a.spoken, ...b.spoken, ...c.spoken, ...d.spoken]).toEqual([])
  })

  it('force speaks even when off and muted', async () => {
    const a = setup({ enabled: false }, { muted: true })
    await a.speaker.speak('Test', { force: true })
    expect(a.spoken).toEqual(['robot:de:Test'])
  })

  it('uses the robot without a server URL and the server with one', async () => {
    const a = setup()
    await a.speaker.speak('Hallo')
    expect(a.spoken).toEqual(['robot:de:Hallo'])
    a.set({ serverUrl: 'http://x' })
    await a.speaker.speak('Welt')
    expect(a.spoken).toEqual(['robot:de:Hallo', 'server:de:Welt'])
  })

  it('falls back to the robot when the server fails and retries it after a while', async () => {
    const a = setup({ serverUrl: 'http://x' })
    a.failServer(true)
    await a.speaker.speak('one')
    expect(a.spoken).toEqual(['robot:de:one'])
    expect(a.fallbacks).toHaveLength(1)
    a.failServer(false)
    await a.speaker.speak('two')
    expect(a.spoken.at(-1)).toBe('robot:de:two')
    a.advance(SERVER_RETRY_MS)
    await a.speaker.speak('three')
    expect(a.spoken.at(-1)).toBe('server:de:three')
  })

  it('engine "server" reports the error instead of falling back', async () => {
    const a = setup({ serverUrl: 'http://x' })
    a.failServer(true)
    const out = await a.speaker.speak('t', { force: true, engine: 'server' })
    expect(out?.status).toBe('failed')
    expect(a.spoken).toEqual([])
  })

  it('engine "robot" and lang override', async () => {
    const a = setup({ serverUrl: 'http://x' })
    await a.speaker.speak('t', { engine: 'robot', lang: 'en' })
    expect(a.spoken).toEqual(['robot:en:t'])
  })

  it('interrupt replaces what is playing', async () => {
    const spoken: string[] = []
    const aborted: string[] = []
    const never: SpeechEngine = {
      speak: (j, signal) =>
        new Promise<void>((resolve) => {
          spoken.push(j.text)
          signal.addEventListener('abort', () => {
            aborted.push(j.text)
            resolve()
          })
        }),
    }
    const speaker = createSpeaker({
      getSettings: () => ({ ...defaultTtsSettings(), enabled: true }),
      isMuted: () => false,
      getLang: () => 'en',
      robot: never,
      server: never,
    })
    void speaker.speak('old')
    const next = speaker.speak('new', { interrupt: true })
    await Promise.resolve()
    expect(aborted).toEqual(['old'])
    expect(spoken).toEqual(['old', 'new'])
    speaker.stop()
    expect((await next)?.status).toBe('stopped')
  })

  it('does not start the robot after an aborted server request', async () => {
    const spoken: string[] = []
    const server: SpeechEngine = {
      speak: (_j, signal) =>
        new Promise<void>((_res, rej) =>
          signal.addEventListener('abort', () => rej(new Error('aborted'))),
        ),
    }
    const robot: SpeechEngine = { speak: async (j) => void spoken.push(j.text) }
    const speaker = createSpeaker({
      getSettings: () => ({ ...defaultTtsSettings(), enabled: true, serverUrl: 'http://x' }),
      isMuted: () => false,
      getLang: () => 'en',
      robot,
      server,
    })
    const p = speaker.speak('q')
    await Promise.resolve()
    speaker.stop()
    expect((await p)?.status).toBe('stopped')
    await new Promise((r) => setTimeout(r, 0))
    expect(spoken).toEqual([])
  })
})
