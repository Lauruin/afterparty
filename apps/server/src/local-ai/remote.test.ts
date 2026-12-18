import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DownloadError } from './download.ts'
import { resolveHfFiles, resolveReleaseAsset } from './remote.ts'
import { type FileServer, startFileServer } from './test-fixtures.ts'

const REV = 'c'.repeat(40)
const SHA = 'ab'.repeat(32)

let srv: FileServer
beforeAll(async () => {
  srv = await startFileServer({
    '/api/models/org/repo/revision/main': { kind: 'json', body: { sha: REV, id: 'org/repo' } },
    [`/api/models/org/repo/tree/${REV}`]: {
      kind: 'json',
      body: [
        { type: 'file', path: 'README.md', size: 10, oid: 'x' },
        {
          type: 'file',
          path: 'm.gguf',
          size: 135,
          oid: 'y',
          lfs: { oid: SHA, size: 5000, pointerSize: 135 },
        },
        {
          type: 'file',
          path: 'mmproj.gguf',
          size: 135,
          oid: 'z',
          lfs: { oid: SHA, size: 70, pointerSize: 135 },
        },
      ],
    },
    '/repos/ggml-org/llama.cpp/releases/tags/b1': {
      kind: 'json',
      body: {
        tag_name: 'b1',
        assets: [
          { name: 'llama-b1-bin-ubuntu-x64.tar.gz', size: 99, digest: `sha256:${SHA}` },
          { name: 'llama-b1-bin-win-cpu-x64.zip', size: 99, digest: null },
        ],
      },
    },
  })
})
afterAll(() => srv.close())

describe('resolveHfFiles', () => {
  it('pins main and reads LFS sizes and sha256', async () => {
    const r = await resolveHfFiles('org/repo', null, ['m.gguf', 'mmproj.gguf'], { base: srv.base })
    expect(r.revision).toBe(REV)
    expect(r.files).toEqual([
      {
        name: 'm.gguf',
        url: `${srv.base}/org/repo/resolve/${REV}/m.gguf`,
        size: 5000,
        sha256: SHA,
      },
      {
        name: 'mmproj.gguf',
        url: `${srv.base}/org/repo/resolve/${REV}/mmproj.gguf`,
        size: 70,
        sha256: SHA,
      },
    ])
  })

  it('uses a pinned revision as is and fails on missing files or bad answers', async () => {
    const before = srv.requests.length
    await resolveHfFiles('org/repo', REV, ['m.gguf'], { base: srv.base })
    expect(srv.requests.slice(before).map((r) => r.path)).toEqual([
      `/api/models/org/repo/tree/${REV}`,
    ])
    await expect(
      resolveHfFiles('org/repo', REV, ['README.md'], { base: srv.base }),
    ).rejects.toThrow(/README.md is not in org\/repo/)
    await expect(resolveHfFiles('org/other', null, ['m.gguf'], { base: srv.base })).rejects.toThrow(
      /HTTP 404/,
    )
    const offline = await resolveHfFiles('org/repo', null, ['m.gguf'], {
      base: 'http://127.0.0.1:9',
    }).catch((e) => e)
    expect(offline).toBeInstanceOf(DownloadError)
    expect((offline as DownloadError).code).toBe('network')
  })
})

describe('resolveReleaseAsset', () => {
  const opts = () => ({ apiBase: srv.base, downloadBase: `${srv.base}/gh` })

  it('takes size and the sha256 digest from the GitHub API', async () => {
    const a = await resolveReleaseAsset(
      'ggml-org/llama.cpp',
      'b1',
      'llama-b1-bin-ubuntu-x64.tar.gz',
      opts(),
    )
    expect(a).toEqual({
      name: 'llama-b1-bin-ubuntu-x64.tar.gz',
      url: `${srv.base}/gh/ggml-org/llama.cpp/releases/download/b1/llama-b1-bin-ubuntu-x64.tar.gz`,
      size: 99,
      sha256: SHA,
    })
    expect(srv.requests.at(-1)?.ua).toBe('afterparty-local-ai')
  })

  it('refuses assets without a digest and unknown assets', async () => {
    await expect(
      resolveReleaseAsset('ggml-org/llama.cpp', 'b1', 'llama-b1-bin-win-cpu-x64.zip', opts()),
    ).rejects.toThrow(/no sha256 digest/)
    await expect(
      resolveReleaseAsset('ggml-org/llama.cpp', 'b1', 'nope.zip', opts()),
    ).rejects.toThrow(/not in release/)
  })
})
