import { ANSWER_COLORS, SketchButton } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { GenSettings } from './generation.ts'
import { OnlineProviderForm } from './OnlineProviderForm.tsx'
import { initialPreset, ONLINE_PRESETS, type OnlinePresetId, presetById } from './online-presets.ts'
import { StudioSection } from './StudioSection.tsx'

/** Section 2: connect a hosted model with an API key (Anthropic or any OpenAI-compatible host). */
export function AiOnlineSection({
  settings,
  onSave,
}: {
  settings: GenSettings
  onSave: (patch: Partial<GenSettings>) => void
}) {
  const { t } = useTranslation()
  const [id, setId] = useState<OnlinePresetId>(() => initialPreset(settings))
  const preset = presetById(id)
  return (
    <StudioSection
      num={2}
      title={t('studio.optionsAi.online.title')}
      color={ANSWER_COLORS.triangle}
    >
      <p style={{ margin: 0 }}>{t('studio.optionsAi.online.intro')}</p>
      <fieldset
        aria-label={t('studio.optionsAi.online.presets')}
        style={{
          border: 'none',
          margin: 0,
          padding: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: 12,
        }}
      >
        {ONLINE_PRESETS.map((p) => (
          <SketchButton
            key={p.id}
            seed={`preset-${p.id}`}
            fill={p.id === id ? ANSWER_COLORS.square : undefined}
            aria-pressed={p.id === id}
            onClick={() => setId(p.id)}
            style={{ width: '100%', textAlign: 'left', padding: '12px 16px', minHeight: 48 }}
          >
            <b>{t(`studio.optionsAi.preset.${p.id}`)}</b>
          </SketchButton>
        ))}
      </fieldset>
      <OnlineProviderForm key={id} preset={preset} settings={settings} onSave={onSave} />
    </StudioSection>
  )
}
