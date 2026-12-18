import type { Block, Ingest, Page } from './ingest.ts'
import {
  BLOOM_LEVELS,
  type Bloom,
  ITEM_ID_PREFIX,
  ITEM_TYPES,
  type Item,
  type ItemType,
} from './items.ts'
import { type Issue, readPack } from './load.ts'
import type { PackJson } from './pack.ts'
import { normalizeText, similarity } from './text.ts'

export type { Issue } from './load.ts'

export type ConceptStat = { id: string; name: string; importance: 1 | 2 | 3; items: number }

export type PackStats = {
  /** Active items only (disabled ones are excluded from every number below). */
  itemCount: number
  disabledCount: number
  perType: Record<ItemType, number>
  difficulty: Record<1 | 2 | 3, number>
  bloom: Record<Bloom, number>
  /** How often each option index (0..3) is the correct one in `mcq` items. */
  mcqCorrectPosition: [number, number, number, number]
  truefalse: { true: number; false: number }
  concepts: ConceptStat[]
  /** Slides with `include: true` that no item refers to. */
  slidesWithoutItems: number[]
}

export type ValidationResult = { errors: Issue[]; warnings: Issue[]; stats: PackStats | null }

/** Thresholds, exported so tests and docs agree. */
export const THRESHOLDS = {
  labelOverlap: 0.1,
  spotErrorLengthTolerance: 0.3,
  labelBlockMaxChars: 30,
  mcqPositionShare: 0.4,
  mcqPositionMinItems: 8,
  tfTrueMin: 0.35,
  tfTrueMax: 0.65,
  rememberMax: 0.6,
  difficulty3Min: 0.15,
  difficulty1Max: 0.5,
  /** Distribution warnings (3 to 5) need at least this many items to be meaningful. */
  distributionMinItems: 5,
  mcqLengthRatio: 2.5,
  duplicateSimilarity: 0.85,
} as const

/** Minimum item counts per type (question-writing-guide.md §3), given concept info. */
export function minimumQuotas(pack: PackJson): Record<ItemType, number> {
  const c = pack.concepts.length
  return {
    mcq: Math.min(60, Math.max(12, 3 * c)),
    truefalse: Math.min(30, Math.max(6, c)),
    oddOneOut: 0,
    ordering: 0,
    matching: 1,
    term: 8,
    bluff: 8,
    misconception: Math.max(4, pack.concepts.filter((x) => x.importance >= 2).length),
    label: 0,
    spotError: 0,
    puzzle: 1,
    opinion: 0,
  }
}

function emptyStats(): PackStats {
  const perType = Object.fromEntries(ITEM_TYPES.map((t) => [t, 0])) as Record<ItemType, number>
  const bloom = Object.fromEntries(BLOOM_LEVELS.map((b) => [b, 0])) as Record<Bloom, number>
  return {
    itemCount: 0,
    disabledCount: 0,
    perType,
    difficulty: { 1: 0, 2: 0, 3: 0 },
    bloom,
    mcqCorrectPosition: [0, 0, 0, 0],
    truefalse: { true: 0, false: 0 },
    concepts: [],
    slidesWithoutItems: [],
  }
}

function itemSlides(it: Item): number[] {
  const s = [...it.slideRefs, ...it.evidence.map((e) => e.slide)]
  if ('slide' in it) s.push(it.slide)
  return s
}

function overlapRatio(a: Block['bbox'], b: Block['bbox']): number {
  const [ax, ay, aw, ah] = a
  const [bx, by, bw, bh] = b
  const w = Math.min(ax + aw, bx + bw) - Math.max(ax, bx)
  const h = Math.min(ay + ah, by + bh) - Math.max(ay, by)
  if (w <= 0 || h <= 0) return 0
  const smaller = Math.min(aw * ah, bw * bh)
  return smaller <= 0 ? 0 : (w * h) / smaller
}

function hasDuplicates(values: string[]): boolean {
  const n = values.map(normalizeText)
  return new Set(n).size !== n.length
}

