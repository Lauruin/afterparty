import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { validatePack } from '../validate.ts'
import { formatReport } from './format.ts'

const repoRoot = resolve(import.meta.dirname, '..', '..', '..', '..')

/** A bare slug resolves to content/packs/<slug>; anything else is a directory path. */
export function resolvePackDir(arg: string): string {
  if (/^[a-z0-9-]+$/.test(arg)) {
    const bySlug = resolve(repoRoot, 'content', 'packs', arg)
    if (existsSync(bySlug)) return bySlug
  }
  return resolve(arg)
}

function main(): number {
  const arg = process.argv[2]
  if (!arg || arg === '--help' || arg === '-h') {
    console.error('Usage: pnpm pack:validate <slug-or-dir>')
    return arg ? 0 : 2
  }
  const dir = resolvePackDir(arg)
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    console.error(`Pack directory not found: ${dir}`)
    return 2
  }
  const result = validatePack(dir)
  const color = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR
  console.log(formatReport(dir, result, color))
  return result.errors.length > 0 ? 1 : 0
}

process.exitCode = main()
