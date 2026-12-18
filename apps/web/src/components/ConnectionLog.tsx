import { colors } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { LogLine } from '../net/use-game.ts'

export function formatLog(lines: LogLine[]): string {
  return lines.map((l) => `${new Date(l.at).toISOString().slice(11, 23)} ${l.text}`).join('\n')
}

/** "Show logs" toggle for loading screens (host and phone): connection events plus a copy button. */
export function ConnectionLog({ lines }: { lines: LogLine[] }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const text = formatLog(lines)
  return (
    <div style={{ width: '100%', maxWidth: 720, marginTop: 16, fontSize: 16 }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          minHeight: 48,
          padding: '8px 14px',
          border: '2px solid currentColor',
          borderRadius: 10,
          background: 'transparent',
          color: 'inherit',
          font: 'inherit',
          cursor: 'pointer',
        }}
      >
        {open ? t('log.hide') : t('log.show')}
      </button>
      {open ? (
        <div style={{ marginTop: 8 }}>
          <pre
            style={{
              maxHeight: 260,
              overflow: 'auto',
              background: colors.ink,
              color: colors.paper,
              padding: 12,
              borderRadius: 8,
              fontSize: 13,
              whiteSpace: 'pre-wrap',
              textAlign: 'left',
            }}
          >
            {text || t('log.empty')}
          </pre>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(text).then(() => setCopied(true))
            }}
            style={{
              minHeight: 48,
              padding: '8px 14px',
              border: '2px solid currentColor',
              borderRadius: 10,
              background: 'transparent',
              color: 'inherit',
              font: 'inherit',
              cursor: 'pointer',
            }}
          >
            {copied ? t('log.copied') : t('log.copy')}
          </button>
        </div>
      ) : null}
    </div>
  )
}