/** Rules that need only the item and the ingest (errors 3 to 11). */
function checkItem(
  it: Item,
  file: string | undefined,
  pages: Map<number, Page>,
  conceptIds: Set<string>,
  errors: Issue[],
  warnings: Issue[],
): void {
  const err = (code: string, message: string) =>
    errors.push({ code, message: `${it.id}: ${message}`, itemId: it.id, ...(file ? { file } : {}) })
  const warn = (code: string, message: string) =>
    warnings.push({
      code,
      message: `${it.id}: ${message}`,
      itemId: it.id,
      ...(file ? { file } : {}),
    })

  // Rule 3 (prefix; uniqueness is checked across items by the caller).
  const prefix = ITEM_ID_PREFIX[it.type]
  if (!new RegExp(`^${prefix}-\\d{3}$`).test(it.id)) {
    err('id-format', `id must match ${prefix}-NNN for type "${it.type}"`)
  }

  // Rule 4: concept ids exist.
  for (const c of it.conceptIds) {
    if (!conceptIds.has(c)) err('unknown-concept', `conceptIds refers to unknown concept "${c}"`)
  }

  // Rule 5: slides exist.
  for (const s of it.slideRefs) {
    if (!pages.has(s)) err('unknown-slide', `slideRefs refers to missing slide ${s}`)
  }
  if ('slide' in it && !pages.has(it.slide)) {
    err('unknown-slide', `slide ${it.slide} does not exist in ingest.json`)
  }

  it.evidence.forEach((e, i) => {
    if (!pages.has(e.slide)) {
      err('unknown-slide', `evidence[${i}].slide ${e.slide} does not exist in ingest.json`)
    }
    // Rule 11.
    if (e.quote === undefined && e.visual === undefined) {
      err('evidence-empty', `evidence[${i}] needs a "quote" or a "visual"`)
    }
    // Warning 1.
    const page = pages.get(e.slide)
    if (
      e.quote !== undefined &&
      page &&
      !normalizeText(page.text).includes(normalizeText(e.quote))
    ) {
      warn(
        'quote-not-found',
        `evidence[${i}].quote not found verbatim on slide ${e.slide} (paraphrase? use "visual" for text in images): "${e.quote}"`,
      )
    }
  })

  switch (it.type) {
    case 'mcq':
      if (it.correctIndex >= it.options.length) {
        err(
          'index-range',
          `correctIndex ${it.correctIndex} out of range (${it.options.length} options)`,
        )
      }
      if (hasDuplicates(it.options))
        err('option-duplicate', 'options are not unique after normalisation')
      break
    case 'oddOneOut':
      if (it.oddIndex >= it.options.length) {
        err('index-range', `oddIndex ${it.oddIndex} out of range (${it.options.length} options)`)
      }
      if (hasDuplicates(it.options))
        err('option-duplicate', 'options are not unique after normalisation')
      break
    case 'label': {
      const page = pages.get(it.slide)
      if (!page) break
      if (!page.hasTextLayer) err('no-text-layer', `slide ${it.slide} has no text layer`)
      const hidden: Block[] = []
      for (const id of it.hiddenBlockIds) {
        const b = page.blocks.find((x) => x.id === id)
        if (!b) {
          err('block-missing', `hiddenBlockIds: block "${id}" is not on slide ${it.slide}`)
          continue
        }
        hidden.push(b)
        if (b.text.length > THRESHOLDS.labelBlockMaxChars) {
          err(
            'limit',
            `hidden block "${id}" text is ${b.text.length} chars (max ${THRESHOLDS.labelBlockMaxChars})`,
          )
        }
      }
      for (let i = 0; i < hidden.length; i++) {
        for (let j = i + 1; j < hidden.length; j++) {
          const a = hidden[i] as Block
          const b = hidden[j] as Block
          if (overlapRatio(a.bbox, b.bbox) >= THRESHOLDS.labelOverlap) {
            err('label-overlap', `hidden blocks "${a.id}" and "${b.id}" overlap by 10% or more`)
          }
        }
      }
      break
    }
    case 'spotError': {
      const page = pages.get(it.slide)
      if (it.altered === it.original) err('spot-unchanged', '"altered" equals "original"')
      const tol = THRESHOLDS.spotErrorLengthTolerance
      if (Math.abs(it.altered.length - it.original.length) > tol * it.original.length) {
        err(
          'limit',
          `"altered" length ${it.altered.length} is not within ±30% of "original" (${it.original.length})`,
        )
      }
      if (it.decoyBlockIds.includes(it.targetBlockId)) {
        err('spot-decoy-is-target', 'decoyBlockIds contains the target block')
      }
      if (!page) break
      const target = page.blocks.find((x) => x.id === it.targetBlockId)
      if (!target)
        err(
          'block-missing',
          `targetBlockId: block "${it.targetBlockId}" is not on slide ${it.slide}`,
        )
      else if (target.text !== it.original) {
        err(
          'spot-original-mismatch',
          `"original" does not equal the text of block ${target.id}: "${target.text}"`,
        )
      }
      for (const id of it.decoyBlockIds) {
        if (!page.blocks.some((x) => x.id === id)) {
          err('block-missing', `decoyBlockIds: block "${id}" is not on slide ${it.slide}`)
        }
      }
      break
    }
    default:
      break
  }

  // Warnings 7, 8 (per item).
  if (it.type === 'mcq') {
    const lens = it.options.map((o) => o.length)
    const longest = Math.max(...lens)
    const shortest = Math.min(...lens)
    if (shortest > 0 && longest > THRESHOLDS.mcqLengthRatio * shortest) {
      warn(
        'mcq-length-skew',
        `longest option (${longest} chars) is over 2.5x the shortest (${shortest}); it may give the answer away`,
      )
    }
  }
  if (it.type === 'term') {
    const w = normalizeText(it.word)
    if (it.taboo.some((t) => normalizeText(t) === w)) {
      warn('term-in-taboo', `word "${it.word}" appears in its own taboo list`)
    }
    if (it.hint !== undefined && normalizeText(it.hint).includes(w)) {
      warn('term-in-hint', `word "${it.word}" appears in its hint`)
    }
  }
}

