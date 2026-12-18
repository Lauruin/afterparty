import { SketchButton } from '@afterparty/theme'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AccountSheet } from './AccountSheet.tsx'
import { useAccountState } from './account-store.ts'

/** "Log in / create account" for guests, "Account: name" when logged in; opens the sheet. */
export function AccountButton({ style }: { style?: React.CSSProperties }) {
  const { t } = useTranslation()
  const { account } = useAccountState()
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  return (
    <>
      <SketchButton
        seed="account-open"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        style={style}
      >
        👤 {account ? t('account.badge', { name: account.username }) : t('account.open')}
      </SketchButton>
      {open ? <AccountSheet onClose={close} /> : null}
    </>
  )
}
