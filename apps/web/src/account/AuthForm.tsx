import { MAX_NAME_LENGTH } from '@afterparty/engine'
import { ANSWER_COLORS, SketchButton } from '@afterparty/theme'
import { levelForXp } from '@afterparty/theme/progress'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useProfile } from '../profile/use-profile.ts'
import { setLoggedIn } from './account-store.ts'
import * as api from './api.ts'
import { FormError } from './FormError.tsx'
import { PasswordField } from './PasswordField.tsx'
import { useAccountAction } from './use-account-action.ts'

const MIN_PASSWORD = 8

/**
 * Log in or create an account. A guest level from this phone can come along once (D91: the
 * account keeps the higher XP, the phone remembers it was attached).
 */
export function AuthForm({ mode, onDone }: { mode: 'login' | 'register'; onDone: () => void }) {
  const { t } = useTranslation()
  const [profile, updateProfile] = useProfile()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [show, setShow] = useState(false)
  const canBring = !profile.attached && profile.xp > 0
  const [bring, setBring] = useState(true)
  const { busy, error, setError, run } = useAccountAction()
  const register = mode === 'register'

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (register && password !== repeat) {
      setError('account.passwordMismatch')
      return
    }
    if (register && Array.from(password).length < MIN_PASSWORD) {
      setError('account.error.password-short')
      return
    }
    const device = canBring && bring ? { xp: profile.xp, look: profile.look } : undefined
    const ok = await run(async () => {
      const call = register ? api.register : api.login
      const result = await call(username.trim(), password, device)
      setLoggedIn(result)
    })
    if (!ok) return
    if (device) updateProfile((p) => ({ ...p, attached: true }))
    onDone()
  }

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <label className="ap-field">
        <span className="ap-field__label">{t('account.username')}</span>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="username"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          required
        />
        {register ? <small className="ap-hint">{t('account.usernameHint')}</small> : null}
      </label>
      <PasswordField
        label={t('account.password')}
        value={password}
        onChange={setPassword}
        isNew={register}
        show={show}
        hint={register ? t('account.passwordHint') : undefined}
      />
      {register ? (
        <PasswordField
          label={t('account.passwordRepeat')}
          value={repeat}
          onChange={setRepeat}
          isNew
          show={show}
        />
      ) : null}
      <label className="ap-check">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
        {t('account.showPassword')}
      </label>
      {canBring ? (
        <label className="ap-check">
          <input type="checkbox" checked={bring} onChange={(e) => setBring(e.target.checked)} />
          {t('account.bringDevice', { level: levelForXp(profile.xp) })}
        </label>
      ) : null}
      <FormError errorKey={error} />
      <SketchButton
        type="submit"
        seed={`account-${mode}`}
        size="big"
        fill={ANSWER_COLORS.triangle}
        disabled={busy || !username.trim() || !password}
      >
        {busy ? t('account.busy') : register ? t('account.register') : t('account.login')}
      </SketchButton>
    </form>
  )
}
