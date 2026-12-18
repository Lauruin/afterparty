import { colors } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import type { Toast } from '../net/use-game.ts'

export function Toasts({ toasts }: { toasts: Toast[] }) {
  const { t } = useTranslation()
  if (toasts.length === 0) return null
  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        left: 12,
        right: 12,
        bottom: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        zIndex: 50,
        pointerEvents: 'none',
      }}
    >
      {toasts.map((x) => (
        <div
          key={x.id}
          style={{
            background: colors.ink,
            color: colors.paper,
            padding: '12px 16px',
            borderRadius: 8,
            fontSize: 22,
            textAlign: 'center',
          }}
        >
          {t(x.key, x.params)}
        </div>
      ))}
    </div>
  )
}
