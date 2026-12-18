import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  createServerEngine,
  fetchSpeech,
  speechRequestBody,
  TtsServerError,
} from './server-voice.ts'
import { defaultTtsSettings, type TtsSettings } from './settings.ts'

const job = { text: 'Hallo Welt', lang: 'de', volume: 1 }

let srv: Server
let base: string
let mode: 'ok' | 'error' | 'empty' | 'slow' = 'ok'
const seen: Array<{ method?: string; url?: string; type?: string; body: unknown }> = []

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((r) => {
    let b = ''
    req.on('data', (c) => {
      b += c
    })
    req.on('end', () => r(b))
  })
}

beforeAll(async () => {
  srv = createServer(async (req, res) => {
    const raw = await readBody(req)
    seen.push({
      method: req.method,
      url: req.url,
      type: req.headers['content-type'],
      body: JSON.parse(raw || 'null'),
    })
    if (mode === 'slow') return // never answer
    if (mode === 'error') {
      res.writeHead(500).end('x')
      return
    }
    res.writeHead(200, { 'content-type': 'audio/wav' })
    res.end(mode === 'empty' ? '' : Buffer.from('RIFFxxxxWAVE'))
  })
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => srv.close(() => r())))

const settings = (): TtsSettings => ({
  ...defaultTtsSettings(),
  serverUrl: base,
  model: 'tts-1-{lang}',
  voices: { en: { robot: '', server: '' }, de: { robot: '', server: 'Vivian' } },
})

describe('speechRequestBody', () => {
  it('fills model placeholder, voice, language and format', () => {
    expect(speechRequestBody(settings(), job)).toEqual({
      model: 'tts-1-de',
      input: 'Hallo Welt',
      voice: 'Vivian',
      language: 'de',
      response_format: 'wav',
    })
  })
  it('defaults the voice and language', () => {
    const b = speechRequestBody(settings(), { ...job, lang: 'en-GB' })
    expect(b.voice).toBe('alloy')
    expect(b.language).toBe('en')
  })
})

describe('fetchSpeech (local HTTP server)', () => {
  it('POSTs JSON to /v1/audio/speech and returns the audio', async () => {
    mode = 'ok'
    seen.length = 0
    const blob = await fetchSpeech(settings(), job, new AbortController().signal)
    expect(blob.size).toBeGreaterThan(0)
    expect(seen[0]).toMatchObject({
      method: 'POST',
      url: '/v1/audio/speech',
      type: 'application/json',
    })
    expect(seen[0]?.body).toMatchObject({ input: 'Hallo Welt', model: 'tts-1-de' })
  })
  it('maps failures to typed errors', async () => {
    const sig = () => new AbortController().signal
    mode = 'error'
    await expect(fetchSpeech(settings(), job, sig())).rejects.toMatchObject({
      kind: 'http',
      status: 500,
    })
    mode = 'empty'
    await expect(fetchSpeech(settings(), job, sig())).rejects.toMatchObject({ kind: 'empty' })
    mode = 'slow'
    await expect(fetchSpeech(settings(), job, sig(), fetch, 50)).rejects.toMatchObject({
      kind: 'timeout',
    })
    await expect(
      fetchSpeech({ ...settings(), serverUrl: 'http://127.0.0.1:1' }, job, sig()),
    ).rejects.toMatchObject({ kind: 'network' })
    await expect(fetchSpeech({ ...settings(), serverUrl: '' }, job, sig())).rejects.toBeInstanceOf(
      TtsServerError,
    )
  })
  it('rejects with the abort reason when stopped', async () => {
    mode = 'slow'
    const ac = new AbortController()
    const p = fetchSpeech(settings(), job, ac.signal)
    setTimeout(() => ac.abort(), 20)
    await expect(p).rejects.not.toBeInstanceOf(TtsServerError)
  })
})

describe('server engine', () => {
  it('fetches, then plays the blob at the job volume', async () => {
    mode = 'ok'
    const played: Array<{ size: number; volume: number }> = []
    const engine = createServerEngine(settings, async (blob, volume) => {
      played.push({ size: blob.size, volume })
    })
    await engine.speak({ ...job, volume: 0.4 }, new AbortController().signal)
    expect(played).toEqual([{ size: 12, volume: 0.4 }])
  })
  it('does not play when aborted after the fetch', async () => {
    mode = 'ok'
    const ac = new AbortController()
    let played = 0
    const engine = createServerEngine(
      settings,
      async () => void played++,
      async (...a) => {
        const r = await fetch(...a)
        ac.abort()
        return r
      },
    )
    await engine.speak(job, ac.signal).catch(() => undefined) // reading the body may reject with the abort
    expect(played).toBe(0)
  })
})
