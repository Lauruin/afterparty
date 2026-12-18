import { GenerationFailed, GeneratorInputError, ProviderError } from '@afterparty/generator'
import { describe, expect, it } from 'vitest'
import { JobFailed, toJobError } from './errors.ts'

const KEY = 'sk-ant-secret-0123456789'

describe('toJobError', () => {
  it('maps provider errors by code and status', () => {
    expect(toJobError(new ProviderError('http', 'HTTP 401: invalid x-api-key', 401), [])).toEqual({
      code: 'auth',
      message: 'HTTP 401: invalid x-api-key',
    })
    expect(toJobError(new ProviderError('http', 'HTTP 400', 400), []).code).toBe('http')
    expect(toJobError(new ProviderError('network', 'Cannot reach x'), []).code).toBe('network')
    expect(toJobError(new ProviderError('timeout', 't'), []).code).toBe('timeout')
    expect(toJobError(new ProviderError('refused', 'r'), []).code).toBe('refused')
  })

  it('maps generator and ingest errors', () => {
    expect(toJobError(new GenerationFailed('plan', 'plan broke'), []).code).toBe('failed')
    expect(toJobError(new GeneratorInputError('no ingest.json'), []).code).toBe('input')
    expect(toJobError(new JobFailed({ code: 'input', message: 'm' }), [])).toEqual({
      code: 'input',
      message: 'm',
    })
  })

  it('scrubs the key from every message and hides unknown errors', () => {
    const e = new ProviderError('http', `bad key ${KEY}`, 400)
    expect(JSON.stringify(toJobError(e, [KEY]))).not.toContain(KEY)
    const unknown = toJobError(new Error(`boom ${KEY} at /home/x.ts:1`), [KEY])
    expect(unknown).toEqual({ code: 'internal', message: 'internal error (see the server log)' })
    expect(toJobError('just a string', []).code).toBe('internal')
  })

  it('caps long messages', () => {
    expect(toJobError(new GeneratorInputError('x'.repeat(2000)), []).message).toHaveLength(500)
  })
})
