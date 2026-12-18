import { colors, SketchButton } from '@afterparty/theme'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import * as api from './api.ts'
import { FormError } from './FormError.tsx'
import { PasswordField } from './PasswordField.tsx'
import { useAccountAction } from './use-account-action.ts'

/** Deleting needs the password once more; afterwards this device is a guest again. */
export function DeleteAccountForm({
  token,
  username,
  onDeleted,
  onClose,
}: {
  token: string
  username: string
  onDeleted: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const { busy, error, run } = useAccountAction()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (await run(() => api.deleteAccount(token, password))) onDeleted()
  }

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <p style={{ margin: 0, fontSize: 18 }}>{t('account.deleteAsk', { name: username })}</p>
      <PasswordField label={t('account.password')} value={password} onChange={setPassword} />
      <FormError errorKey={error} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <SketchButton
          type="submit"
          seed="account-delete"
          fill={colors.wrong}
          disabled={busy || !password}
        >
          {busy ? t('account.busy') : t('account.deleteYes')}
        </SketchButton>
        <button type="button" className="ap-icon-button" onClick={onClose}>
          {t('account.cancel')}
        </button>
      </div>
    </form>
  )
}