function promptOf(it: Item): string | null {
  switch (it.type) {
    case 'mcq':
    case 'oddOneOut':
    case 'ordering':
    case 'matching':
    case 'bluff':
    case 'misconception':
      return it.prompt
    case 'truefalse':
    case 'opinion':
      return it.statement
    case 'term':
      return it.word
    default:
      return null
  }
}

export function computeStats(
  items: Item[],
  disabledCount: number,
  pack: PackJson,
  ingest: Ingest | null,
): PackStats {
  const s = emptyStats()
  s.itemCount = items.length
  s.disabledCount = disabledCount
  const conceptCount = new Map<string, number>()
  const covered = new Set<number>()
  for (const it of items) {
    s.perType[it.type]++
    s.difficulty[it.difficulty]++
    s.bloom[it.bloom]++
    if (it.type === 'mcq' && it.correctIndex < 4) {
      s.mcqCorrectPosition[it.correctIndex] = (s.mcqCorrectPosition[it.correctIndex] ?? 0) + 1
    }
    if (it.type === 'truefalse') s.truefalse[it.isTrue ? 'true' : 'false']++
    for (const c of it.conceptIds) conceptCount.set(c, (conceptCount.get(c) ?? 0) + 1)
    for (const sl of itemSlides(it)) covered.add(sl)
  }
  s.concepts = pack.concepts.map((c) => ({
    id: c.id,
    name: c.name,
    importance: c.importance,
    items: conceptCount.get(c.id) ?? 0,
  }))
  const known = ingest ? new Set(ingest.pages.map((p) => p.index)) : null
  s.slidesWithoutItems = pack.slides
    .filter((sl) => sl.include && !covered.has(sl.index) && (!known || known.has(sl.index)))
    .map((sl) => sl.index)
    .sort((a, b) => a - b)
  return s
}

function pct(n: number, of: number): string {
  return `${Math.round((100 * n) / of)}%`
}

