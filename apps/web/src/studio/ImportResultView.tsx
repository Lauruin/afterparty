import { Chip, colors, SketchButton } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { copyText } from './clipboard.ts'
import { ImportIssueList } from './ImportIssueList.tsx'
import { type ImportResult, importCounts, issuesToAgentText } from './import.ts'

/** What the server said about an import: counts and warnings on success, errors to copy back. */
export function ImportResultView({
  slug,
  result,
  onPlay,
  onAgain,
}: {
  slug: string
  result: ImportResult
  onPlay: () => void
  onAgain: () => void
}) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const success = result.ok && result.committed && result.errors.length === 0
  const { total, perType } = importCounts(result.stats)

  if (success) {
    return (
      <div style={{ display: 'grid', gap: 12 }} role="status">
        <p style={{ margin: 0, fontSize: 24 }}>
          ✓ {t('studio.import.success', { slug })}
          {total !== null ? ` ${t('studio.import.successTotal', { count: total })}` : ''}
        </p>
        {perType.length > 0 ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {perType.map((c) => (
              <Chip key={c.type}>
                {t(`studio.import.types.${c.type}`)}: {c.count}
              </Chip>
            ))}
          </div>
        ) : null}
        {result.warnings.length > 0 ? (
          <details>
            <summary style={{ minHeight: 48, display: 'flex', alignItems: 'center' }}>
              {t('studio.import.warnings', { count: result.warnings.length })}
            </summary>
            <ImportIssueList issues={result.warnings} mark="!" />
          </details>
        ) : null}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <SketchButton
            seed="import-play"
            size="big"
            fill={colors.correct}
            fillStyle="solid"
            onClick={onPlay}
          >
            ▶ {t('studio.import.play')}
          </SketchButton>
          <SketchButton seed="import-again" size="big" onClick={onAgain}>
            ↻ {t('studio.import.again')}
          </SketchButton>
        </div>
      </div>
    )
  }

  return (
    <div style={{ display: 'grid', gap: 12 }} role="alert">
      <p style={{ margin: 0, fontSize: 22 }}>
        ⚠ {t('studio.import.failed', { count: result.errors.length })}
      </p>
      <ImportIssueList issues={result.errors} mark="✗" />
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <SketchButton
          seed="import-copy-errors"
          onClick={() => {
            void copyText(issuesToAgentText(result.errors, slug)).then((ok) => {
              setCopied(ok)
            })
          }}
        >
          {copied ? `✓ ${t('studio.import.errorsCopied')}` : `⧉ ${t('studio.import.copyErrors')}`}
        </SketchButton>
        <SketchButton seed="import-retry" onClick={onAgain}>
          ↻ {t('studio.import.again')}
        </SketchButton>
      </div>
      <small className="ap-hint">{t('studio.import.failedHint')}</small>
    </div>
  )
}
