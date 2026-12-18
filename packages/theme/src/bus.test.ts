import { describe, expect, it } from 'vitest'
import { createBus } from './bus.ts'

describe('bus', () => {
  it('delivers, remembers and unsubscribes', () => {
    const bus = createBus<{ a: number }>()
    const got: number[] = []
    const off = bus.on('a', (n) => got.push(n))
    bus.emit('a', 1)
    off()
    bus.emit('a', 2)
    expect(got).toEqual([1])
    expect(bus.last('a')).toBe(2)
  })
})
