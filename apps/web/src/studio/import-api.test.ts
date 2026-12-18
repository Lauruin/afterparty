import { afterEach, describe, expect, it, vi } from 'vitest'
import { planImport } from './import.ts'
import { bundleUrl, fetchAgentPrompt, fetchImportDecks, submitImport } from './import-api.ts'

function mockFetch(status: number, body: unknown) {
  const spy = vi.fn(async () => new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', spy)
  return spy
}
afterEach(() => vi.unstubAllGlobals())

describe('import api', () => {
  it('lists decks and fetches the prompt for a slug', async () => {
    const spy = mockFetch(200, {
      decks: [{ slug: 'a', sourceFile: 'a.pdf', pageCount: 3, hasPack: false }],
    })
    expect(await fetchImportDecks()).toHaveLength(1)
    expect(spy).toHaveBeenCalledWith('/api/import/decks', undefined)
    mockFetch(200, { prompt: 'P', guideVersion: 1 })
    expect(await fetchAgentPrompt('my talk')).toBe('P')
  })
  it('builds the bundle link', () => {
    expect(bundleUrl('my-talk')).toBe('/api/import/bundle/my-talk')
  })
  it('posts files as json and surfaces the server error text', async () => {
    const file = Object.assign(new File(['{}'], 'pack.json'), {})
    const spy = mockFetch(200, {
      ok: true,
      committed: true,
      errors: [],
      warnings: [],
      stats: null,
      accepted: [],
      ignored: [],
    })
    const r = await submitImport('t', planImport([file]), false)
    expect(r.committed).toBe(true)
    const calls = spy.mock.calls as unknown as [string, RequestInit][]
    expect(calls[0]?.[0]).toBe('/api/import?slug=t&commit=1&replace=0')
    expect(JSON.parse(calls[0]?.[1].body as string)).toEqual({
      files: [{ name: 'pack.json', text: '{}' }],
    })
    mockFetch(409, { error: 'pack exists' })
    await expect(submitImport('t', planImport([file]), false)).rejects.toThrow('pack exists')
  })
  it('sends a zip as the raw body', async () => {
    const zip = new File(['x'], 'p.zip')
    const spy = mockFetch(200, { ok: true })
    await submitImport('t', planImport([zip]), true)
    const calls = spy.mock.calls as unknown as [string, RequestInit][]
    expect(calls[0]?.[1].headers).toEqual({ 'content-type': 'application/zip' })
    expect(calls[0]?.[0]).toContain('replace=1')
  })
})
