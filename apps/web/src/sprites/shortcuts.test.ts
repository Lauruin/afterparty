import { describe, expect, it } from 'vitest'
import { type KeyLike, resolveShortcut } from './shortcuts.ts'

const key = (k: string, extra: Partial<KeyLike> = {}): KeyLike => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...extra,
})

describe('resolveShortcut', () => {
  it('maps tool letters in both cases', () => {
    expect(resolveShortcut(key('b'))).toEqual({ type: 'tool', tool: 'pencil' })
    expect(resolveShortcut(key('E'))).toEqual({ type: 'tool', tool: 'eraser' })
    expect(resolveShortcut(key('g'))).toEqual({ type: 'tool', tool: 'fill' })
    expect(resolveShortcut(key('i'))).toEqual({ type: 'tool', tool: 'picker' })
  })

  it('swaps colours, changes brush size, toggles mirror', () => {
    expect(resolveShortcut(key('x'))).toEqual({ type: 'swap' })
    expect(resolveShortcut(key('['))).toEqual({ type: 'brush', delta: -1 })
    expect(resolveShortcut(key(']'))).toEqual({ type: 'brush', delta: 1 })
    expect(resolveShortcut(key('m'))).toEqual({ type: 'mirror' })
  })

  it('handles undo and redo with Ctrl and Cmd', () => {
    expect(resolveShortcut(key('z', { ctrlKey: true }))).toEqual({ type: 'undo' })
    expect(resolveShortcut(key('z', { metaKey: true }))).toEqual({ type: 'undo' })
    expect(resolveShortcut(key('Z', { ctrlKey: true, shiftKey: true }))).toEqual({ type: 'redo' })
    expect(resolveShortcut(key('y', { ctrlKey: true }))).toEqual({ type: 'redo' })
  })

  it('ignores other combinations', () => {
    expect(resolveShortcut(key('b', { ctrlKey: true }))).toBeNull()
    expect(resolveShortcut(key('b', { altKey: true }))).toBeNull()
    expect(resolveShortcut(key('q'))).toBeNull()
  })
})
