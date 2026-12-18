import { ANSWER_COLORS, SketchButton } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { formatPace } from '../host/pace.ts'
import { StudioSection } from './StudioSection.tsx'
import { TIME_PRESETS, type TimeScale } from './session-body.ts'

/** Section 3: time per answer presets. */
export function TimeScaleSection({
  value,
  onChange,
}: {
  value: TimeScale
  onChange: (v: TimeScale) => void
}) {
  const { t, i18n } = useTranslation()
  return (
    <StudioSection num={3} title={t('studio.timeScale')} color={ANSWER_COLORS.square}>
      <fieldset
        aria-label={t('studio.timeScale')}
        style={{
          border: 'none',
          margin: 0,
          padding: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 12,
        }}
      >
        {TIME_PRESETS.map((p) => (
          <SketchButton
            key={p.value}
            seed={`time-${p.key}`}
            fill={value === p.value ? ANSWER_COLORS.triangle : undefined}
            aria-pressed={value === p.value}
            onClick={() => onChange(p.value)}
            style={{ width: '100%', textAlign: 'left', padding: '12px 16px' }}
          >
            <b>
              {t(`studio.time.${p.key}.label`)} ({formatPace(p.value, i18n.language)})
            </b>
            <br />
            <small style={{ fontSize: 17 }}>{t(`studio.time.${p.key}.hint`)}</small>
          </SketchButton>
        ))}
      </fieldset>
      <p className="ap-hint">{t('studio.time.modeNote')}</p>
    </StudioSection>
  )
}
