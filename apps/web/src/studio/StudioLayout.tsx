import { TopBar, Wordmark } from '@afterparty/theme'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LanguageSwitch } from '../components/LanguageSwitch.tsx'
import { StudioNav } from './StudioNav.tsx'

/** The frame of every Studio page: header, navigation, title and a centred content column. */
export function StudioLayout({
  title,
  intro,
  children,
}: {
  title: string
  intro?: string
  children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div className="ap-page">
      <TopBar
        left={<Wordmark name={t('common.appName')} suffix={t('studio.title')} size={28} />}
        right={<LanguageSwitch />}
      />
      <main
        style={{
          width: '100%',
          maxWidth: 1040,
          padding: '28px 20px 48px',
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
        }}
      >
        <StudioNav />
        <div>
          <h1 style={{ fontSize: 40, margin: 0 }}>{title}</h1>
          {intro ? (
            <p className="ap-hint" style={{ fontSize: 20 }}>
              {intro}
            </p>
          ) : null}
        </div>
        {children}
      </main>
    </div>
  )
}
