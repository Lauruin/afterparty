import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Ingest } from '@afterparty/pack-schema'
import type { PromptSources } from '../src/prompts/sources.ts'
import type { Plan } from '../src/schemas.ts'

/** A 1x1 PNG: enough for the image parts (the fake provider never looks at it). */
export const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

export const SHA = 'a'.repeat(64)

const PAGES = [
  'How bicycle gears work\nA short introduction',
  'Gear ratio\nChainring teeth divided by cog teeth\nA bigger ratio is harder to pedal',
  'Cadence\nCadence is how fast you pedal in rpm\nCyclists pedal at about 90 rpm',
]

export function makeIngest(texts: readonly string[] = PAGES): Ingest {
  return {
    schemaVersion: 1,
    sourceFile: 'gears.pdf',
    pdfSha256: SHA,
    pageCount: texts.length,
    createdAt: '2026-12-17T10:00:00.000Z',
    deckPalette: [],
    pages: texts.map((text, i) => {
      const n = String(i + 1).padStart(3, '0')
      return {
        index: i + 1,
        width: 960,
        height: 540,
        image: `slides/${n}.png`,
        imageSmall: `slides/${n}.webp`,
        hasTextLayer: true,
        dupOf: null,
        text,
        blocks: text.split('\n').map((t, b) => ({
          id: `p${i + 1}-b${b + 1}`,
          text: t,
          bbox: [0.1, 0.1 + b * 0.2, 0.5, 0.1] as [number, number, number, number],
          fontSize: 0.05,
        })),
      }
    }),
  }
}

/** A pack folder `<tmp>/gears` with ingest.json and slide PNGs. */
export function makePackDir(ingest: Ingest = makeIngest()): string {
  const dir = join(mkdtempSync(join(tmpdir(), 'ap-gen-')), 'gears')
  mkdirSync(join(dir, 'slides'), { recursive: true })
  writeFileSync(join(dir, 'ingest.json'), JSON.stringify(ingest))
  for (const p of ingest.pages) writeFileSync(join(dir, p.image), TINY_PNG)
  return dir
}

/** Small stand-ins for the markdown prompt sources (the real files are tested separately). */
export const SOURCES: PromptSources = {
  guide: '# Question writing guide (guideVersion: 1)\n\nOnly the deck is truth.\n',
  generateSkill:
    "---\nname: generate-pack\n---\n# generate-pack\n\n### 5. Write the items, one type at a time\n\nCopy quotes exactly.\n\n## Don'ts\n\n- Don't invent facts.\n",
  reviewSkill:
    '---\nname: review-pack\n---\n# review-pack\n\n## Procedure\n\nCheck every item.\n\n## Severity\n\n- critical: wrong answer\n',
}

export const PLAN: Plan = {
  title: 'How bicycle gears work',
  language: 'en',
  concepts: [
    {
      id: 'c-01',
      name: 'Gear ratio',
      summary: 'Chainring teeth divided by cog teeth.',
      importance: 3,
      slides: [2],
    },
    { id: 'c-02', name: 'Cadence', summary: 'How fast you pedal.', importance: 2, slides: [3] },
  ],
  slides: [
    { index: 1, kind: 'title', include: false, conceptIds: [] },
    { index: 2, kind: 'text', include: true, conceptIds: ['c-01'] },
    { index: 3, kind: 'text', include: true, conceptIds: ['c-02'] },
  ],
  deckSummary: 'How gears keep cadence steady.',
  audienceGuess: 'Beginners',
  suggestedArc: [{ modeId: 'pop-quiz', reason: 'Warm-up' }],
  avoidModes: [],
}

export const MCQ = {
  type: 'mcq',
  conceptIds: ['c-01'],
  difficulty: 2,
  bloom: 'understand',
  slideRefs: [2],
  evidence: [{ slide: 2, quote: 'Chainring teeth divided by cog teeth' }],
  explanation: 'The ratio compares the teeth of the front and the rear gear.',
  prompt: 'How is the gear ratio calculated?',
  options: [
    'Chainring teeth / cog teeth',
    'Cog teeth / chainring teeth',
    'Wheel size / crank length',
    'Cadence / riding speed',
  ],
  correctIndex: 0,
}

export const TF = {
  type: 'truefalse',
  conceptIds: ['c-02'],
  difficulty: 1,
  bloom: 'remember',
  slideRefs: [3],
  evidence: [{ slide: 3, quote: 'Cyclists pedal at about 90 rpm' }],
  explanation: 'The deck gives about 90 rpm as a typical cadence.',
  statement: 'Cyclists pedal at about 90 rpm.',
  isTrue: true,
}

/** TF whose quote is not on the slide (validator: quote-not-found → repair). */
export const TF_BAD_QUOTE = {
  ...TF,
  evidence: [{ slide: 3, quote: 'Cyclists pedal at 120 rpm' }],
}
