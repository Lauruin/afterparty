import { ANSWER_COLORS, Chip, categoryStyle, colors, SketchButton } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { modeKey } from '../i18n/index.ts'
import { StudioSection } from './StudioSection.tsx'
import type { SessionSetup } from './use-session-setup.ts'

/** A mode of the catalogue with the item count the chosen pack has for it. */
export interface ModeAvailability {
  mode: { id: string; category: string }
  count: number
  ok: boolean
}

/** Section 2: auto duration or hand-picked rounds. */
export function SessionSetupSection({
  setup,
  available,
}: {
  setup: SessionSetup
  available: ModeAvailability[]
}) {
  const { t } = useTranslation()
  const { kind, setKind, duration, setDuration, rounds, setRounds } = setup
  return (
    <StudioSection
      num={2}
      title={t('studio.setup')}
      color={ANSWER_COLORS.triangle}
      aside={
        <fieldset
          aria-label={t('studio.setup')}
          style={{ display: 'flex', gap: 10, border: 'none', margin: 0, padding: 0 }}
        >
          <SketchButton
            seed="k1"
            fill={kind === 'auto' ? ANSWER_COLORS.circle : undefined}
            onClick={() => setKind('auto')}
            aria-pressed={kind === 'auto'}
          >
            {t('studio.auto')}
          </SketchButton>
          <SketchButton
            seed="k2"
            fill={kind === 'manual' ? ANSWER_COLORS.circle : undefined}
            onClick={() => setKind('manual')}
            aria-pressed={kind === 'manual'}
          >
            {t('studio.manual')}
          </SketchButton>
        </fieldset>
      }
    >
      {kind === 'auto' ? (
        <>
          <p className="ap-hint">{t('studio.autoHint')}</p>
          <label className="ap-field">
            <span className="ap-field__label">{t('studio.duration')}</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <input
                type="range"
                min={4}
                max={30}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                style={{ flex: 1, maxWidth: 420, minHeight: 48 }}
              />
              <Chip style={{ fontSize: 22, minWidth: 64, justifyContent: 'center' }}>
                <b>{duration}</b>
              </Chip>
            </span>
          </label>
        </>
      ) : (
        <>
          <p className="ap-hint">{t('studio.manualHint')}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {available.map(({ mode, count, ok }) => (
              <SketchButton
                key={mode.id}
                seed={`add-${mode.id}`}
                disabled={!ok}
                onClick={() => setRounds((r) => [...r, mode.id])}
                title={ok ? undefined : t('studio.notEnough')}
                style={{ fontSize: 20 }}
              >
                <span
                  aria-hidden="true"
                  className="ap-chip__swatch"
                  style={{
                    background: categoryStyle(mode.category).color,
                    marginRight: 6,
                    verticalAlign: '-0.05em',
                  }}
                />
                + {t(modeKey(mode.id, 'title'))} <small>({count})</small>
              </SketchButton>
            ))}
          </div>
          {rounds.length === 0 ? (
            <p className="ap-hint">{t('studio.noRounds')}</p>
          ) : (
            <ol
              style={{
                margin: 0,
                padding: 0,
                listStyle: 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              {rounds.map((id, i) => (
                <li
                  // biome-ignore lint/suspicious/noArrayIndexKey: the list order is the identity
                  key={`${id}-${i}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    fontSize: 22,
                    padding: '4px 4px 4px 12px',
                    border: `2px solid ${colors.shadow}`,
                    borderRadius: 10,
                  }}
                >
                  <span style={{ color: colors.muted, width: 28 }}>{i + 1}.</span>
                  <span style={{ flex: 1 }}>{t(modeKey(id, 'title'))}</span>
                  <SketchButton
                    seed={`rm${i}`}
                    onClick={() => setRounds((r) => r.filter((_, j) => j !== i))}
                    style={{ fontSize: 18 }}
                  >
                    ✕ {t('studio.remove')}
                  </SketchButton>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </StudioSection>
  )
}