/** Warnings 2 to 6 and 9 over the active items. */
function checkDistributions(
  items: Item[],
  pack: PackJson,
  stats: PackStats,
  warnings: Issue[],
): void {
  const warn = (code: string, message: string) => warnings.push({ code, message })
  const T = THRESHOLDS

  const mcqs = items.filter((i) => i.type === 'mcq')
  if (mcqs.length >= T.mcqPositionMinItems) {
    stats.mcqCorrectPosition.forEach((n, idx) => {
      if (n / mcqs.length > T.mcqPositionShare) {
        warn(
          'mcq-position-imbalance',
          `correct answer is option ${idx} in ${pct(n, mcqs.length)} of mcq items (${n}/${mcqs.length}); spread it out`,
        )
      }
    })
  }

  const tf = stats.truefalse.true + stats.truefalse.false
  if (tf >= T.distributionMinItems) {
    const share = stats.truefalse.true / tf
    if (share < T.tfTrueMin || share > T.tfTrueMax) {
      warn(
        'tf-imbalance',
        `${pct(stats.truefalse.true, tf)} of truefalse items are true (aim for 35 to 65%)`,
      )
    }
  }

  const recall = items.filter((i) => i.type === 'mcq' || i.type === 'truefalse')
  if (recall.length >= T.distributionMinItems) {
    const n = recall.filter((i) => i.bloom === 'remember').length
    if (n / recall.length > T.rememberMax) {
      warn(
        'bloom-remember-heavy',
        `${pct(n, recall.length)} of mcq + truefalse items are "remember" (max 60%)`,
      )
    }
  }

  if (items.length >= T.distributionMinItems) {
    const d3 = stats.difficulty[3] / items.length
    const d1 = stats.difficulty[1] / items.length
    if (d3 < T.difficulty3Min)
      warn(
        'difficulty-too-easy',
        `only ${pct(stats.difficulty[3], items.length)} of items are difficulty 3 (min 15%)`,
      )
    if (d1 > T.difficulty1Max)
      warn(
        'difficulty-too-easy',
        `${pct(stats.difficulty[1], items.length)} of items are difficulty 1 (max 50%)`,
      )
  }

  const quotas = minimumQuotas(pack)
  for (const t of ITEM_TYPES) {
    if (stats.perType[t] < quotas[t]) {
      warn('quota', `only ${stats.perType[t]} ${t} item(s), the minimum is ${quotas[t]}`)
    }
  }

  // Warning 9: near-duplicate prompts.
  const prompts = items.flatMap((it) => {
    const p = promptOf(it)
    return p === null ? [] : [{ id: it.id, p: normalizeText(p) }]
  })
  for (let i = 0; i < prompts.length; i++) {
    for (let j = i + 1; j < prompts.length; j++) {
      const a = prompts[i] as { id: string; p: string }
      const b = prompts[j] as { id: string; p: string }
      // Cheap bound: similarity > 0.85 needs lengths within 15% of each other.
      const max = Math.max(a.p.length, b.p.length)
      if (Math.abs(a.p.length - b.p.length) > (1 - T.duplicateSimilarity) * max) continue
      const sim = similarity(a.p, b.p)
      if (sim > T.duplicateSimilarity) {
        warn(
          'duplicate-prompt',
          `${a.id} and ${b.id} have near-identical prompts (similarity ${sim.toFixed(2)})`,
        )
      }
    }
  }
}

/** Pack content already in memory (e.g. a generator draft), the input of `validatePackContent`. */
export type PackContent = {
  ingest: Ingest | null
  pack: PackJson | null
  /** All effective items (active and disabled). */
  items: Item[]
  disabledIds?: ReadonlySet<string>
  /** Where each item came from, for error messages. */
  itemFile?: ReadonlyMap<Item, string>
  /** Issues found while reading files (schema errors etc.); they are passed through. */
  readErrors?: Issue[]
  readWarnings?: Issue[]
}

/** Validates a pack directory against every rule in docs/pack-format.md §6. */
export function validatePack(dir: string): ValidationResult {
  const r = readPack(dir)
  return validatePackContent({
    ingest: r.ingest,
    pack: r.pack,
    items: r.allItems,
    disabledIds: r.disabledIds,
    itemFile: r.itemFile,
    readErrors: r.errors,
    readWarnings: r.warnings,
  })
}

