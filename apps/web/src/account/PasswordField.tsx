import { useTranslation } from 'react-i18next'

/** A labelled password input (`new` = a password being chosen, for password managers). */
export function PasswordField({
  label,
  value,
  onChange,
  isNew = false,
  show = false,
  hint,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  isNew?: boolean
  show?: boolean
  hint?: string
}) {
  const { t } = useTranslation()
  return (
    <label className="ap-field">
      <span className="ap-field__label">{label}</span>
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={200}
        placeholder={isNew ? t('account.passwordPlaceholder') : undefined}
      />
      {hint ? <small className="ap-hint">{hint}</small> : null}
    </label>
  )
}
