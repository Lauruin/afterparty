import { ACCESSORIES, AVATAR_COLORS, Chip, colors, SketchButton } from '@afterparty/theme'
import {
  levelProgress,
  nextUnlock,
  unlockedAccessories,
  unlockedColors,
} from '@afterparty/theme/progress'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ProgressBar } from '../play/ProgressBar.tsx'
import { cosmeticLabelKey } from '../profile/labels.ts'
import { forgetLogin, logout } from './account-store.ts'
import * as api from './api.ts'
import { ChangePasswordForm } from './ChangePasswordForm.tsx'
import { DeleteAccountForm } from './DeleteAccountForm.tsx'
import { FormError } from './FormError.tsx'
import { useAccountAction } from './use-account-action.ts'
import type { AccountView } from './view.ts'

function download(text: string, username: string) {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `afterparty-account-${username.replace(/[^A-Za-z0-9_-]+/g, '-') || 'export'}.json`
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The logged-in account: level, unlocks, export, password, logout, delete. */
export function AccountDetails({ token, account }: { token: string; account: AccountView }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<'password' | 'delete' | null>(null)
  const [exported, setExported] = useState(false)
  const exporting = useAccountAction()
  const progress = levelProgress(account.xp)
  const next = nextUnlock(progress.level)
  const unlocked =
    unlockedColors(progress.level).length + unlockedAccessories(progress.level).length
  const total = AVATAR_COLORS.length + ACCESSORIES.length

  async function exportNow() {
    setExported(false)
    const ok = await exporting.run(async () =>
      download(await api.exportAccount(token), account.username),
    )
    setExported(ok)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ fontSize: 22 }}>{t('account.loggedInAs', { name: account.username })}</div>
      <div style={{ fontSize: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Chip color={colors.correct} style={{ fontSize: 22 }}>
            {t('cosmetics.level', { level: progress.level })}
          </Chip>
          <span>{t('account.unlockedCount', { count: unlocked, total })}</span>
        </div>
        <ProgressBar fraction={progress.fraction} />
        <div className="ap-hint">
          {progress.span > 0
            ? t('cosmetics.xpToNext', { into: progress.into, span: progress.span })
            : t('cosmetics.allUnlocked')}
          {next
            ? ` · ${t('cosmetics.nextUnlock', { name: t(cosmeticLabelKey(next)), level: next.level })}`
            : ''}
        </div>
      </div>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <SketchButton
          seed="account-export"
          onClick={() => void exportNow()}
          disabled={exporting.busy}
        >
          ⬇ {t('account.export')}
        </SketchButton>
        <small className="ap-hint">{t('account.exportHint')}</small>
        {exported ? <small className="ap-hint">✓ {t('account.exported')}</small> : null}
        <FormError errorKey={exporting.error} />
      </section>

      {open === 'password' ? (
        <ChangePasswordForm token={token} onClose={() => setOpen(null)} />
      ) : (
        <SketchButton seed="account-pw" onClick={() => setOpen('password')}>
          🔑 {t('account.changePassword')}
        </SketchButton>
      )}

      <SketchButton seed="account-logout" onClick={() => void logout()}>
        ↩ {t('account.logout')}
      </SketchButton>

      {open === 'delete' ? (
        <DeleteAccountForm
          token={token}
          username={account.username}
          onDeleted={forgetLogin}
          onClose={() => setOpen(null)}
        />
      ) : (
        <button
          type="button"
          className="ap-icon-button"
          onClick={() => setOpen('delete')}
          style={{ color: colors.wrong, alignSelf: 'flex-start' }}
        >
          🗑 {t('account.delete')}
        </button>
      )}
    </div>
  )
}
