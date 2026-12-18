import { ANSWER_COLORS, colors, SketchButton } from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SessionReport } from '../host/report-text.ts'
import { SessionReportPanel } from '../host/SessionReportPanel.tsx'
import { formatSessionTime, type PastSession } from './past-sessions.ts'
import { StudioSection } from './StudioSection.tsx'

/** Studio "Past sessions" (T6.5): the saved sessions, newest first; opens a saved report. */
export function PastSessions({ num }: { num: number }) {
  const { t } = useTranslation()
  const [sessions, setSessions] = useState<PastSession[] | null>(null)
  const [error, setError] = useState(false)
  const [open, setOpen] = useState<SessionReport | null>(null)

  useEffect(() => {
    fetch('/api/sessions')
      .then((r) => (r.ok ? (r.json() as Promise<{ sessions: PastSession[] }>) : Promise.reject()))
      .then((b) => setSessions(b.sessions))
      .catch(() => setSessions([]))
  }, [])

  async function openReport(id: string) {
    setError(false)
    try {
      const r = await fetch(`/api/sessions/${encodeURIComponent(id)}`)
      if (!r.ok) throw new Error(String(r.status))
      setOpen(((await r.json()) as { report: SessionReport }).report)
    } catch {
      setError(true)
    }
  }

  return (
    <StudioSection num={num} title={t('studio.pastTitle')} color={ANSWER_COLORS.square}>
      {sessions?.length === 0 ? <p className="ap-hint">{t('studio.pastEmpty')}</p> : null}
      {error ? <p role="alert">⚠ {t('studio.pastLoadError')}</p> : null}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
        {(sessions ?? []).map((s) => (
          <li
            key={s.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              borderBottom: `1px solid ${colors.shadow}`,
              paddingBottom: 8,
            }}
          >
            <div style={{ flex: 1, minWidth: 200 }}>
              <b>{s.packTitle || s.packSlug}</b> · {s.code}
              <div style={{ color: colors.muted, fontSize: 16 }}>
                {formatSessionTime(s.startedAt)} ·{' '}
                {t('studio.pastSummary', { players: s.players, rounds: s.rounds })}
              </div>
            </div>
            <SketchButton seed={`past-${s.id}`} onClick={() => void openReport(s.id)}>
              {t('studio.pastOpen')}
            </SketchButton>
          </li>
        ))}
      </ul>
      {open ? (
        <div style={{ position: 'fixed', inset: 0, zIndex: 50, background: colors.paper }}>
          <SessionReportPanel report={open} logs={[]} onClose={() => setOpen(null)} />
        </div>
      ) : null}
    </StudioSection>
  )
}
