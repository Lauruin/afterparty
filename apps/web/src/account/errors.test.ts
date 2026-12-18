import { describe, expect, it } from 'vitest'
import de from '../i18n/de.json'
import en from '../i18n/en.json'
import { AccountError, ERROR_CODES, errorCode, errorKey } from './errors.ts'

describe('account errors', () => {
  it('maps server answers to codes', () => {
    expect(errorCode(401, { error: 'wrong-credentials' })).toBe('wrong-credentials')
    expect(errorCode(413, { error: 'body too large' })).toBe('file-too-large')
    expect(errorCode(500, { error: 'internal error' })).toBe('other')
    expect(errorCode(502, null)).toBe('other')
  })
  it('maps errors to i18n keys; anything that is not an AccountError means offline', () => {
    expect(errorKey(new AccountError('username-taken'))).toBe('account.error.username-taken')
    expect(errorKey(new AccountError('weird'))).toBe('account.error.other')
    expect(errorKey(new TypeError('fetch failed'))).toBe('account.error.offline')
  })
  it('has an English and a German text for every code', () => {
    for (const code of ERROR_CODES) {
      expect((en.account.error as Record<string, string>)[code], code).toBeTruthy()
      expect((de.account.error as Record<string, string>)[code], code).toBeTruthy()
    }
  })
})
