import { describe, expect, it } from 'vitest'
import {
  defaultTtsSettings,
  normalizeServerUrl,
  parseTtsSettings,
  serializeTtsSettings,
  speechEndpoint,
  toTtsLanguage,
} from './settings.ts'

describe('normalizeServerUrl', () => {
  it('accepts http(s) and strips trailing slash, query and speech path', () => {
    expect(normalizeServerUrl(' http://localhost:8880/ ')).toBe('http://localhost:8880')
    expect(normalizeServerUrl('http://localhost:8880/v1/audio/speech')).toBe(
      'http://localhost:8880',
    )
    expect(normalizeServerUrl('https://tts.lan/api/v1?x=1#h')).toBe('https://tts.lan/api')
  })
  it('rejects empty, non-http and garbage', () => {
    for (const bad of ['', '  ', 'localhost:8880', 'ftp://x', 'javascript:alert(1)', 'not a url'])
      expect(normalizeServerUrl(bad)).toBeNull()
  })
  it('builds the endpoint', () => {
    expect(speechEndpoint('http://h:1')).toBe('http://h:1/v1/audio/speech')
  })
})

describe('parseTtsSettings', () => {
  it('returns defaults for null, broken JSON and non-objects', () => {
    for (const raw of [null, '', '{', '[]', '42', 'null'])
      expect(parseTtsSettings(raw)).toEqual(defaultTtsSettings())
  })
  it('is off by default', () => {
    expect(defaultTtsSettings().enabled).toBe(false)
  })
  it('round-trips', () => {
    const s = defaultTtsSettings()
    s.enabled = true
    s.volume = 0.3
    s.serverUrl = 'http://localhost:8880'
    s.voices.de.server = 'Vivian'
    expect(parseTtsSettings(serializeTtsSettings(s))).toEqual(s)
  })
  it('clamps volume and keeps good fields next to bad ones', () => {
    const s = parseTtsSettings(
      JSON.stringify({ enabled: true, volume: 7, serverUrl: 'nope', model: 5, voices: { de: 3 } }),
    )
    expect(s.enabled).toBe(true)
    expect(s.volume).toBe(1)
    expect(s.serverUrl).toBe('')
    expect(s.model).toBe('tts-1')
    expect(s.voices.de).toEqual({ robot: '', server: '' })
  })
  it('falls back to the default volume for NaN-like input and negative clamps to 0', () => {
    expect(parseTtsSettings('{"volume":"loud"}').volume).toBe(0.8)
    expect(parseTtsSettings('{"volume":-2}').volume).toBe(0)
  })
  it('limits string lengths', () => {
    const s = parseTtsSettings(JSON.stringify({ model: 'x'.repeat(500) }))
    expect(s.model.length).toBe(100)
  })
})

describe('toTtsLanguage', () => {
  it('maps regional tags and falls back to English', () => {
    expect(toTtsLanguage('de-AT')).toBe('de')
    expect(toTtsLanguage('DE_ch')).toBe('de')
    expect(toTtsLanguage('fr')).toBe('en')
    expect(toTtsLanguage(undefined)).toBe('en')
  })
})
