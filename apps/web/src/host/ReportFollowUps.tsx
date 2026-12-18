import { colors } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { slideUrl } from '../net/snapshot.ts'
import { pct, type SessionReport } from './report-text.ts'

/** Slides of weak concepts, with thumbnails, to revisit with the audience. */
export function ReportFollowUps({ report }: { report: SessionReport }) {
  const { t } = useTranslation()
  const names = new Map((report.analysis?.heatmap.rows ?? []).map((c) => [c.conceptId, c.name]))
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
      {(report.analysis?.followUps ?? []).map((s) => (
        <figure key={s.slide} style={{ margin: 0, width: 200 }}>
          <img
            src={slideUrl(report.packSlug, s.slide, 'small')}
            alt={s.title ?? t('report.slideN', { n: s.slide })}
            width={200}
            height={113}
            loading="lazy"
            style={{ display: 'block', border: `2px solid ${colors.ink}`, background: colors.card }}
          />
          <figcaption style={{ fontSize: 18, lineHeight: 1.2, marginTop: 4 }}>
            <b>{t('report.slideN', { n: s.slide })}</b> · {pct(s.rate)}
            <div style={{ color: colors.muted }}>
              {s.conceptIds.map((c) => names.get(c) ?? c).join(', ')}
            </div>
          </figcaption>
        </figure>
      ))}
    </div>
  )
}
