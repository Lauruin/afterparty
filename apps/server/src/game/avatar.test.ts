import { createRng } from '@afterparty/engine'
import { describe, expect, it } from 'vitest'
import { AVATAR_ACCESSORIES, AVATAR_COLORS, randomAvatar } from './avatar.ts'

describe('randomAvatar', () => {
  it('returns JSON {color, accessory} from the fixed palettes', () => {
    const rng = createRng(1)
    for (let i = 0; i < 50; i++) {
      const a = JSON.parse(randomAvatar(() => rng.next()))
      expect(Object.keys(a).sort()).toEqual(['accessory', 'color'])
      expect(AVATAR_COLORS).toContain(a.color)
      expect(AVATAR_ACCESSORIES).toContain(a.accessory)
    }
    expect(AVATAR_ACCESSORIES).toHaveLength(18)
  })

  it('avoids taken combinations while free ones exist', () => {
    const rng = createRng(2)
    const taken = new Set<string>()
    const total = AVATAR_COLORS.length * AVATAR_ACCESSORIES.length
    for (let i = 0; i < total; i++) taken.add(randomAvatar(() => rng.next(), taken))
    expect(taken.size).toBe(total)
    // all taken: still returns a valid avatar
    expect(taken.has(randomAvatar(() => rng.next(), taken))).toBe(true)
  })

  it('never returns the current avatar on reroll', () => {
    const rng = createRng(3)
    const current = randomAvatar(() => rng.next())
    for (let i = 0; i < 100; i++)
      expect(randomAvatar(() => rng.next(), new Set(), current)).not.toBe(current)
  })

  it('only picks allowed looks (the unlocks of an account)', () => {
    const rng = createRng(4)
    const allowed = (a: { color: string; accessory: string }) =>
      a.color === '#E69F00' && (a.accessory === 'cap' || a.accessory === 'bow')
    for (let i = 0; i < 30; i++) {
      const a = JSON.parse(randomAvatar(() => rng.next(), new Set(), undefined, allowed))
      expect(allowed(a)).toBe(true)
    }
    const only = JSON.stringify({ color: '#E69F00', accessory: 'cap' })
    expect(randomAvatar(() => 0, new Set(), only, allowed)).toBe(
      JSON.stringify({ color: '#E69F00', accessory: 'bow' }),
    )
  })
})
