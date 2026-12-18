import { colors, SketchBox, SketchButton } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { modeKey } from '../i18n/index.ts'
import type { LogLine } from '../net/use-game.ts'
import { ReportAnalysis } from './ReportAnalysis.tsx'
import { downloadText, reportCsv, reportFileName, reportJson } from './report-export.ts'
import { pct, problemItems, reportMarkdown, type SessionReport } from './report-text.ts'

/**
 * Presenter view of the end-of-session report (D51): correctness and time-outs per round,
 * problem questions, player feedback, and exports (copy, Markdown, CSV, JSON) and the data-driven analysis sections (T6.5).
 */
export function SessionReportPanel({
  report,
  logs,
  onClose,
}: {
  report: SessionReport
  logs: LogLine[]
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const s = report.summary
  const title = (id: string) => t(modeKey(id, 'title'))
  const problems = problemItems(report, 6)
  const copy = () => {
    const text = reportMarkdown(report, title, logs)
    void navigator.clipboard?.writeText(text).then(() => setCopied(true))
  }
  const download = (ext: 'md' | 'csv' | 'json') => {
    const ctx = { modeTitle: title }
    if (ext === 'md')
      downloadText(
        reportFileName(report, ext),
        'text/markdown',
        reportMarkdown(report, title, logs),
      )
    else if (ext === 'csv')
      downloadText(reportFileName(report, ext), 'text/csv', reportCsv(report, ctx))
    else downloadText(reportFileName(report, ext), 'application/json', reportJson(report))
  }
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: `color-mix(in srgb, ${colors.paper} 97%, transparent)`,
        padding: '40px 80px',
        overflow: 'auto',
        zIndex: 20,
        fontSize: 26,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          marginBottom: 20,
          flexWrap: 'wrap',
        }}
      >
        <h1 style={{ fontSize: 56, margin: 0, flex: 1, minWidth: 360 }}>{t('report.title')}</h1>
        <SketchButton seed="rep-copy" fill={colors.correct} onClick={copy}>
          {copied ? t('report.copied') : t('report.copy')}
        </SketchButton>
        {(['md', 'csv', 'json'] as const).map((ext) => (
          <SketchButton key={ext} seed={`rep-${ext}`} onClick={() => download(ext)}>
            ⬇ {ext.toUpperCase()}
          </SketchButton>
        ))}
        <SketchButton seed="rep-close" onClick={onClose}>
          {t('report.close')}
        </SketchButton>
      </div>
      <p style={{ margin: '0 0 16px' }}>
        {t('report.overview', {
          players: s.playerCount,
          answers: s.answered,
          correct: pct(s.correctRate),
          noAnswer: s.noAnswer,
        })}
      </p>
      {report.calibration ? (
        <p style={{ margin: '0 0 16px' }}>
          <b>{t('report.calibration')}:</b>{' '}
          {t('report.calibrationLine', {
            avg: report.calibration.avgConfidence,
            accuracy: Math.round(report.calibration.accuracy * 100),
            count: report.calibration.answers,
          })}{' '}
          (
          {report.calibration.byLevel
            .filter((l) => l.answers > 0)
            .map((l) =>
              t('report.calibrationLevel', {
                n: l.confidence,
                accuracy: Math.round((l.accuracy ?? 0) * 100),
                count: l.answers,
              }),
            )
            .join(' · ')}
          )
        </p>
      ) : null}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        <SketchBox seed="rep-rounds" style={{ padding: 20 }}>
          <h2 style={{ marginTop: 0 }}>{t('report.rounds')}</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 22 }}>
            <thead>
              <tr style={{ textAlign: 'left' }}>
                <th>#</th>
                <th>{t('report.mode')}</th>
                <th>{t('report.correct')}</th>
                <th>{t('report.noAnswer')}</th>
              </tr>
            </thead>
            <tbody>
              {s.rounds.map((r) => (
                <tr key={r.roundIndex}>
                  <td>{r.roundIndex + 1}</td>
                  <td>
                    {title(r.modeId)}
                    {r.skipped ? ` (${t('report.skipped')})` : ''}
                  </td>
                  <td>{pct(r.correctRate)}</td>
                  <td style={{ color: r.timeoutRate > 0.25 ? colors.wrong : undefined }}>
                    {r.noAnswer} ({pct(r.timeoutRate)})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {problems.length > 0 ? (
            <>
              <h2>{t('report.problems')}</h2>
              <ul style={{ margin: 0, paddingLeft: 24, fontSize: 22 }}>
                {problems.map((i) => (
                  <li key={`${i.roundIndex}-${i.itemId}`}>
                    {report.itemLabels[i.itemId] ?? i.itemId} · {pct(i.correctRate)} ·{' '}
                    {t('report.noAnswerCount', { count: i.noAnswer })}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </SketchBox>
        <SketchBox seed="rep-fb" style={{ padding: 20 }}>
          <h2 style={{ marginTop: 0 }}>
            {t('report.feedback', { count: report.feedback.length })}
          </h2>
          {report.feedback.length === 0 ? <p>{t('report.noFeedback')}</p> : null}
          <ul style={{ margin: 0, paddingLeft: 24, fontSize: 22 }}>
            {report.feedback.map((f) => (
              <li key={f.name}>
                <b>{f.name}</b>
                {f.rating ? ` ${'★'.repeat(f.rating)}` : ''}
                {f.text ? `: ${f.text}` : ''}
              </li>
            ))}
          </ul>
        </SketchBox>
      </div>
      <ReportAnalysis report={report} />
    </div>
  )
}
