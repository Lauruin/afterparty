import { colors } from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AccountDetails } from './AccountDetails.tsx'
import { AuthForm } from './AuthForm.tsx'
import { refreshAccount, useAccountState } from './account-store.ts'
import { ImportForm } from './ImportForm.tsx'

type Tab = 'login' | 'register' | 'import'
const TABS: Tab[] = ['login', 'register', 'import']

/**
 * Full-screen account sheet (T7.15): log in, create or import an account as a guest; level,
 * export, password, logout and delete when logged in. Playing never needs it.
 */
export function AccountSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const { token, account } = useAccountState()
  const [tab, setTab] = useState<Tab>('login')

  useEffect(() => {
    void refreshAccount()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: colors.paper,
        overflowY: 'auto',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 480,
          padding: '12px 16px 32px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 id="account-title" style={{ margin: 0, fontSize: 30 }}>
            {t('account.title')}
          </h2>
          <button
            type="button"
            className="ap-icon-button"
            aria-label={t('account.close')}
            onClick={onClose}
          >
            ✕
          </button>
        </div>
        {token && account ? (
          <AccountDetails token={token} account={account} />
        ) : (
          <>
            <p style={{ margin: 0, fontSize: 18 }}>{t('account.intro')}</p>
            {/* biome-ignore lint/a11y/useSemanticElements: styled segmented control */}
            <div
              className="ap-segmented"
              role="group"
              aria-label={t('account.title')}
              style={{ alignSelf: 'stretch' }}
            >
              {TABS.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => setTab(id)}
                  style={{ flex: 1, minHeight: 48 }}
                >
                  {t(`account.tab.${id}`)}
                </button>
              ))}
            </div>
            {tab === 'import' ? (
              <ImportForm onDone={onClose} />
            ) : (
              <AuthForm key={tab} mode={tab} onDone={onClose} />
            )}
          </>
        )}
        <p className="ap-hint">{t('account.privacy')}</p>
      </div>
    </div>
  )
}
