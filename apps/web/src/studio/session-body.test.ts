import { PACE_STEPS } from '@afterparty/engine'
import { describe, expect, it } from 'vitest'
import {
  buildSessionBody,
  DEFAULT_FLAGS,
  type SessionSetupInput,
  TIME_PRESETS,
} from './session-body.ts'

const base: SessionSetupInput = {
  packSlug: 'demo',
  kind: 'auto',
  durationMin: 12,
  rounds: [],
  slides: [],
  timeScale: 1,
  flags: DEFAULT_FLAGS,
  spritePack: '',
  theme: 'scribble',
}

describe('buildSessionBody', () => {
  it('builds the auto body exactly', () => {
    expect(buildSessionBody(base)).toEqual({
      packSlug: 'demo',
      setup: {
        kind: 'auto',
        durationMin: 12,
        settings: {
          timeScale: 1,
          qteEnabled: true,
          phoneAnswerText: false,
          showMap: true,
          powerUps: true,
          allIn: true,
          bets: true,
          adapt: true,
          theme: 'scribble',
        },
      },
    })
  })

  it('builds a manual body with rounds, slides and sprite pack', () => {
    const body = buildSessionBody({
      ...base,
      kind: 'manual',
      rounds: ['pop-quiz', 'boss-battle'],
      slides: [1, 2, 8],
      timeScale: 1.5,
      spritePack: 'pixels',
      theme: 'neon',
      flags: { ...DEFAULT_FLAGS, qte: false, phoneText: true },
    })
    expect(body.setup).toEqual({
      kind: 'manual',
      manualRounds: [{ modeId: 'pop-quiz' }, { modeId: 'boss-battle' }],
      slides: [1, 2, 8],
      settings: {
        timeScale: 1.5,
        qteEnabled: false,
        phoneAnswerText: true,
        showMap: true,
        powerUps: true,
        allIn: true,
        bets: true,
        adapt: true,
        spritePack: 'pixels',
        theme: 'neon',
      },
    })
  })

  it('leaves out slides and spritePack when empty and ignores durationMin for manual', () => {
    const body = buildSessionBody({ ...base, kind: 'manual', rounds: ['a'] })
    expect(body.setup).not.toHaveProperty('slides')
    expect(body.setup).not.toHaveProperty('durationMin')
    expect(body.setup.settings).not.toHaveProperty('spritePack')
  })
})

describe('TIME_PRESETS', () => {
  it('are ascending engine pace steps with 1 as normal (Studio and host use one scale)', () => {
    const values = TIME_PRESETS.map((p) => p.value)
    for (const v of values) expect(PACE_STEPS).toContain(v)
    expect([...values].sort((a, b) => a - b)).toEqual(values)
    expect(TIME_PRESETS.find((p) => p.key === 'normal')?.value).toBe(1)
  })
})
