import { existsSync, lstatSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { extractArchive, findFile, parseTar, safeRelPath, writeEntries } from './archive.ts'
import { makeTar } from './test-fixtures.ts'

const tmp = () => mkdtempSync(join(tmpdir(), 'ap-arc-'))

describe('safeRelPath', () => {
  it('keeps relative paths and rejects escapes', () => {
    expect(safeRelPath('./build/bin/llama-server')).toBe('build/bin/llama-server')
    expect(safeRelPath('dir/')).toBe('dir')
    expect(safeRelPath('a\\b.dll')).toBe('a/b.dll')
    expect(safeRelPath('/etc/passwd')).toBeNull()
    expect(safeRelPath('C:/x')).toBeNull()
    expect(safeRelPath('../x')).toBeNull()
    expect(safeRelPath('a/../../x')).toBeNull()
    expect(safeRelPath('.')).toBeNull()
  })
})

describe('parseTar', () => {
  it('reads files, dirs, symlinks, modes and pax long names', () => {
    const long = `${'d'.repeat(120)}/llama-server`
    const tar = makeTar([
      { path: 'llama/', dir: true },
      { paxPath: long },
      { path: 'short-name', data: 'BIN', mode: 0o755 },
      { path: 'llama/libggml.so', link: 'libggml.so.0' },
      { path: 'llama/libggml.so.0', data: 'LIB' },
    ])
    const entries = parseTar(tar)
    expect(entries.map((e) => [e.type, e.path])).toEqual([
      ['dir', 'llama/'],
      ['file', long],
      ['symlink', 'llama/libggml.so'],
      ['file', 'llama/libggml.so.0'],
    ])
    const bin = entries[1]
    expect(bin?.type === 'file' && bin.mode).toBe(0o755)
    expect(bin?.type === 'file' && Buffer.from(bin.data).toString()).toBe('BIN')
  })

  it('throws on a truncated archive', () => {
    const tar = makeTar([{ path: 'a', data: 'x'.repeat(2000) }])
    expect(() => parseTar(tar.subarray(0, 1024))).toThrow(/truncated/)
  })
})

describe('writeEntries / extractArchive', () => {
  it('skips path escapes and symlinks that point outside', async () => {
    const root = tmp()
    const dest = join(root, 'out')
    await writeEntries(
      [
        { type: 'file', path: '../evil', mode: 0o644, data: Buffer.from('x') },
        { type: 'file', path: 'ok/file', mode: 0o4755, data: Buffer.from('y') },
        { type: 'symlink', path: 'ok/escape', target: '../../../etc/passwd' },
        { type: 'symlink', path: 'ok/lib.so', target: 'file' },
        { type: 'hardlink', path: 'ok/copy', target: 'ok/file' },
      ],
      dest,
    )
    expect(existsSync(join(root, 'evil'))).toBe(false)
    expect(existsSync(join(dest, 'ok/escape'))).toBe(false)
    // links become hard links of the archive's file, never symlinks on disk
    expect(lstatSync(join(dest, 'ok/lib.so')).isSymbolicLink()).toBe(false)
    expect(readFileSync(join(dest, 'ok/lib.so'), 'utf8')).toBe('y')
    expect(readFileSync(join(dest, 'ok/copy'), 'utf8')).toBe('y')
    expect(statSync(join(dest, 'ok/file')).mode & 0o7777).toBe(0o755) // no setuid
  })

  it('cannot be tricked by a symlink chain into writing outside the root', async () => {
    const root = tmp()
    const dest = join(root, 'models', 'llama.cpp')
    await writeEntries(
      [
        { type: 'symlink', path: 'a', target: '.' },
        { type: 'symlink', path: 'a/b', target: '..' },
        { type: 'file', path: 'b/evil', mode: 0o644, data: Buffer.from('x') },
        { type: 'symlink', path: 'up', target: 'a/../..' },
        { type: 'file', path: 'up/evil2', mode: 0o644, data: Buffer.from('x') },
      ],
      dest,
    )
    expect(existsSync(join(root, 'models', 'evil'))).toBe(false)
    expect(existsSync(join(root, 'evil2'))).toBe(false)
    expect(existsSync(join(root, 'models', 'evil2'))).toBe(false)
    // whatever was written stayed below dest and holds no symlink
    for (const p of ['a', 'up', 'a/b']) {
      expect(existsSync(join(dest, p)) && lstatSync(join(dest, p)).isSymbolicLink()).toBe(false)
    }
  })

  it('resolves link chains to the file and skips dangling or looping links', async () => {
    const dest = join(tmp(), 'out')
    await writeEntries(
      [
        { type: 'symlink', path: 'lib/libggml.so', target: 'libggml.so.0' },
        { type: 'symlink', path: 'lib/libggml.so.0', target: 'libggml.so.0.1' },
        { type: 'file', path: 'lib/libggml.so.0.1', mode: 0o755, data: Buffer.from('LIB') },
        { type: 'symlink', path: 'lib/nothing.so', target: 'missing.so' },
        { type: 'symlink', path: 'loop1', target: 'loop2' },
        { type: 'symlink', path: 'loop2', target: 'loop1' },
      ],
      dest,
    )
    expect(readFileSync(join(dest, 'lib/libggml.so'), 'utf8')).toBe('LIB')
    expect(readFileSync(join(dest, 'lib/libggml.so.0'), 'utf8')).toBe('LIB')
    expect(existsSync(join(dest, 'lib/nothing.so'))).toBe(false)
    expect(existsSync(join(dest, 'loop1'))).toBe(false)
  })

  it('unpacks .tar.gz and .zip and finds llama-server', async () => {
    const root = tmp()
    const tgz = join(root, 'a.tar.gz')
    writeFileSync(
      tgz,
      gzipSync(makeTar([{ path: 'build/bin/llama-server', data: '#!', mode: 0o755 }])),
    )
    await extractArchive(tgz, 'tar.gz', join(root, 'tgz'))
    expect(await findFile(join(root, 'tgz'), 'llama-server')).toBe(
      join(root, 'tgz/build/bin/llama-server'),
    )
    const zip = join(root, 'a.zip')
    writeFileSync(
      zip,
      zipSync({ 'llama-server.exe': new Uint8Array([77, 90]), 'ggml.dll': new Uint8Array([1]) }),
    )
    await extractArchive(zip, 'zip', join(root, 'zip'))
    expect(await findFile(join(root, 'zip'), 'llama-server.exe')).toBe(
      join(root, 'zip/llama-server.exe'),
    )
    expect(await findFile(join(root, 'zip'), 'nope')).toBeNull()
  })
})
