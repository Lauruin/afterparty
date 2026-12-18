import { ANSWER_COLORS, Chip, SketchButton } from '@afterparty/theme'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { DeckUploadForm } from './DeckUploadForm.tsx'
import type { JobView } from './generation.ts'
import { uploadDeck } from './generation-api.ts'
import type { ImportDeck } from './import-api.ts'
import { StudioSection } from './StudioSection.tsx'
import { useGeneration } from './use-generation.ts'

/** Import step 1: choose the deck the other agent writes questions for, or upload a new one. */
export function ImportDeckStep({
  decks,
  selected,
  onSelect,
  onDecksChanged,
}: {
  /** null while the list loads. */
  decks: ImportDeck[] | null
  selected: string | null
  onSelect: (slug: string) => void
  onDecksChanged: () => void
}) {
  const { t } = useTranslation()
  const uploaded = useRef(new Set<string>())
  const { state, offline, track } = useGeneration((job) => {
    if (job.kind !== 'ingest') return
    onDecksChanged()
    if (job.state === 'done' && uploaded.current.has(job.id)) onSelect(job.slug)
  })
  const reading = (state?.jobs ?? []).filter(
    (j) => j.kind === 'ingest' && uploaded.current.has(j.id) && j.state !== 'done',
  )
  const chosen = decks?.find((d) => d.slug === selected) ?? null

  async function upload(file: File, slug: string) {
    const job = await uploadDeck(file, slug)
    uploaded.current.add(job.id)
    track(job)
  }

  return (
    <StudioSection num={1} title={t('studio.import.deckTitle')} color={ANSWER_COLORS.circle}>
      <p style={{ margin: 0 }}>{t('studio.import.deckIntro')}</p>
      {decks && decks.length > 0 ? (
        <fieldset style={{ display: 'grid', gap: 8, border: 0, margin: 0, padding: 0 }}>
          <legend className="ap-field__label">{t('studio.import.deckList')}</legend>
          {decks.map((d) => {
            const on = d.slug === selected
            return (
              <div
                key={d.slug}
                style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}
              >
                <SketchButton
                  seed={`import-deck-${d.slug}`}
                  fill={on ? ANSWER_COLORS.star : undefined}
                  fillStyle="solid"
                  aria-pressed={on}
                  onClick={() => onSelect(d.slug)}
                  style={{ minWidth: 220, textAlign: 'left' }}
                >
                  {on ? '✓ ' : ''}
                  {d.slug}
                </SketchButton>
                <span className="ap-hint" style={{ flex: 1, minWidth: 180 }}>
                  {d.sourceFile} · {t('studio.slideCount', { count: d.pageCount })}
                </span>
                {d.hasPack ? <Chip>{t('studio.import.hasQuestions')}</Chip> : null}
              </div>
            )
          })}
        </fieldset>
      ) : decks ? (
        <p className="ap-hint">{t('studio.import.noDecks')}</p>
      ) : null}
      {chosen?.hasPack ? (
        <p role="status" className="ap-hint ap-hint--error">
          ⚠ {t('studio.import.replaceWarning', { slug: chosen.slug })}
        </p>
      ) : null}
      <span className="ap-field__label">{t('studio.import.uploadNew')}</span>
      <DeckUploadForm
        seed="import"
        maxBytes={state?.maxUploadBytes ?? 100 * 1024 * 1024}
        onUpload={upload}
      />
      {offline ? <p className="ap-hint ap-hint--error">⚠ {t('studio.gen.offline')}</p> : null}
      {reading.map((job) => (
        <ReadingLine key={job.id} job={job} />
      ))}
    </StudioSection>
  )
}

function ReadingLine({ job }: { job: JobView }) {
  const { t } = useTranslation()
  const p = job.progress
  const detail =
    job.state === 'failed'
      ? (job.error?.message ?? t('studio.gen.state.failed'))
      : p?.phase === 'ingest' && p.pages > 0
        ? t('studio.gen.step.page', { page: p.page, pages: p.pages })
        : t(`studio.gen.state.${job.state}`)
  return (
    <p
      role={job.state === 'failed' ? 'alert' : 'status'}
      className={job.state === 'failed' ? 'ap-hint ap-hint--error' : 'ap-hint'}
    >
      {job.state === 'failed' ? '⚠ ' : '… '}
      {t('studio.gen.kind.ingest', { slug: job.slug })}: {detail}
    </p>
  )
}
