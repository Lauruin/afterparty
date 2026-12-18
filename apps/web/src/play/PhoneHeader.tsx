import {
  type Avatar,
  Chip,
  colors,
  type DrawnAvatar,
  StickFigure,
  TopBar,
  Wordmark,
} from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { LanguageSwitch } from '../components/LanguageSwitch.tsx'

/**
 * Phone header bar. With a player: avatar, name, room code and score; without one (name form,
 * joining, errors): the product wordmark. The language switch is always on the right.
 */
export function PhoneHeader({
  code,
  player,
}: {
  code: string
  player?: { name: string; avatar: Avatar; score: number; face?: DrawnAvatar | null }
}) {
  const { t } = useTranslation()
  return (
    <TopBar
      left={
        player ? (
          <>
            <span
              style={{
                width: 40,
                height: 44,
                flex: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <StickFigure avatar={player.avatar} size={44} face={player.face ?? null} />
            </span>
            <span
              style={{ display: 'flex', flexDirection: 'column', minWidth: 0, lineHeight: 1.1 }}
            >
              <span
                style={{
                  fontSize: 20,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {player.name}
              </span>
              <span style={{ fontSize: 15, color: colors.muted }}>
                {t('host.code')} {code}
              </span>
            </span>
          </>
        ) : (
          <Wordmark name={t('common.appName')} size={24} />
        )
      }
      right={
        <>
          {player ? (
            <Chip
              title={t('play.score')}
              style={{ fontSize: 20, minHeight: 40, padding: '2px 12px' }}
            >
              <span aria-hidden="true">★</span>
              <b>{player.score}</b>
            </Chip>
          ) : null}
          <LanguageSwitch variant="compact" />
        </>
      }
    />
  )
}
