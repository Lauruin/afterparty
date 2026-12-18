import { colors, SketchBox } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'

/** "Session ready" banner with the join URL and a link to the host screen. */
export function StartedBanner({ code, joinUrl }: { code: string; joinUrl: string }) {
  const { t } = useTranslation()
  return (
    <SketchBox
      seed="started"
      fill={colors.correct}
      shadow
      style={{ padding: 20, background: colors.card }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          background: colors.paper,
          padding: 12,
        }}
      >
        <p style={{ margin: 0, fontSize: 24 }}>✓ {t('studio.started', { code })}</p>
        <p style={{ margin: 0 }}>{t('studio.joinUrl', { url: joinUrl })}</p>
        <a
          href={`/host/${code}`}
          target="_blank"
          rel="noreferrer"
          style={{ fontSize: 24, color: colors.ink }}
        >
          {t('studio.openHost')} ↗
        </a>
      </div>
    </SketchBox>
  )
}
