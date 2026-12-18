import { execFileSync, spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { copyValid, getAt, mutatedPack, readValid, setAt, VALID_DIR } from '../test/helpers.ts'
import { formatReport } from './cli/format.ts'
import { loadPack, PackLoadError } from './load.ts'
import { validatePack } from './validate.ts'

const iso = '2026-02-01T00:00:00Z'

describe('loadPack', () => {
  it('loads the valid fixture', () => {
    const p = loadPack(VALID_DIR)
    expect(p.slug).toBe('valid')
    expect(p.items).toHaveLength(12)
    expect(p.disabledItems).toEqual([])
    expect(p.overrides).toBeNull()
    expect(p.ingest.pages).toHaveLength(4)
  })

  it('throws PackLoadError with issues for an invalid pack', () => {
    const dir = mutatedPack((f) => setAt(f, 'items/mcq.json', '0.difficulty', 9))
    expect(() => loadPack(dir)).toThrow(PackLoadError)
    try {
      loadPack(dir)
    } catch (e) {
      expect((e as PackLoadError).issues[0]?.code).toBe('schema')
    }
  })

  it('applies status and patch overrides, keeps disabled items separately', () => {
    const dir = mutatedPack((f) =>
      f.set('overrides.json', {
        schemaVersion: 1,
        items: {
          'mcq-001': { patch: { prompt: 'Edited prompt?' }, editedAt: iso },
          'tf-001': { status: 'disabled', editedAt: iso },
        },
        manualItems: [],
      }),
    )
    const p = loadPack(dir)
    expect(p.items).toHaveLength(11)
    expect(p.disabledItems.map((i) => i.id)).toEqual(['tf-001'])
    const mcq = p.items.find((i) => i.id === 'mcq-001')
    expect(mcq?.type === 'mcq' && mcq.prompt).toBe('Edited prompt?')
    expect(validatePack(dir).stats?.itemCount).toBe(11)
    expect(validatePack(dir).stats?.disabledCount).toBe(1)
    expect(validatePack(dir).errors).toEqual([])
  })

  it('validates patched items again', () => {
    const dir = mutatedPack((f) =>
      f.set('overrides.json', {
        schemaVersion: 1,
        items: { 'mcq-001': { patch: { prompt: 'x'.repeat(200) }, editedAt: iso } },
        manualItems: [],
      }),
    )
    expect(validatePack(dir).errors.map((e) => e.code)).toEqual(['schema'])
    const retype = mutatedPack((f) =>
      f.set('overrides.json', {
        schemaVersion: 1,
        items: { 'mcq-001': { patch: { id: 'mcq-002' }, editedAt: iso } },
        manualItems: [],
      }),
    )
    expect(validatePack(retype).errors.map((e) => e.code)).toEqual(['override-invalid'])
  })

  it('reports orphaned overrides as a warning and ignores them', () => {
    const dir = mutatedPack((f) =>
      f.set('overrides.json', {
        schemaVersion: 1,
        items: { 'mcq-099': { status: 'disabled', editedAt: iso } },
        manualItems: [],
      }),
    )
    const r = validatePack(dir)
    expect(r.errors).toEqual([])
    expect(r.warnings.map((w) => w.code)).toContain('orphaned-override')
    expect(loadPack(dir).orphanedOverrides).toEqual(['mcq-099'])
    expect(loadPack(dir).items).toHaveLength(12)
  })

  it('includes manual items and validates them', () => {
    const manual = {
      ...getAt<Record<string, unknown>>(readValid(), 'items/truefalse.json', '0'),
      id: 'tf-050',
      origin: 'manual',
    }
    const dir = mutatedPack((f) =>
      f.set('overrides.json', { schemaVersion: 1, items: {}, manualItems: [manual] }),
    )
    expect(loadPack(dir).items.map((i) => i.id)).toContain('tf-050')
    const bad = mutatedPack((f) =>
      f.set('overrides.json', {
        schemaVersion: 1,
        items: {},
        manualItems: [{ ...manual, conceptIds: ['c-77'] }],
      }),
    )
    expect(validatePack(bad).errors.map((e) => e.code)).toEqual(['unknown-concept'])
  })

  it('copyValid yields an identical loadable copy', () => {
    expect(loadPack(copyValid()).items).toHaveLength(12)
  })
})

describe('CLI', () => {
  const script = join(import.meta.dirname, 'cli', 'validate.ts')
  const tsx = join(import.meta.dirname, '..', '..', '..', 'node_modules', '.bin', 'tsx')

  it('prints a report and exits 0 for a valid pack', () => {
    const out = execFileSync(tsx, [script, VALID_DIR], { encoding: 'utf8' })
    expect(out).toContain('OK: 0 errors')
    expect(out).toContain('Per type')
  })

  it('exits 1 on errors', () => {
    const dir = mutatedPack((f) => setAt(f, 'pack.json', 'meta.pdfSha256', 'c'.repeat(64)))
    const r = spawnSync(tsx, [script, dir], { encoding: 'utf8' })
    expect(r.status).toBe(1)
    expect(r.stdout).toContain('FAILED')
    expect(r.stdout).toContain('[sha-mismatch]')
  })

  it('exits 2 for a missing directory', () => {
    expect(spawnSync(tsx, [script, '/nonexistent/pack'], { encoding: 'utf8' }).status).toBe(2)
  })

  it('formatReport adds colour only when asked', () => {
    const r = validatePack(VALID_DIR)
    expect(formatReport('x', r, false)).not.toContain('\u001b')
    expect(formatReport('x', r, true)).toContain('\u001b')
  })
})
