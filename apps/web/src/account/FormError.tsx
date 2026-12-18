import { useTranslation } from 'react-i18next'

/** A form's error line (an i18n key) or nothing. */
export function FormError({ errorKey }: { errorKey: string | null }) {
  const { t } = useTranslation()
  if (!errorKey) return null
  return (
    <p role="alert" className="ap-hint ap-hint--error" style={{ fontSize: 18 }}>
      ⚠ {t(errorKey)}
    </p>
  )
}
