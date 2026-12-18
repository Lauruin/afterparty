import { MAX_NAME_LENGTH } from '@afterparty/engine'
import { ANSWER_COLORS, SketchButton } from '@afterparty/theme'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { setLoggedIn } from './account-store.ts'
import * as api from './api.ts'
import { AccountError } from './errors.ts'
import { FormError } from './FormError.tsx'
import { PasswordField } from './PasswordField.tsx'
import { useAccountAction } from './use-account-action.ts'

/** Same limit as the server's account body (an export file is about 1 kB). */
const MAX_FILE_BYTES = 12 * 1024

async function readFile(file: File): Promise<unknown> {
  if (file.size > MAX_FILE_BYTES) throw new AccountError('file-too-large')
  try {
    return JSON.parse(await file.text())
  } catch {
    throw new AccountError('invalid-file')
  }
}

/**
 * Import an account exported on another Afterparty server: the file plus its password. When the
 * name is taken here, a field for another name appears.
 */
export function ImportForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const [file, setFile] = useState<File | null>(null)
  const [password, setPassword] = useState('')
  const [rename, setRename] = useState<string | null>(null)
  const { busy, error, run } = useAccountAction()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!file) return
    let taken = false
    const ok = await run(async () => {
      try {
        const result = await api.importAccount(
          await readFile(file),
          password,
          rename?.trim() || undefined,
        )
        setLoggedIn(result)
      } catch (err) {
        taken = err instanceof AccountError && err.code === 'username-taken'
        throw err
      }
    })
    if (taken && rename === null) setRename('')
    if (ok) onDone()
  }

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p style={{ margin: 0, fontSize: 18 }}>{t('account.importIntro')}</p>
      <div className="ap-field">
        <span className="ap-field__label">{t('account.importFile')}</span>
        {/* A big label instead of the small native file button (phone tap target). */}
        <label
          className="ap-icon-button"
          style={{
            justifyContent: 'flex-start',
            padding: '0 14px',
            fontSize: 20,
            cursor: 'pointer',
          }}
        >
          📄 {file ? file.name : t('account.importChoose')}
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
          />
        </label>
      </div>
      <PasswordField label={t('account.password')} value={password} onChange={setPassword} />
      {rename !== null ? (
        <label className="ap-field">
          <span className="ap-field__label">{t('account.importNewName')}</span>
          <input
            value={rename}
            onChange={(e) => setRename(e.target.value)}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="username"
            autoCapitalize="off"
          />
        </label>
      ) : null}
      <FormError errorKey={error} />
      <SketchButton
        type="submit"
        seed="account-import"
        size="big"
        fill={ANSWER_COLORS.triangle}
        disabled={busy || !file || !password}
      >
        {busy ? t('account.busy') : t('account.importButton')}
      </SketchButton>
    </form>
  )
}
