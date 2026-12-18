import { ANSWER_COLORS, Chip, colors, SketchButton } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { formatPace } from '../host/pace.ts'
import { TIME_PRESETS, type TimeScale } from './session-body.ts'

/** Summary chips and the Start button. */
export function StartBar({
  packTitle,
  kind,
  duration,
  roundCount,
  timeScale,
  busy,
  disabled,
  onStart,
}: {
  packTitle: string
  kind: 'auto' | 'manual'
  duration: number
  roundCount: number
  timeScale: TimeScale
  busy: boolean
  disabled: boolean
  onStart: () => void
}) {
  const { t, i18n } = useTranslation()
  const preset = TIME_PRESETS.find((p) => p.value === timeScale)
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        flexWrap: 'wrap',
        padding: '8px 0',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Chip color={ANSWER_COLORS.circle}>{packTitle}</Chip>
        <Chip color={ANSWER_COLORS.triangle}>
          {kind === 'auto'
            ? t('studio.summaryAuto', { min: duration })
            : t('studio.summaryManual', { count: roundCount })}
        </Chip>
        {preset ? (
          <Chip color={ANSWER_COLORS.square}>
            {t(`studio.time.${preset.key}.label`)} ({formatPace(preset.value, i18n.language)})
          </Chip>
        ) : null}
      </div>
      <SketchButton
        seed="start"
        size="big"
        fill={colors.correct}
        disabled={disabled}
        onClick={onStart}
      >
        {busy ? t('studio.starting') : `▶ ${t('studio.start')}`}
      </SketchButton>
    </div>
  )
}
