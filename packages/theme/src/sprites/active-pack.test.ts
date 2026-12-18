import { emptyPack } from '@afterparty/sprites'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getActiveSpritePack, setActiveSpritePack, subscribeSpritePack } from './active-pack.ts'

afterEach(() => setActiveSpritePack(null))

describe('active sprite pack', () => {
  it('stores and clears the pack', () => {
    expect(getActiveSpritePack()).toBeNull()
    const p = emptyPack('a', 'A', 16)
    setActiveSpritePack(p)
    expect(getActiveSpritePack()).toBe(p)
    setActiveSpritePack(null)
    expect(getActiveSpritePack()).toBeNull()
  })

  it('notifies subscribers on change only, and unsubscribes', () => {
    const fn = vi.fn()
    const off = subscribeSpritePack(fn)
    const p = emptyPack('a', 'A', 16)
    setActiveSpritePack(p)
    setActiveSpritePack(p)
    expect(fn).toHaveBeenCalledTimes(1)
    off()
    setActiveSpritePack(null)
    expect(fn).toHaveBeenCalledTimes(1)
  })
})
