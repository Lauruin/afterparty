import { colors } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { type HeatBand, heatBand, pct, type SessionReport } from './report-text.ts'

/** Mix of a status colour into the card: a tint that keeps ink readable in light and dark themes. */
const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, ${colors.card})`

/** Band colour (tints of the theme's status colours) and symbol: the number is always printed. */
const BAND: Record<HeatBand, { bg: string; symbol: string }> = {
  low: { bg: tint(colors.wrong, 35), symbol: '▼' },
  mid: { bg: tint(colors.yellow, 40), symbol: '●' },
  high: { bg: tint(colors.blue, 25), symbol: '▲' },
}

function Cell({ rate, detail }: { rate: number; detail: string }) {
  const band = BAND[heatBand(rate)]
  return (
    <td
      style={{
        background: band.bg,
        textAlign: 'center',
        padding: '4px 6px',
        border: `2px solid ${colors.paper}`,
        fontSize: 20,
        lineHeight: 1.15,
      }}
    >
      <b>
        {band.symbol} {pct(rate)}
      </b>
      <div style={{ fontSize: 16 }}>{detail}</div>
    </td>
  )
}

/** Concept × round grid of the correct rate: colour, symbol and number. */
export function ReportHeatmap({ report }: { report: SessionReport }) {
  const { t } = useTranslation()
  const heatmap = report.analysis?.heatmap
  if (!heatmap) return null
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', fontSize: 20 }}>
        <thead>
          <tr>
            <th style={{ textAlign: 'left', paddingRight: 12 }}>{t('report.concept')}</th>
            {heatmap.roundIndexes.map((i) => (
              <th key={i} style={{ minWidth: 84 }}>
                {t('report.roundShort', { n: i + 1 })}
              </th>
            ))}
            <th style={{ minWidth: 84 }}>{t('report.all')}</th>
          </tr>
        </thead>
        <tbody>
          {heatmap.rows.map((row) => (
            <tr key={row.conceptId}>
              <th style={{ textAlign: 'left', paddingRight: 12, fontWeight: 'normal' }}>
                {row.name}
              </th>
              {heatmap.roundIndexes.map((i) => {
                const c = row.cells.find((x) => x.roundIndex === i)
                return c ? (
                  <Cell key={i} rate={c.rate} detail={`${c.correct}/${c.judged}`} />
                ) : (
                  <td key={i} style={{ textAlign: 'center', color: colors.muted }}>
                    –
                  </td>
                )
              })}
              {row.rate === null ? (
                <td />
              ) : (
                <Cell rate={row.rate} detail={`${row.correct}/${row.judged}`} />
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ margin: '8px 0 0', fontSize: 18, color: colors.muted }}>
        {t('report.heatLegend')}
      </p>
    </div>
  )
}
