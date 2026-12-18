import { colors } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { pct, type SessionReport } from './report-text.ts'

/** The lies and wrong entries that got the most players to pick them. */
export function ReportFooling({ report }: { report: SessionReport }) {
  const { t } = useTranslation()
  return (
    <ul style={{ margin: 0, paddingLeft: 24, fontSize: 22 }}>
      {(report.analysis?.fooling ?? []).map((f) => (
        <li key={`${f.roundIndex}-${f.itemId}-${f.text}`} style={{ marginBottom: 8 }}>
          <b>“{f.text}”</b>{' '}
          <span>{t('report.fooledCount', { count: f.fooled, share: pct(f.share) })}</span>
          <div style={{ fontSize: 18, color: colors.muted }}>
            {t(`report.kind.${f.kind}`)} · {report.itemLabels[f.itemId] ?? f.itemId}
          </div>
        </li>
      ))}
    </ul>
  )
}
