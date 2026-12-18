import { SketchBox } from '@afterparty/theme'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { renderSVG } from 'uqr'

/** `<joinBase>/remote/<code>#secret=…` from the players' join URL (`…/play/<code>`). */
export function remoteUrl(joinUrl: string, code: string, secret: string): string {
  const base = joinUrl.replace(/\/play\/[^/]*$/, '')
  return `${base}/remote/${encodeURIComponent(code)}#secret=${encodeURIComponent(secret)}`
}

/**
 * QR code for the presenter remote (T4.1). Shown only on the pause screen after pressing R,
 * because it carries the host secret.
 */
export function RemoteQr({ url }: { url: string }) {
  const { t } = useTranslation()
  const svg = useMemo(
    () => renderSVG(url, { border: 1, blackColor: '#1E1E1E', whiteColor: '#FFFFFF' }),
    [url],
  )
  return (
    <SketchBox seed="remote-qr" shadow style={{ padding: 24, textAlign: 'center', width: 420 }}>
      <div style={{ fontSize: 36, marginBottom: 12 }}>{t('remote.qrTitle')}</div>
      <div
        style={{ width: 300, height: 300, margin: '0 auto' }}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG generated locally by uqr
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <div style={{ fontSize: 24, marginTop: 12 }}>{t('remote.qrHint')}</div>
    </SketchBox>
  )
}
