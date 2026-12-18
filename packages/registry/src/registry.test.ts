import { MODE_CATALOGUE } from '@afterparty/engine'
import { describe, expect, it } from 'vitest'
import { botFactories } from './bots.ts'
import { directorModes, serverModes } from './server.ts'
import { modeStrings } from './web.ts'

describe('registry', () => {
  it('registers every implemented mode on all sides with matching metadata', () => {
    for (const m of serverModes) {
      const cat = MODE_CATALOGUE.find((c) => c.id === m.meta.id)
      expect(cat, m.meta.id).toBeDefined()
      expect(botFactories[m.meta.id], `bot for ${m.meta.id}`).toBeDefined()
      expect(modeStrings.en[m.meta.id], `en strings for ${m.meta.id}`).toBeDefined()
      expect(Object.keys(modeStrings.de[m.meta.id] ?? {}).sort()).toEqual(
        Object.keys(modeStrings.en[m.meta.id] ?? {}).sort(),
      )
      expect(modeStrings.en[m.meta.id]?.title).toBeTruthy()
      expect(modeStrings.en[m.meta.id]?.rules).toBeTruthy()
    }
    expect(directorModes.filter((m) => m.implemented).map((m) => m.id)).toEqual(
      serverModes
        .map((m) => m.meta.id)
        .sort(
          (a, b) =>
            MODE_CATALOGUE.findIndex((c) => c.id === a) -
            MODE_CATALOGUE.findIndex((c) => c.id === b),
        ),
    )
  })
})
