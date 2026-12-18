import { describe, expect, it } from 'vitest'
import { remoteUrl } from './RemoteQr.tsx'

describe('remoteUrl', () => {
  it('swaps /play/<code> for /remote/<code> and adds the secret', () => {
    expect(remoteUrl('http://192.168.1.5:2567/play/ABCD', 'ABCD', 's3cr-t')).toBe(
      'http://192.168.1.5:2567/remote/ABCD#secret=s3cr-t',
    )
  })
})
