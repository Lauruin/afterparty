import { ANSWER_COLORS, Chip, colors, SketchButton } from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LocalAiTaskLine } from './LocalAiTaskLine.tsx'
import { type Hardware, type LocalAiStatus, localAiApi, type Variant } from './local-ai.ts'
import { StudioSection } from './StudioSection.tsx'
import type { useLocalAi } from './use-local-ai.ts'

const STATUS_COLOR = {
  stopped: colors.ghost,
  starting: colors.yellow,
  ready: colors.correct,
  failed: colors.wrong,
} as const

/** "Model server" (T7.10, D77): which llama-server is used, download a build, start/stop, log. */
export function LocalAiRuntimeCard({
  num,
  status: s,
  hardware,
  run,
}: {
  num: number
  status: LocalAiStatus
  hardware: Hardware | null
  run: ReturnType<typeof useLocalAi>['run']
}) {
  const { t } = useTranslation()
  const [variant, setVariant] = useState<Variant | null>(null)
  const [error, setError] = useState<string | null>(null)
  const variants = s.release.variants
  useEffect(() => {
    setVariant(
      (v) => v ?? s.installedVariant ?? hardware?.recommendedVariant ?? variants[0] ?? null,
    )
  }, [s.installedVariant, hardware, variants])
  const act = async (fn: () => Promise<LocalAiStatus>) => setError(await run(fn))
  const task = s.task?.target.kind === 'runtime' ? s.task : null
  const downloading = s.task?.state === 'running'
  const rt = s.runtime
  const active = s.presets.find((p) => p.id === s.activePreset)
  const b = s.binary

  return (
    <StudioSection num={num} title={t('studio.localAi.runtime.title')} color={ANSWER_COLORS.square}>
      <p style={{ margin: 0 }}>{t('studio.localAi.runtime.intro')}</p>
      <p
        role="status"
        className={s.readiness === 'ready' ? 'ap-hint' : 'ap-hint ap-hint--error'}
        style={{ margin: 0, fontSize: 20 }}
      >
        {s.readiness === 'ready' ? '✓ ' : '⚠ '}
        {t(`studio.localAi.readiness.${s.readiness}`, { name: active?.name ?? '' })}
      </p>
      <p style={{ margin: 0, overflowWrap: 'anywhere' }}>
        {b
          ? t(`studio.localAi.runtime.binary.${b.source}`, {
              path: b.path,
              variant: s.installedVariant ? t(`studio.localAi.accel.${s.installedVariant}`) : '',
              tag: s.release.tag,
            })
          : t('studio.localAi.runtime.binary.none')}
      </p>
      {variants.length === 0 ? (
        <p className="ap-hint">{t('studio.localAi.runtime.noVariant')}</p>
      ) : (
        <fieldset style={{ border: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
          <legend className="ap-field__label" style={{ marginBottom: 8 }}>
            {t('studio.localAi.runtime.variant', { tag: s.release.tag })}
          </legend>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            {variants.map((v) => (
              <SketchButton
                key={v}
                seed={`variant-${v}`}
                fill={variant === v ? ANSWER_COLORS.square : undefined}
                aria-pressed={variant === v}
                onClick={() => setVariant(v)}
              >
                {t(`studio.localAi.accel.${v}`)}
                {hardware?.recommendedVariant === v ? ' ★' : ''}
              </SketchButton>
            ))}
            {task?.state === 'running' ? (
              <SketchButton seed="rt-cancel" onClick={() => void act(localAiApi.cancelDownload)}>
                ✕ {t('studio.localAi.cancel')}
              </SketchButton>
            ) : (
              <SketchButton
                seed="rt-download"
                fill={colors.note}
                fillStyle="solid"
                disabled={!variant || downloading}
                title={downloading ? t('studio.localAi.models.busy') : undefined}
                onClick={() => variant && void act(() => localAiApi.downloadRuntime(variant))}
              >
                ⬇{' '}
                {s.installedVariant
                  ? t('studio.localAi.runtime.redownload')
                  : t('studio.localAi.runtime.download')}
              </SketchButton>
            )}
          </div>
        </fieldset>
      )}
      {task ? <LocalAiTaskLine task={task} /> : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <Chip color={STATUS_COLOR[rt.status]} style={{ fontSize: 20 }}>
          {t(`studio.localAi.runtime.status.${rt.status}`, {
            port: rt.port ?? '',
            error: rt.error ?? '',
          })}
        </Chip>
        {rt.status === 'ready' || rt.status === 'starting' ? (
          <SketchButton seed="rt-stop" onClick={() => void act(localAiApi.stop)}>
            ■ {t('studio.localAi.runtime.stop')}
          </SketchButton>
        ) : (
          <SketchButton
            seed="rt-start"
            disabled={s.readiness !== 'ready'}
            onClick={() => void act(localAiApi.start)}
          >
            ▶ {t('studio.localAi.runtime.start')}
          </SketchButton>
        )}
      </div>
      {error ? <p className="ap-hint ap-hint--error">⚠ {error}</p> : null}
      {rt.log.length > 0 ? (
        <details>
          <summary style={{ cursor: 'pointer', padding: '12px 0' }}>
            {t('studio.localAi.runtime.log')}
          </summary>
          <pre
            style={{
              margin: 0,
              maxHeight: 240,
              overflow: 'auto',
              fontSize: 13,
              background: colors.paperDeep,
              padding: 12,
              borderRadius: 8,
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
            }}
          >
            {rt.log.join('\n')}
          </pre>
        </details>
      ) : null}
    </StudioSection>
  )
}