/** The rules of `validatePack` on content in memory (no file access). */
export function validatePackContent(content: PackContent): ValidationResult {
  const r = {
    allItems: content.items,
    disabledIds: content.disabledIds ?? new Set<string>(),
    itemFile: content.itemFile ?? new Map<Item, string>(),
    errors: content.readErrors ?? [],
  }
  const errors = [...r.errors]
  const warnings = [...(content.readWarnings ?? [])]
  const { ingest, pack } = content

  const active = r.allItems.filter((i) => !r.disabledIds.has(i.id))

  // Rule 3: unique ids.
  const seen = new Set<string>()
  const dup = new Set<string>()
  for (const it of r.allItems) {
    if (seen.has(it.id)) dup.add(it.id)
    seen.add(it.id)
  }
  for (const id of dup)
    errors.push({
      code: 'id-duplicate',
      itemId: id,
      message: `${id}: item id is not unique in the pack`,
    })

  if (!pack) return { errors, warnings, stats: null }

  // Rule 2.
  if (ingest && pack.meta.pdfSha256 !== ingest.pdfSha256) {
    errors.push({
      code: 'sha-mismatch',
      file: 'pack.json',
      message: `pack.json: meta.pdfSha256 (${pack.meta.pdfSha256}) does not equal ingest.json pdfSha256 (${ingest.pdfSha256})`,
    })
  }

  const conceptIds = new Set(pack.concepts.map((c) => c.id))
  if (conceptIds.size !== pack.concepts.length) {
    errors.push({
      code: 'concept-duplicate',
      file: 'pack.json',
      message: 'pack.json: concept ids are not unique',
    })
  }

  if (ingest) {
    const pages = new Map(ingest.pages.map((p) => [p.index, p]))
    // Rule 5 for pack.json itself.
    for (const c of pack.concepts) {
      for (const s of c.slides) {
        if (!pages.has(s))
          errors.push({
            code: 'unknown-slide',
            file: 'pack.json',
            message: `pack.json: concept ${c.id} refers to missing slide ${s}`,
          })
      }
    }
    for (const sl of pack.slides) {
      if (!pages.has(sl.index))
        errors.push({
          code: 'unknown-slide',
          file: 'pack.json',
          message: `pack.json: slides entry ${sl.index} does not exist in ingest.json`,
        })
      for (const c of sl.conceptIds) {
        if (!conceptIds.has(c))
          errors.push({
            code: 'unknown-concept',
            file: 'pack.json',
            message: `pack.json: slide ${sl.index} refers to unknown concept "${c}"`,
          })
      }
    }
    for (const it of r.allItems) {
      checkItem(it, r.itemFile.get(it), pages, conceptIds, errors, warnings)
    }
  } else {
    // Without ingest.json only ingest-free rules can run.
    for (const it of r.allItems) {
      for (const c of it.conceptIds) {
        if (!conceptIds.has(c))
          errors.push({
            code: 'unknown-concept',
            itemId: it.id,
            message: `${it.id}: conceptIds refers to unknown concept "${c}"`,
          })
      }
    }
  }

  // Rule 4: every concept is used.
  // Skipped when some item failed to load: its concepts would be reported as unused (noise).
  const itemsIncomplete = r.errors.some(
    (e) => e.file?.startsWith('items/') || e.file === 'overrides.json',
  )
  const used = new Set(r.allItems.flatMap((i) => i.conceptIds))
  for (const c of pack.concepts) {
    if (!used.has(c.id) && !itemsIncomplete) {
      errors.push({
        code: 'concept-unused',
        file: 'pack.json',
        message: `pack.json: concept ${c.id} ("${c.name}") is used by no item`,
      })
    }
  }

  const stats = computeStats(active, r.allItems.length - active.length, pack, ingest)
  checkDistributions(active, pack, stats, warnings)
  return { errors, warnings, stats }
}
