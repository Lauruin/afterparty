import { describe, expect, it } from 'vitest'
import { parseJson, slideUrl, toSnapshot } from './snapshot.ts'

describe('snapshot', () => {
  it('converts state JSON defensively', () => {
    const s = toSnapshot({
      code: 'ABCD',
      phase: 'round',
      players: {
        p1: {
          id: 'p1',
          name: 'Ann',
          avatar: '{}',
          score: 10,
          connected: true,
          team: '',
          drawn: 2,
          drawnKind: 'body',
          coins: 12,
        },
      },
    })
    expect(s.players[0]?.drawn).toBe(2)
    expect(s.players[0]?.drawnKind).toBe('body')
    expect(s.players[0]?.coins).toBe(12)
    expect(s.players).toHaveLength(1)
    expect(s.players[0]?.score).toBe(10)
    expect(toSnapshot(null).phase).toBe('lobby')
    expect(toSnapshot(null).spritePack).toBe('')
  })
  it('reads the sprite pack id from the synced state', () => {
    expect(toSnapshot({ spritePack: 'my-pack' }).spritePack).toBe('my-pack')
    expect(toSnapshot({ spritePack: 7 }).spritePack).toBe('')
    expect(toSnapshot(null).theme).toBe('')
    expect(toSnapshot({ theme: 'clean' }).theme).toBe('clean')
    expect(toSnapshot({ theme: 3 }).theme).toBe('')
  })
  it('reads the live pace, 1 when missing (T7.16)', () => {
    expect(toSnapshot({ pace: 1.5 }).pace).toBe(1.5)
    expect(toSnapshot(null).pace).toBe(1)
    expect(toSnapshot({ pace: 'x' }).pace).toBe(1)
  })
  it('parses JSON and builds slide URLs', () => {
    expect(parseJson<{ a: number }>('{"a":1}')?.a).toBe(1)
    expect(parseJson('nope')).toBeNull()
    expect(slideUrl('my-pack', 3)).toBe('/packs/my-pack/slides/003.png')
    expect(slideUrl('my-pack', 12, 'small')).toBe('/packs/my-pack/slides/012.webp')
  })
})
