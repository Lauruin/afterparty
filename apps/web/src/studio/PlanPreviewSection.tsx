import { ANSWER_COLORS, Chip, colors, SketchButton } from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { modeKey } from '../i18n/index.ts'
import { fetchPlanPreview, type PlanPreview, warningParts } from './items-api.ts'
import { StudioSection } from './StudioSection.tsx'

/**
 * Section before "Start session": what the director would play with the current setup, each
 * round with its reason. A sample (random seed); the real session draws its own.
 */
export function PlanPreviewSection({
  num,
  body,
  disabled,
}: {
  num: number
  /** The body of `POST /api/sessions`: same pack and setup. */
  body: { packSlug: string; setup: unknown }
  disabled: boolean
}) {
  const { t } = useTranslation()
  const [result, setResult] = useState<PlanPreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const key = JSON.stringify(body)

  // A preview belongs to the setup it was made for; changing it clears the preview.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` is the signal
  useEffect(() => {
    setResult(null)
    setError(null)
  }, [key])

  async function run() {
    setBusy(true)
    setError(null)
    try {
      setResult(await fetchPlanPreview(body))
    } catch (e) {
      setResult(null)
      setError(t('studio.plan.error', { message: e instanceof Error ? e.message : String(e) }))
    } finally {
      setBusy(false)
    }
  }

  const minutes = result
    ? Math.round(result.rounds.reduce((n, r) => n + r.estimatedSeconds, 0) / 60)
    : 0
  return (
    <StudioSection
      num={num}
      title={t('studio.plan.title')}
      color={ANSWER_COLORS.square}
      aside={
        <SketchButton seed="plan-preview" disabled={disabled || busy} onClick={() => void run()}>
          {result ? `↻ ${t('studio.plan.again')}` : t('studio.plan.show')}
        </SketchButton>
      }
    >
      {!result && !error ? <p className="ap-hint">{t('studio.plan.hint')}</p> : null}
      {error ? <p className="ap-hint ap-hint--error">⚠ {error}</p> : null}
      {result ? (
        <>
          <p className="ap-hint">
            {t('studio.plan.summary', { rounds: result.rounds.length, minutes })}
          </p>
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
            {result.rounds.map((r, i) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: the plan order is the identity
                key={`${r.modeId}-${i}`}
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'baseline',
                  flexWrap: 'wrap',
                  padding: '6px 12px',
                  border: `2px solid ${colors.shadow}`,
                  borderRadius: 10,
                  fontSize: 20,
                }}
              >
                <span style={{ color: colors.muted, width: 28 }}>{i + 1}.</span>
                <b>{t(modeKey(r.modeId, 'title'))}</b>
                <Chip>{t('studio.plan.items', { count: r.itemIds.length })}</Chip>
                <Chip>
                  {t('studio.plan.minutes', {
                    count: Math.max(1, Math.round(r.estimatedSeconds / 60)),
                  })}
                </Chip>
                <span style={{ flexBasis: '100%', paddingLeft: 40 }} className="ap-hint">
                  {t(r.reason.key, r.reason.params)}
                </span>
              </li>
            ))}
          </ol>
          {result.warnings.map((w) => {
            const { key: k, arg } = warningParts(w)
            return (
              <p key={w} className="ap-hint ap-hint--error">
                ⚠ {t(k, { arg, defaultValue: w })}
              </p>
            )
          })}
        </>
      ) : null}
    </StudioSection>
  )
}
