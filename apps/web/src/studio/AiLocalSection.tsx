import { ANSWER_COLORS, colors, SketchButton } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import type { LocalAiStatus } from './local-ai.ts'
import { StudioSection } from './StudioSection.tsx'

/** Section 1: the built-in model manager (status, read-only) and local servers. */
export function AiLocalSection({
  status,
  failed,
}: {
  status: LocalAiStatus | null
  failed: boolean
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const model = status?.presets.find((p) => p.id === status.activePreset)?.name ?? ''
  const line = status
    ? t(`studio.optionsAi.local.status.${status.readiness}`, { model })
    : failed
      ? t('studio.optionsAi.local.unknown')
      : t('studio.optionsAi.local.checking')
  const runtime = status && status.readiness === 'ready' ? status.runtime.status : null
  return (
    <StudioSection num={1} title={t('studio.optionsAi.local.title')} color={ANSWER_COLORS.circle}>
      <p style={{ margin: 0 }}>{t('studio.optionsAi.local.intro')}</p>
      <div style={{ display: 'grid', gap: 6 }}>
        <b>{t('studio.optionsAi.local.managed')}</b>
        <span role="status">
          {status?.readiness === 'ready' ? '✓' : '○'} {line}
        </span>
        {runtime ? (
          <span style={{ color: colors.muted }}>
            {t(`studio.optionsAi.local.runtime.${runtime}`)}
          </span>
        ) : null}
      </div>
      <div>
        <SketchButton
          seed="options-local-manage"
          onClick={() => navigate('/studio/local-ai')}
          style={{ minHeight: 48 }}
        >
          {t('studio.optionsAi.local.manage')} →
        </SketchButton>
      </div>
      <p style={{ margin: 0 }}>
        <b>{t('studio.optionsAi.local.servers')}</b> {t('studio.optionsAi.local.serversHint')}{' '}
        <Link to="/studio/local-ai#engines" style={{ color: colors.ink }}>
          {t('studio.optionsAi.local.serversLink')} →
        </Link>
      </p>
    </StudioSection>
  )
}
