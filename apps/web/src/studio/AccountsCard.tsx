import { ANSWER_COLORS, colors, SketchButton } from '@afterparty/theme'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatSessionTime } from './past-sessions.ts'
import { StudioSection } from './StudioSection.tsx'

/** Entry of `GET /api/accounts` (server `AccountStore.list`). */
interface AccountRow {
  id: string
  username: string
  level: number
  createdAt: string
}

/** Studio "Player accounts" (T7.15): how many there are, the list, delete (moderation). */
export function AccountsCard({ num }: { num: number }) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<AccountRow[] | null>(null)
  const [error, setError] = useState(false)
  const [asking, setAsking] = useState<string | null>(null)

  const load = useCallback(() => {
    fetch('/api/accounts')
      .then((r) => (r.ok ? (r.json() as Promise<{ accounts: AccountRow[] }>) : Promise.reject()))
      .then((b) => {
        setRows(b.accounts)
        setError(false)
      })
      .catch(() => setError(true))
  }, [])
  useEffect(load, [load])

  async function remove(id: string) {
    setAsking(null)
    const r = await fetch(`/api/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(
      () => null,
    )
    if (!r?.ok) setError(true)
    load()
  }

  return (
    <StudioSection
      num={num}
      title={t('studio.accounts.title')}
      color={ANSWER_COLORS.circle}
      aside={rows ? <b>{t('studio.accounts.count', { count: rows.length })}</b> : null}
    >
      <p style={{ margin: 0 }}>{t('studio.accounts.intro')}</p>
      {error ? <p role="alert">⚠ {t('studio.accounts.loadError')}</p> : null}
      {rows?.length === 0 ? <p className="ap-hint">{t('studio.accounts.empty')}</p> : null}
      <ul
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'grid',
          gap: 8,
          maxHeight: 420,
          overflowY: 'auto',
        }}
      >
        {(rows ?? []).map((a) => (
          <li
            key={a.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              borderBottom: `1px solid ${colors.shadow}`,
              paddingBottom: 8,
            }}
          >
            <div style={{ flex: 1, minWidth: 180 }}>
              <b>{a.username}</b>
              <div style={{ color: colors.muted, fontSize: 16 }}>
                {t('studio.accounts.row', {
                  level: a.level,
                  date: formatSessionTime(a.createdAt).slice(0, 10),
                })}
              </div>
            </div>
            {asking === a.id ? (
              <>
                <span>{t('studio.accounts.deleteAsk', { name: a.username })}</span>
                <SketchButton
                  seed={`acc-del-${a.id}`}
                  fill={colors.wrong}
                  onClick={() => void remove(a.id)}
                >
                  {t('studio.accounts.deleteYes')}
                </SketchButton>
                <button type="button" className="ap-icon-button" onClick={() => setAsking(null)}>
                  {t('studio.accounts.deleteNo')}
                </button>
              </>
            ) : (
              <button type="button" className="ap-icon-button" onClick={() => setAsking(a.id)}>
                🗑 {t('studio.accounts.delete')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </StudioSection>
  )
}
