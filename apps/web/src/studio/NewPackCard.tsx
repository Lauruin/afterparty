import { ANSWER_COLORS, colors, SketchButton } from '@afterparty/theme'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { load, save } from '../net/storage.ts'
import { DeckUploadForm } from './DeckUploadForm.tsx'
import { GenerateForm, type GenTarget } from './GenerateForm.tsx'
import { GenerationJobs } from './GenerationJobs.tsx'
import {
  canSetUpDeck,
  type DeckDraft,
  GEN_STORAGE_KEY,
  type GenSettings,
  isActiveJob,
  parseGenSettings,
  serializeGenSettings,
} from './generation.ts'
import { fetchDecks, fetchGeneratorMeta, uploadDeck } from './generation-api.ts'
import { StudioSection } from './StudioSection.tsx'
import { formatSlideRange } from './slide-range.ts'
import { useGeneration } from './use-generation.ts'

/** "Regenerate" request from the pack list; `nonce` makes a repeated click count. */
export type RegenerateRequest = { slug: string; title: string; pageCount: number; nonce: number }

/**
 * Studio "New pack" card (T7.1 part 2, T7.12, T7.13, D86): upload a PDF/PPTX, then pick slides,
 * write instructions and a model, and follow the generation job until the pack is in the list.
 */
export function NewPackCard({
  num,
  regenerate,
  onPackReady,
  onUsePack,
}: {
  num: number
  regenerate: RegenerateRequest | null
  /** A generation finished: reload the pack list. */
  onPackReady: (slug: string) => void
  /** "Use this pack": select it for the next session. */
  onUsePack: (slug: string) => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [settings, setSettings] = useState<GenSettings>(() =>
    parseGenSettings(load(GEN_STORAGE_KEY)),
  )
  const [decks, setDecks] = useState<DeckDraft[]>([])
  const [target, setTarget] = useState<GenTarget | null>(null)
  const uploaded = useRef(new Set<string>())
  const card = useRef<HTMLDivElement>(null)

  const reloadDecks = useCallback(() => {
    fetchDecks()
      .then(setDecks)
      .catch(() => setDecks([]))
  }, [])
  useEffect(reloadDecks, [reloadDecks])

  const deckTarget = (d: { slug: string; pageCount: number }): GenTarget => ({
    slug: d.slug,
    pageCount: d.pageCount,
    regenerate: false,
    slideText: '',
    instructions: '',
  })

  const { state, offline, track } = useGeneration((job) => {
    if (job.kind === 'ingest') {
      reloadDecks()
      const r = job.result
      if (job.state === 'done' && r?.phase === 'ingest' && uploaded.current.has(job.id)) {
        setTarget(deckTarget({ slug: job.slug, pageCount: r.pageCount }))
      }
    } else if (job.state === 'done') {
      reloadDecks()
      onPackReady(job.slug)
    }
  })
  const maxBytes = state?.maxUploadBytes ?? 100 * 1024 * 1024
  const jobs = state?.jobs ?? []
  const busySlugs = new Set(jobs.filter(isActiveJob).map((j) => j.slug))

  useEffect(() => {
    if (!regenerate) return
    let live = true
    fetchGeneratorMeta(regenerate.slug)
      .catch(() => null)
      .then((meta) => {
        if (!live) return
        setTarget({
          slug: regenerate.slug,
          title: regenerate.title,
          pageCount: regenerate.pageCount,
          regenerate: true,
          slideText: formatSlideRange(meta?.slides ?? []),
          instructions: meta?.instructions ?? '',
        })
        card.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    return () => {
      live = false
    }
  }, [regenerate])

  function patchSettings(patch: Partial<GenSettings>) {
    setSettings((s) => {
      const next = { ...s, ...patch }
      save(GEN_STORAGE_KEY, serializeGenSettings(next))
      return next
    })
  }

  async function upload(file: File, slug: string) {
    const job = await uploadDeck(file, slug)
    uploaded.current.add(job.id)
    track(job)
  }

  const waiting = decks.filter((d) => d.slug !== target?.slug && !busySlugs.has(d.slug))

  return (
    <div ref={card} style={{ scrollMarginTop: 16 }}>
      <StudioSection num={num} title={t('studio.gen.title')} color={ANSWER_COLORS.circle}>
        <p style={{ margin: 0 }}>{t('studio.gen.intro')}</p>
        <DeckUploadForm maxBytes={maxBytes} onUpload={upload} />
        {offline ? <p className="ap-hint ap-hint--error">⚠ {t('studio.gen.offline')}</p> : null}
        {waiting.length > 0 ? (
          <div style={{ display: 'grid', gap: 8 }}>
            <span className="ap-field__label">{t('studio.gen.waiting')}</span>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
              {waiting.map((d) => (
                <li
                  key={d.slug}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}
                >
                  <span style={{ flex: 1, minWidth: 200 }}>
                    <b>{d.slug}</b>{' '}
                    <span style={{ color: colors.muted, fontSize: 16 }}>
                      {d.sourceFile} · {t('studio.slideCount', { count: d.pageCount })}
                    </span>
                  </span>
                  <SketchButton seed={`deck-${d.slug}`} onClick={() => setTarget(deckTarget(d))}>
                    → {t('studio.gen.setUp')}
                  </SketchButton>
                  <SketchButton
                    seed={`deck-agent-${d.slug}`}
                    onClick={() =>
                      navigate(`/studio/create/import?deck=${encodeURIComponent(d.slug)}`)
                    }
                  >
                    → {t('studio.gen.useAgent')}
                  </SketchButton>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {target ? (
          <GenerateForm
            key={`${target.slug}-${regenerate?.nonce ?? 0}-${target.regenerate}`}
            target={target}
            settings={settings}
            onSettings={patchSettings}
            managedAvailable={state?.managed.available ?? false}
            engines={state?.engines ?? []}
            onStarted={(job) => {
              track(job)
              setTarget(null)
            }}
            onClose={() => setTarget(null)}
          />
        ) : null}
        <GenerationJobs
          jobs={jobs}
          onChanged={track}
          onSetUp={(job) => {
            const r = job.result
            if (r?.phase === 'ingest')
              setTarget(deckTarget({ slug: job.slug, pageCount: r.pageCount }))
          }}
          canSetUp={(slug) => canSetUpDeck(slug, decks, busySlugs)}
          onUsePack={onUsePack}
        />
      </StudioSection>
    </div>
  )
}
