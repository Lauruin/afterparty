import { colors } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { type ProbeError, type ProbeResult, probeErrorKey, verdictOf } from './engines.ts'

function ErrorLine({ error }: { error: ProbeError }) {
  const { t } = useTranslation()
  return (
    <>
      <b>{t(probeErrorKey(error.code))}</b>{' '}
      <code style={{ fontSize: 15, color: colors.muted, overflowWrap: 'anywhere' }}>
        {error.message}
      </code>
    </>
  )
}

/** What "Test connection" found: reachable, models, a text answer, and whether images work. */
export function EnginesTestResult({ result }: { result: ProbeResult }) {
  const { t } = useTranslation()
  const v = verdictOf(result)
  const ok = (text: string) => <li>✓ {text}</li>
  const warn = (node: React.ReactNode) => (
    <li className="ap-hint ap-hint--error" style={{ fontSize: 20 }}>
      ⚠ {node}
    </li>
  )
  return (
    <ul
      aria-label={t('studio.localAi.engines.resultLabel')}
      style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6, fontSize: 20 }}
    >
      {v.kind === 'unreachable' ? warn(<ErrorLine error={v.error} />) : null}
      {v.kind !== 'unreachable' && result.models.length > 0
        ? ok(t('studio.localAi.engines.result.models', { count: result.models.length }))
        : null}
      {v.kind !== 'unreachable' && result.models.length === 0
        ? warn(
            result.listError ? (
              <>
                {t('studio.localAi.engines.result.noList')} <ErrorLine error={result.listError} />
              </>
            ) : (
              t('studio.localAi.engines.result.noModels')
            ),
          )
        : null}
      {v.kind === 'listOnly' ? (
        <li className="ap-hint" style={{ fontSize: 20 }}>
          {t('studio.localAi.engines.result.pickModel')}
        </li>
      ) : null}
      {v.kind === 'textFailed' ? warn(<ErrorLine error={v.error} />) : null}
      {v.kind === 'ready' && result.text?.ok
        ? ok(
            t('studio.localAi.engines.result.text', {
              seconds: (result.text.ms / 1000).toFixed(1),
            }),
          )
        : null}
      {v.kind === 'ready' && v.vision === 'yes'
        ? ok(t('studio.localAi.engines.result.vision.yes'))
        : null}
      {v.kind === 'ready' && v.vision !== 'yes'
        ? warn(
            <>
              {t(`studio.localAi.engines.result.vision.${v.vision}`)}
              {result.image?.error ? (
                <>
                  {' '}
                  <ErrorLine error={result.image.error} />
                </>
              ) : null}
            </>,
          )
        : null}
    </ul>
  )
}
