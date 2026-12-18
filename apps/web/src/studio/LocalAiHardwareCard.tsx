import { ANSWER_COLORS, Chip, colors } from '@afterparty/theme'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { formatBytes, type Hardware, type PresetView } from './local-ai.ts'
import { StudioSection } from './StudioSection.tsx'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(160px, 240px) 1fr', gap: 12 }}>
      <dt style={{ color: colors.muted }}>{label}</dt>
      <dd style={{ margin: 0 }}>{children}</dd>
    </div>
  )
}

/** "This computer" (T7.10): RAM, CPU, disk, GPU hints and the preset that fits. */
export function LocalAiHardwareCard({
  num,
  hardware,
  presets,
  error,
}: {
  num: number
  hardware: Hardware | null
  presets: PresetView[]
  error: string | null
}) {
  const { t } = useTranslation()
  const unknown = t('studio.localAi.hw.unknown')
  const recommended = presets.find((p) => p.id === hardware?.recommendation.presetId)
  return (
    <StudioSection num={num} title={t('studio.localAi.hw.title')} color={ANSWER_COLORS.circle}>
      {error ? <p className="ap-hint ap-hint--error">⚠ {error}</p> : null}
      {!hardware && !error ? <p className="ap-hint">{t('studio.localAi.hw.checking')}</p> : null}
      {hardware ? (
        <>
          <dl style={{ margin: 0, display: 'grid', gap: 8 }}>
            <Row label={t('studio.localAi.hw.ram')}>
              {t('studio.localAi.hw.ramValue', {
                total: formatBytes(hardware.ram.totalBytes),
                free: formatBytes(hardware.ram.freeBytes),
              })}
            </Row>
            <Row label={t('studio.localAi.hw.cpu')}>
              {t('studio.localAi.hw.cpuValue', {
                model: hardware.cpu.model,
                cores: hardware.cpu.cores,
              })}
            </Row>
            <Row label={t('studio.localAi.hw.disk')}>
              {hardware.disk.freeBytes === null ? unknown : formatBytes(hardware.disk.freeBytes)}
            </Row>
            <Row label={t('studio.localAi.hw.gpu')}>
              {hardware.gpus.length === 0
                ? t('studio.localAi.hw.noGpu')
                : hardware.gpus
                    .map((g) => (g.vramBytes ? `${g.name} (${formatBytes(g.vramBytes)})` : g.name))
                    .join(', ')}
            </Row>
            <Row label={t('studio.localAi.hw.accel')}>
              {t(`studio.localAi.accel.${hardware.accelerator}`)}
            </Row>
          </dl>
          <div>
            {recommended ? (
              <Chip color={colors.correct} style={{ fontSize: 20 }}>
                ★ {t('studio.localAi.hw.recommend', { name: recommended.name })}
              </Chip>
            ) : (
              <p className="ap-hint ap-hint--error" style={{ margin: 0 }}>
                ⚠ {t('studio.localAi.hw.recommendNone')}
              </p>
            )}
          </div>
        </>
      ) : null}
    </StudioSection>
  )
}
