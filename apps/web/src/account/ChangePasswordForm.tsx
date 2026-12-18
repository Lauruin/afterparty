import { SketchButton } from '@afterparty/theme'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import * as api from './api.ts'
import { FormError } from './FormError.tsx'
import { PasswordField } from './PasswordField.tsx'
import { useAccountAction } from './use-account-action.ts'

/** Current + new password; other phones with this account are logged out afterwards. */
export function ChangePasswordForm({ token, onClose }: { token: string; onClose: () => void }) {
  const { t } = useTranslation()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [done, setDone] = useState(false)
  const { busy, error, run } = useAccountAction()

  async function submit(e: FormEvent) {
    e.preventDefault()
    setDone(await run(() => api.changePassword(token, current, next)))
  }

  if (done)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <p style={{ margin: 0, fontSize: 18 }}>✓ {t('account.passwordChanged')}</p>
        <button type="button" className="ap-icon-button" onClick={onClose}>
          {t('account.close')}
        </button>
      </div>
    )
  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <PasswordField label={t('account.currentPassword')} value={current} onChange={setCurrent} />
      <PasswordField
        label={t('account.newPassword')}
        value={next}
        onChange={setNext}
        isNew
        hint={t('account.passwordHint')}
      />
      <FormError errorKey={error} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <SketchButton type="submit" seed="account-pw-save" disabled={busy || !current || !next}>
          {busy ? t('account.busy') : t('account.changePassword')}
        </SketchButton>
        <button type="button" className="ap-icon-button" onClick={onClose}>
          {t('account.cancel')}
        </button>
      </div>
    </form>
  )
}
