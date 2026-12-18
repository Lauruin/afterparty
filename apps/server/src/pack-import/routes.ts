import { existsSync } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { join } from 'node:path'
import { buildExternalAgentPrompt, guideVersion, readPromptSources } from '@afterparty/generator'
import { SLUG_RE } from '@afterparty/pack-schema'
import { HttpError, type Route, requireStudio, sendJson } from '../http-util.ts'
import type { Logger } from '../log.ts'
import { clientAddress, createRateLimiter, type RateLimit } from '../rate-limit.ts'
import {
  importBodyKind,
  importBodySchema,
  importQuerySchema,
  MAX_IMPORT_JSON_BYTES,
  readRawBody,
} from './body.ts'
import { validationBudgetIssue } from './budget.ts'
import { bundleSlides, sendBundle } from './bundle.ts'
import {
  commitStaged,
  importReview,
  removeStaleStaging,
  stageAndValidate,
  withStaging,
} from './commit.ts'
import { isLinkedDir, listImportDecks, readDeck } from './decks.ts'
import { capIssues, collectFiles, displayName, type SentFile } from './files.ts'
import { normalizeItems, normalizePack } from './normalize.ts'
import { MAX_ZIP_BYTES, readImportZip } from './zip.ts'

export type ImportOptions = {
  packsDir: string
  studioPassword: string | undefined
  log: Logger
  /** True while a generation job for the slug waits or runs (it would overwrite the import). */
  isBusy: (slug: string) => boolean
  /** POST /api/import per client address. Default 10, refill 1 per 5 s. */
  rateLimit?: RateLimit
}

const DEFAULT_LIMIT: RateLimit = { capacity: 10, perSecond: 0.2 }

async function receiveFiles(
  req: IncomingMessage,
): Promise<{ files: SentFile[]; skipped: string[] }> {
  if (importBodyKind(req.headers['content-type']) === 'zip') {
    return readImportZip(await readRawBody(req, MAX_ZIP_BYTES))
  }
  // Read raw first: a declared length above the limit is refused before any byte is read.
  const raw = await readRawBody(req, MAX_IMPORT_JSON_BYTES)
  let body: unknown
  try {
    body = JSON.parse(raw.toString('utf8'))
  } catch {
    throw new HttpError(400, 'invalid JSON')
  }
  const parsed = importBodySchema.safeParse(body)
  if (!parsed.success) throw new HttpError(400, 'invalid body')
  return { files: parsed.data.files, skipped: [] }
}

/**
 * Importing a pack written by another agent (Claude Code, Codex, opencode, a chat assistant):
 * the deck list, the self-contained agent prompt, the deck bundle (ingest.json + slides) and the
 * import itself, validated with the same code as `pnpm pack:validate`. All need the Studio auth.
 */
