// Controller (/play/:code) JS budget: entry chunk + its static imports, gzipped. Lazy chunks
// (host route, Phaser) are excluded because they are only reached through dynamic imports.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const BUDGET_KB = 200
const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const manifest = JSON.parse(readFileSync(join(dist, '.vite', 'manifest.json'), 'utf8'))

const entry = Object.values(manifest).find((c) => c.isEntry)
if (!entry) throw new Error('No entry chunk in manifest')

const seen = new Set()
const visit = (key) => {
  if (seen.has(key)) return
  seen.add(key)
  for (const dep of manifest[key].imports ?? []) visit(dep)
}
visit(Object.keys(manifest).find((k) => manifest[k] === entry))

const gz = (file) => gzipSync(readFileSync(join(dist, file))).length
let total = 0
for (const key of seen) {
  const size = gz(manifest[key].file)
  total += size
  console.log(`  ${manifest[key].file}: ${(size / 1024).toFixed(1)} KB gzip`)
}

const lazy = Object.values(manifest).filter(
  (c) => !seen.has(Object.keys(manifest).find((k) => manifest[k] === c)) && c.file.endsWith('.js'),
)
for (const c of lazy) console.log(`  (lazy) ${c.file}: ${(gz(c.file) / 1024).toFixed(1)} KB gzip`)

const totalKb = total / 1024
console.log(`Controller JS: ${totalKb.toFixed(1)} KB gzip (budget ${BUDGET_KB} KB)`)
if (totalKb > BUDGET_KB) {
  console.error('Controller bundle budget exceeded')
  process.exit(1)
}
