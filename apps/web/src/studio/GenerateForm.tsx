import { colors, SketchButton } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { EngineView } from './engines.ts'
import { Field } from './Field.tsx'
import { buildStartBody, type GenSettings, type JobView, MAX_INSTRUCTIONS } from './generation.ts'
import { startGeneration } from './generation-api.ts'
import { ProviderFields } from './ProviderFields.tsx'
import { parseSlideRange } from './slide-range.ts'

/** The deck a generation is set up for: a fresh upload or an existing pack (regenerate). */
export type GenTarget = {
  slug: string
  pageCount: number
  /** Pack title when regenerating. */
  title?: string
  regenerate: boolean
  /** Prefill (stored `meta.generator` when regenerating, T7.12/T7.13). */
  slideText: string
  instructions: string
}

/** Slide selection, presenter instructions, model choice, Start (T7.1/T7.12/T7.13). */
export function GenerateForm({
  target,
  settings,
  onSettings,
  managedAvailable,
  engines,
  onStarted,
  onClose,
}: {
  target: GenTarget
  settings: GenSettings
  onSettings: (patch: Partial<GenSettings>) => void
  managedAvailable: boolean
  engines: readonly EngineView[]
  onStarted: (job: JobView) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [slideText, setSlideText] = useState(target.slideText)
  const [instructions, setInstructions] = useState(target.instructions)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const slidesInvalid = parseSlideRange(slideText, target.pageCount) === null
  const built = buildStartBody({
    slug: target.slug,
    pageCount: target.pageCount,
    slideText,
    instructions,
    settings,
    managedAvailable,
    engineIds: engines.map((e) => e.id),
  })

  async function start() {
    if (!built.ok) return
    setBusy(true)
    setError(null)
    try {
      onStarted(await startGeneration(built.body))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        borderTop: `2px dashed ${colors.shadow}`,
        paddingTop: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: 26, flex: 1 }}>
          {target.regenerate
            ? t('studio.gen.regenerateTitle', { title: target.title ?? target.slug })
            : t('studio.gen.generateTitle', { slug: target.slug })}{' '}
          <small style={{ color: colors.muted }}>
            {t('studio.slideCount', { count: target.pageCount })}
          </small>
        </h3>
        <SketchButton seed="gen-close" onClick={onClose}>
          ✕ {t('studio.gen.close')}
        </SketchButton>
      </div>
      {target.regenerate ? <p className="ap-hint">{t('studio.gen.regenerateHint')}</p> : null}
      <Field
        label={t('studio.gen.slides')}
        hint={slidesInvalid ? `⚠ ${t('studio.slidesInvalid')}` : t('studio.gen.slidesHint')}
        error={slidesInvalid}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            value={slideText}
            placeholder={t('studio.slidesPlaceholder')}
            onChange={(e) => setSlideText(e.target.value)}
            aria-invalid={slidesInvalid}
            style={{ maxWidth: 460, borderColor: slidesInvalid ? colors.wrong : colors.ink }}
          />
        )}
      </Field>
      <Field
        label={t('studio.gen.instructions')}
        hint={t('studio.gen.instructionsHint', {
          used: instructions.length,
          max: MAX_INSTRUCTIONS,
        })}
      >
        {(control) => (
          <textarea
            {...control}
            value={instructions}
            rows={4}
            maxLength={MAX_INSTRUCTIONS}
            placeholder={t('studio.gen.instructionsPlaceholder')}
            onChange={(e) => setInstructions(e.target.value)}
            style={{
              maxWidth: 720,
              background: colors.card,
              border: `2.5px solid ${colors.ink}`,
              borderRadius: '6px 10px 5px 9px',
              padding: '10px 12px',
              fontSize: 20,
              resize: 'vertical',
            }}
          />
        )}
      </Field>
      <ProviderFields
        settings={settings}
        onChange={onSettings}
        managedAvailable={managedAvailable}
        engines={engines}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <SketchButton
          seed="gen-start"
          size="big"
          fill={colors.correct}
          disabled={!built.ok || busy}
          onClick={() => void start()}
        >
          {busy
            ? t('studio.gen.starting')
            : `▶ ${t(target.regenerate ? 'studio.gen.startRegenerate' : 'studio.gen.start')}`}
        </SketchButton>
        {!built.ok && built.problem !== 'slides' ? (
          <span className="ap-hint">{t(`studio.gen.problem.${built.problem}`)}</span>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="ap-hint ap-hint--error">
          ⚠ {t('studio.gen.startError', { message: error })}
        </p>
      ) : null}
    </div>
  )
}
