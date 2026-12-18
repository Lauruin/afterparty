import { describe, expect, it } from 'vitest'
import { copyText, type DocLike } from './clipboard.ts'

function fakeDoc(ok: boolean) {
  const log: string[] = []
  let value = ''
  const doc: DocLike = {
    body: { append: () => log.push('append') },
    createElement: () => ({
      get value() {
        return value
      },
      set value(v: string) {
        value = v
      },
      readOnly: false,
      style: {},
      setAttribute: () => {},
      select: () => log.push('select'),
      remove: () => log.push('remove'),
    }),
    execCommand: (cmd) => {
      log.push(cmd)
      return ok
    },
  }
  return { doc, log, text: () => value }
}

describe('copyText', () => {
  it('uses the async clipboard when there is one', async () => {
    const written: string[] = []
    const ok = await copyText('hi', { clipboard: { writeText: async (s) => void written.push(s) } })
    expect(ok).toBe(true)
    expect(written).toEqual(['hi'])
  })
  it('falls back to a textarea when the clipboard is missing (http)', async () => {
    const d = fakeDoc(true)
    expect(await copyText('hello', { doc: d.doc })).toBe(true)
    expect(d.text()).toBe('hello')
    expect(d.log).toEqual(['append', 'select', 'copy', 'remove'])
  })
  it('falls back when the clipboard rejects, and reports a failed fallback', async () => {
    const d = fakeDoc(false)
    const clipboard = {
      writeText: async () => {
        throw new Error('denied')
      },
    }
    expect(await copyText('x', { clipboard, doc: d.doc })).toBe(false)
    expect(d.log).toContain('remove')
  })
  it('is false without any way to copy', async () => {
    expect(await copyText('x', {})).toBe(false)
  })
})