export function createImportRoutes(opts: ImportOptions): Route[] {
  const limiter = createRateLimiter(opts.rateLimit ?? DEFAULT_LIMIT)
  /** Slugs with an import in progress (one at a time per pack). */
  const importing = new Set<string>()

  return [
    {
      method: 'GET',
      pattern: /^\/api\/import\/decks$/,
      handler: (req, res) => {
        requireStudio(req, opts.studioPassword)
        sendJson(res, 200, { decks: listImportDecks(opts.packsDir) })
      },
    },
    {
      // `?slug=` is optional; an unknown or invalid one gives the generic prompt.
      method: 'GET',
      pattern: /^\/api\/import\/prompt$/,
      handler: (req, res) => {
        requireStudio(req, opts.studioPassword)
        const slug = new URL(req.url ?? '/', 'http://localhost').searchParams.get('slug') ?? ''
        const deck = SLUG_RE.test(slug) ? readDeck(opts.packsDir, slug) : null
        const out = buildExternalAgentPrompt(
          deck
            ? {
                deck: {
                  slug: deck.slug,
                  pageCount: deck.ingest.pageCount,
                  sourceFile: deck.ingest.sourceFile,
                },
              }
            : {},
        )
        sendJson(res, 200, out)
      },
    },
    {
      method: 'GET',
      pattern: /^\/api\/import\/bundle\/([^/]+)$/,
      handler: async (req, res, [slug = '']) => {
        requireStudio(req, opts.studioPassword)
        const deck = readDeck(opts.packsDir, slug)
        if (!deck) throw new HttpError(404, 'no uploaded deck with this name')
        await sendBundle(req, res, deck, bundleSlides(deck))
      },
    },
    {
      // Body: JSON `{ files: [{ name, text }] }` or a zip. `commit=1` writes the pack if valid.
      method: 'POST',
      pattern: /^\/api\/import$/,
      handler: async (req, res) => {
        requireStudio(req, opts.studioPassword)
        if (!limiter.allow(clientAddress(req))) {
          throw new HttpError(429, 'too many requests, try again in a minute')
        }
        importBodyKind(req.headers['content-type'])
        const url = new URL(req.url ?? '/', 'http://localhost')
        const q = importQuerySchema.safeParse(Object.fromEntries(url.searchParams))
        if (!q.success) throw new HttpError(400, 'invalid query')
        const { slug } = q.data
        const commit = q.data.commit === '1'
        const replace = q.data.replace === '1'
        const deck = readDeck(opts.packsDir, slug)
        if (!deck) throw new HttpError(404, 'no uploaded deck with this name')
        if (isLinkedDir(deck.dir) || isLinkedDir(join(deck.dir, 'items'))) {
          throw new HttpError(409, `"${slug}" is a linked folder: imports do not write into links`)
        }
        const assertWritable = () => {
          if (opts.isBusy(slug)) {
            throw new HttpError(409, `a generation job for "${slug}" is waiting or running`)
          }
          if (!replace && existsSync(join(deck.dir, 'pack.json'))) {
            throw new HttpError(
              409,
              `a pack named "${slug}" exists already: replace it or pick another deck`,
            )
          }
        }
        assertWritable()
        if (importing.has(slug))
          throw new HttpError(409, `an import for "${slug}" is already running`)
        importing.add(slug)
        try {
          const sent = await receiveFiles(req)
          const collected = collectFiles(sent.files)
          const accepted = collected.accepted
          // Listed for the presenter; a combined document can name many unknown types.
          const ignored = [...collected.ignored, ...sent.skipped.map(displayName)].slice(0, 100)
          const budget =
            collected.errors.length === 0 ? validationBudgetIssue(collected.content) : null
          if (collected.errors.length > 0 || budget) {
            sendJson(res, 200, {
              ok: false,
              committed: false,
              errors: budget ? [budget] : capIssues(collected.errors),
              warnings: [],
              stats: null,
              accepted,
              ignored,
            })
            return
          }
          const now = new Date()
          const { content } = collected
          if (content.pack !== undefined) {
            content.pack = normalizePack(content.pack, {
              slug,
              ingest: deck.ingest,
              now,
              guideVersion: guideVersion(readPromptSources().guide),
            })
          }
          for (const [type, items] of content.items) content.items.set(type, normalizeItems(items))

          removeStaleStaging(opts.packsDir)
          const result = withStaging(opts.packsDir, (staging) => {
            const v = stageAndValidate(staging, deck.dir, content)
            const ok = v.errors.length === 0
            if (!commit || !ok) return { ok, committed: false, ...v }
            assertWritable() // a job may have started or a pack appeared while the body arrived
            commitStaged(staging, deck.dir, importReview(now))
            return { ok, committed: true, ...v }
          })
          if (result.committed) {
            opts.log.info('pack imported', {
              slug,
              items: result.stats?.itemCount ?? 0,
              replace,
            })
          }
          sendJson(res, 200, {
            ok: result.ok,
            committed: result.committed,
            errors: capIssues(result.errors),
            warnings: capIssues(result.warnings),
            stats: result.stats,
            accepted,
            ignored,
          })
        } finally {
          importing.delete(slug)
        }
      },
    },
  ]
}
