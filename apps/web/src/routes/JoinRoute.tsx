import {
  ANSWER_COLORS,
  colors,
  SketchBox,
  SketchButton,
  StickFigure,
  TopBar,
  Wordmark,
} from '@afterparty/theme'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { AccountButton } from '../account/AccountButton.tsx'
import { LanguageSwitch } from '../components/LanguageSwitch.tsx'
import { loadName, saveName } from '../net/storage.ts'

export const CODE_LENGTH = 4
export const NAME_MAX_LENGTH = 16

export function normalizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, CODE_LENGTH)
}

export function JoinRoute() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [name, setName] = useState(loadName)
  const canJoin = code.length === CODE_LENGTH && name.trim().length > 0

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canJoin) return
    saveName(name.trim())
    navigate(`/play/${code}`)
  }

  return (
    <div className="ap-page">
      <TopBar left={<Wordmark name={t('common.appName')} size={26} />} right={<LanguageSwitch />} />
      <main
        style={{
          width: '100%',
          maxWidth: 440,
          padding: '20px 16px 32px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <StickFigure
          avatar={{ color: ANSWER_COLORS.circle, accessory: 'party-hat' }}
          pose="cheer"
          size={104}
          boil
        />
        <div style={{ textAlign: 'center' }}>
          <h1 style={{ fontSize: 36, margin: 0 }}>{t('join.title')}</h1>
          <p className="ap-hint" style={{ fontSize: 18 }}>
            {t('join.subtitle')}
          </p>
        </div>
        <SketchBox
          seed="join-form"
          fill={colors.card}
          fillStyle="solid"
          shadow
          style={{ width: '100%', padding: 20 }}
        >
          <form
            onSubmit={onSubmit}
            style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%' }}
          >
            <label className="ap-field">
              <span className="ap-field__label">{t('join.codeLabel')}</span>
              <input
                value={code}
                onChange={(e) => setCode(normalizeCode(e.target.value))}
                maxLength={CODE_LENGTH}
                autoCapitalize="characters"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder={t('join.codePlaceholder')}
                style={{ fontSize: 36, letterSpacing: 10, textAlign: 'center', minHeight: 64 }}
              />
            </label>
            <label className="ap-field">
              <span className="ap-field__label">{t('join.nameLabel')}</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={NAME_MAX_LENGTH}
                autoComplete="nickname"
                placeholder={t('join.namePlaceholder')}
              />
            </label>
            <SketchButton
              type="submit"
              seed="join"
              size="big"
              fill={ANSWER_COLORS.triangle}
              disabled={!canJoin}
              style={{ width: '100%' }}
            >
              {t('join.button')} ▶
            </SketchButton>
          </form>
        </SketchBox>
        {/* Optional (T7.15): keeps level and unlocks across phones; never needed to play. */}
        <AccountButton style={{ width: '100%' }} />
      </main>
    </div>
  )
}
