import { colors } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { pct, type SessionReport } from './report-text.ts'

/** Most chosen wrong options per question, with their share of the answers. */
export function ReportMisconceptions({ report }: { report: SessionReport }) {
  const { t } = useTranslation()
  return (
    <ul style={{ margin: 0, paddingLeft: 24, fontSize: 22 }}>
      {(report.analysis?.misconceptions ?? []).map((m) => (
        <li key={`${m.roundIndex}-${m.itemId}`} style={{ marginBottom: 8 }}>
          <b>{report.itemLabels[m.itemId] ?? m.itemId}</b>{' '}
          <span style={{ color: colors.muted }}>
            ({t('report.wrongShare', { share: pct(m.wrongShare) })})
          </span>
          <ul style={{ margin: '2px 0 0', paddingLeft: 24, fontSize: 20 }}>
            {m.wrong.map((w) => (
              <li key={w.text}>
                {t('report.wrongOption', { text: w.text, count: w.count, share: pct(w.share) })}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
