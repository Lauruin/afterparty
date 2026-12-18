import { Chip, ControlIcon, TopBar, Wordmark } from '@afterparty/theme'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LanguageSwitch } from '../components/LanguageSwitch.tsx'
import { HostTtsControls } from './HostTtsControls.tsx'

/**
 * Slim header bar on host screens outside a round: product, pack, room code, language, pace
 * (T7.16), mute, read-aloud.
 */
export function HostHeader({
  code,
  packTitle,
  accent,
  muted,
  onToggleMute,
  extra,
  pace,
}: {
  code: string
  packTitle?: string
  accent: string
  muted: boolean
  onToggleMute: () => void
  /** Optional element between the title and the room code (e.g. round progress). */
  extra?: ReactNode
  /** The live speed control (`PaceControl`), next to mute and read-aloud. */
  pace?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <TopBar
      variant="host"
      accent={accent}
      left={
        <>
          <Wordmark name={t('common.appName')} size={44} accent={accent} />
          {packTitle ? (
            <span
              style={{
                fontSize: 30,
                color: 'var(--muted)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                minWidth: 0,
              }}
            >
              · {packTitle}
            </span>
          ) : null}
        </>
      }
      right={
        <>
          {extra}
          <Chip size="stage">
            <span style={{ color: 'var(--muted)' }}>{t('host.code')}</span>
            <b style={{ letterSpacing: 6 }}>{code}</b>
          </Chip>
          <LanguageSwitch variant="stage" />
          {pace}
          <button
            type="button"
            className="ap-icon-button ap-icon-button--stage"
            aria-pressed={muted}
            onClick={onToggleMute}
          >
            <ControlIcon name={muted ? 'soundOff' : 'soundOn'} />{' '}
            {muted ? t('host.soundOff') : t('host.soundOn')}
          </button>
          <HostTtsControls variant="stage" />
        </>
      }
    />
  )
}
