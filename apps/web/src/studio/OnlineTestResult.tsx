import { useTranslation } from 'react-i18next'
import type { TestLine } from './online-test.ts'

/** Short findings of "Test connection" as a list (colour plus a ✓ / ⚠ mark). */
export function OnlineTestResult({ lines }: { lines: readonly TestLine[] }) {
  const { t } = useTranslation()
  return (
    <ul
      aria-label={t('studio.optionsAi.test.label')}
      style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6, fontSize: 20 }}
    >
      {lines.map((l) => (
        <li key={l.key} className={l.ok ? undefined : 'ap-hint ap-hint--error'}>
          {l.ok ? '✓' : '⚠'} {t(`studio.optionsAi.test.${l.key}`, l.values ?? {})}
        </li>
      ))}
    </ul>
  )
}
