import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { ingestSchema } from '../src/ingest.ts'
import { itemSchema, itemSchemas } from '../src/items.ts'
import { overridesSchema } from '../src/overrides.ts'
import { packSchema } from '../src/pack.ts'

const outDir = join(import.meta.dirname, '..', 'generated')
mkdirSync(outDir, { recursive: true })

const schemas: Record<string, z.ZodType> = {
  ingest: ingestSchema,
  pack: packSchema,
  item: itemSchema,
  overrides: overridesSchema,
  ...Object.fromEntries(Object.entries(itemSchemas).map(([type, s]) => [`item-${type}`, s])),
}

for (const [name, schema] of Object.entries(schemas)) {
  const json = z.toJSONSchema(schema, { target: 'draft-2020-12' })
  writeFileSync(join(outDir, `${name}.schema.json`), `${JSON.stringify(json, null, 2)}\n`)
  console.log(`generated/${name}.schema.json`)
}
