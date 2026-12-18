import { ANSWER_COLORS, colors } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { Field } from './Field.tsx'
import { SpritePackSelect } from './SpritePackSelect.tsx'
import { StudioSection } from './StudioSection.tsx'
import type { SessionFlags } from './session-body.ts'
import { ThemeSelect } from './ThemeSelect.tsx'
import type { SessionSetup } from './use-session-setup.ts'

const FLAG_ROWS: { key: keyof SessionFlags; label: string }[] = [
  { key: 'qte', label: 'studio.qte' },
  { key: 'phoneText', label: 'studio.phoneText' },
  { key: 'showMap', label: 'studio.showMap' },
  { key: 'powerUps', label: 'studio.powerUps' },
  { key: 'allIn', label: 'studio.allIn' },
  { key: 'bets', label: 'studio.bets' },
  { key: 'adapt', label: 'studio.adapt' },
]

/** Section 4: slide range, game toggles, look and characters. */
export function GameOptionsSection({
  setup,
  slideCount,
  slidesValid,
}: {
  setup: SessionSetup
  slideCount: number | undefined
  slidesValid: boolean
}) {
  const { t } = useTranslation()
  return (
    <StudioSection num={4} title={t('studio.options')} color={ANSWER_COLORS.star}>
      <Field
        label={`${t('studio.slides')}${slideCount ? ` ${t('studio.slidesOf', { count: slideCount })}` : ''}`}
        hint={slidesValid ? t('studio.slidesHint') : `⚠ ${t('studio.slidesInvalid')}`}
        error={!slidesValid}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            value={setup.slideText}
            placeholder={t('studio.slidesPlaceholder')}
            onChange={(e) => setup.setSlideText(e.target.value)}
            aria-invalid={!slidesValid}
            style={{ maxWidth: 460, borderColor: slidesValid ? colors.ink : colors.wrong }}
          />
        )}
      </Field>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {FLAG_ROWS.map((row) => (
          <label key={row.key} className="ap-check">
            <input
              type="checkbox"
              checked={setup.flags[row.key]}
              onChange={(e) => setup.setFlag(row.key, e.target.checked)}
            />
            {t(row.label)}
          </label>
        ))}
      </div>
      <ThemeSelect choice={setup.themeChoice} />
      <SpritePackSelect choice={setup.spriteChoice} />
    </StudioSection>
  )
}
