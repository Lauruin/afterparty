import { delimiter, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findSoffice } from './soffice.ts'

const input = (
  env: Record<string, string>,
  present: string[],
  platform: NodeJS.Platform = 'linux',
) => ({
  env,
  platform,
  exists: (p: string) => present.includes(p),
})

describe('findSoffice', () => {
  it('prefers SOFFICE_PATH', () => {
    const r = findSoffice(
      input({ SOFFICE_PATH: '/opt/lo/soffice', PATH: '/usr/bin' }, [
        '/opt/lo/soffice',
        join('/usr/bin', 'soffice'),
      ]),
    )
    expect(r).toBe('/opt/lo/soffice')
  })

  it('does not fall back to PATH when SOFFICE_PATH is wrong', () => {
    expect(
      findSoffice(
        input({ SOFFICE_PATH: '/nope', PATH: '/usr/bin' }, [join('/usr/bin', 'soffice')]),
      ),
    ).toBeNull()
  })

  it('finds the first soffice on PATH', () => {
    const path = ['/a', '', '/b'].join(delimiter)
    expect(findSoffice(input({ PATH: path }, [join('/b', 'soffice')]))).toBe(join('/b', 'soffice'))
  })

  it('looks for soffice.exe on Windows', () => {
    expect(findSoffice(input({ PATH: '/lo' }, [join('/lo', 'soffice.exe')], 'win32'))).toBe(
      join('/lo', 'soffice.exe'),
    )
  })

  it('returns null when nothing is installed or PATH is unset', () => {
    expect(findSoffice(input({ PATH: '/usr/bin' }, []))).toBeNull()
    expect(findSoffice(input({}, []))).toBeNull()
  })
})
