import { describe, expect, it } from 'vitest'
import {
  canGenerate,
  ENGINE_DEFAULT_URL,
  type EngineView,
  emptyEngineForm,
  engineProblem,
  engineSubtitle,
  formFromEngine,
  type ProbeResult,
  probeErrorKey,
  saveBody,
  sortEngines,
  testBody,
  verdictOf,
  withKind,
} from './engines.ts'

const saved: EngineView = {
  id: 'abcdef012345',
  name: 'Janas',
  kind: 'other',
  baseUrl: 'http://localhost:8000/v1',
  model: 'vl',
  hasKey: true,
}
const filled = { ...emptyEngineForm(), name: 'Mine', model: 'qwen3-vl:8b' }

describe('engine form', () => {
  it('starts with the typical address of the type', () => {
    expect(emptyEngineForm('lmstudio').baseUrl).toBe(ENGINE_DEFAULT_URL.lmstudio)
  })

  it('switching the type swaps the address only while it is still a default', () => {
    expect(withKind(emptyEngineForm('ollama'), 'llamacpp').baseUrl).toBe(
      ENGINE_DEFAULT_URL.llamacpp,
    )
    expect(withKind({ ...emptyEngineForm(), baseUrl: '' }, 'lmstudio').baseUrl).toBe(
      ENGINE_DEFAULT_URL.lmstudio,
    )
    const typed = { ...emptyEngineForm(), baseUrl: 'http://nas.local:11434' }
    expect(withKind(typed, 'other')).toMatchObject({
      kind: 'other',
      baseUrl: 'http://nas.local:11434',
    })
  })

  it('finds the first problem: name, taken name, address, model', () => {
    expect(engineProblem(filled, [])).toBeNull()
    expect(engineProblem({ ...filled, name: '  ' }, [])).toBe('name')
    expect(engineProblem({ ...filled, name: 'x'.repeat(41) }, [])).toBe('name')
    expect(engineProblem({ ...filled, name: 'janas' }, [saved])).toBe('nameTaken')
    expect(engineProblem({ ...filled, baseUrl: 'localhost:11434' }, [])).toBe('url')
    expect(engineProblem({ ...filled, baseUrl: 'http://u:p@localhost' }, [])).toBe('url')
    expect(engineProblem({ ...filled, model: 'has space' }, [])).toBe('model')
    expect(engineProblem({ ...filled, model: '' }, [])).toBe('model')
  })

  it('an engine may keep its own name when edited', () => {
    expect(engineProblem(formFromEngine(saved), [saved])).toBeNull()
  })

  it('save body: trims, omits an empty key, "" removes the saved key', () => {
    expect(saveBody({ ...filled, name: ' Mine ', model: ' qwen3-vl:8b ' })).toEqual({
      name: 'Mine',
      kind: 'ollama',
      baseUrl: ENGINE_DEFAULT_URL.ollama,
      model: 'qwen3-vl:8b',
    })
    const edit = formFromEngine(saved)
    expect(saveBody(edit)).not.toHaveProperty('apiKey')
    expect(saveBody(edit)).toHaveProperty('id', saved.id)
    expect(saveBody({ ...edit, clearKey: true })).toHaveProperty('apiKey', '')
    expect(saveBody({ ...edit, apiKey: ' new-key-123 ', clearKey: true })).toHaveProperty(
      'apiKey',
      'new-key-123',
    )
  })

  it('test body: the model only when valid, the engine id when editing', () => {
    expect(testBody({ ...emptyEngineForm(), model: '' })).not.toHaveProperty('model')
    expect(testBody({ ...emptyEngineForm(), model: 'a b' })).not.toHaveProperty('model')
    expect(testBody(filled)).toHaveProperty('model', 'qwen3-vl:8b')
    expect(testBody(formFromEngine(saved))).toHaveProperty('engineId', saved.id)
  })
})

describe('verdictOf', () => {
  const base: ProbeResult = {
    reachable: true,
    models: ['a'],
    listError: null,
    text: null,
    image: null,
  }
  const err = { code: 'network', message: 'down' } as const

  it('unreachable engines and wrong keys stop the story', () => {
    expect(verdictOf({ ...base, reachable: false, listError: err }).kind).toBe('unreachable')
    expect(verdictOf({ ...base, listError: { code: 'auth', message: '401' } }).kind).toBe(
      'unreachable',
    )
  })

  it('without a model only the list is known', () => {
    expect(verdictOf(base)).toEqual({ kind: 'listOnly', models: 1 })
  })

  it('a failed text request is its own outcome', () => {
    expect(verdictOf({ ...base, text: { ok: false, error: err } })).toMatchObject({
      kind: 'textFailed',
    })
  })

  it('only a confirmed picture counts as able to generate', () => {
    const text = { ok: true, ms: 900 } as const
    for (const [state, expected] of [
      ['yes', true],
      ['unsure', false],
      ['no', false],
      ['error', false],
    ] as const) {
      const v = verdictOf({ ...base, text, image: { state, error: null } })
      expect(v).toEqual({ kind: 'ready', vision: state })
      expect(canGenerate(v)).toBe(expected)
    }
    expect(canGenerate(verdictOf(base))).toBe(false)
  })
})

describe('labels', () => {
  it('probe error titles fall back to http', () => {
    expect(probeErrorKey('auth')).toBe('studio.localAi.engines.error.auth')
    expect(probeErrorKey('???')).toBe('studio.localAi.engines.error.http')
  })
  it('subtitle shows model and host; sorting is by name', () => {
    expect(engineSubtitle(saved)).toBe('vl · localhost:8000')
    expect(engineSubtitle({ model: 'm', baseUrl: 'nope' })).toBe('m')
    expect(
      sortEngines([
        { ...saved, name: 'b' },
        { ...saved, name: 'A' },
      ]).map((e) => e.name),
    ).toEqual(['A', 'b'])
  })
})
