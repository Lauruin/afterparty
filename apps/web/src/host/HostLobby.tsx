import {
  colors,
  type DrawnAvatar,
  type PlayerSnap,
  parseAvatar,
  SketchBox,
  SketchButton,
  StickFigure,
  Underline,
} from '@afterparty/theme'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { renderSVG } from 'uqr'
import { faceUrl } from '../net/faces.ts'

export interface SessionInfo {
  joinUrl: string
  loopbackOnly: boolean
  packTitle: string
  deckPalette: string[]
  language: string
}

export function HostLobby({
  code,
  info,
  players,
  locked,
  accent,
  onBegin,
  onLock,
}: {
  code: string
  info: SessionInfo | null
  players: PlayerSnap[]
  locked: boolean
  accent: string
  onBegin: () => void
  onLock: (locked: boolean) => void
}) {
  const { t } = useTranslation()
  const qr = useMemo(
    () =>
      info
        ? renderSVG(info.joinUrl, { border: 1, blackColor: '#1E1E1E', whiteColor: '#FFFFFF' })
        : '',
    [info],
  )
  const shortUrl = info?.joinUrl.replace(/^https?:\/\//, '').replace(/\/play\/[A-Z]+$/, '') ?? ''
  const connected = players.filter((p) => p.connected)
  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0, padding: '40px 48px 48px', gap: 48 }}>
      <SketchBox
        seed="join-card"
        fill={colors.card}
        fillStyle="solid"
        shadow
        style={{
          width: 640,
          flex: 'none',
          padding: '32px 40px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
          <div className="ap-eyebrow" style={{ fontSize: 26 }}>
            {t('host.joinTitle')}
          </div>
          <div
            style={{ width: 420, height: 420 }}
            // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG generated locally by uqr
            dangerouslySetInnerHTML={{ __html: qr }}
            role="img"
            aria-label={info?.joinUrl ?? ''}
          />
          <div style={{ fontSize: 32, textAlign: 'center' }}>
            {t('host.joinAt')} <b>{shortUrl}</b>
          </div>
          <div
            style={{
              width: '100%',
              borderTop: `2.5px dashed ${colors.shadow}`,
              paddingTop: 16,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 28, color: colors.muted }}>{t('host.code')}</div>
            <div style={{ fontSize: 150, letterSpacing: 24, lineHeight: 1, marginRight: -24 }}>
              {code}
            </div>
          </div>
          {info?.loopbackOnly ? (
            <SketchBox
              seed="warn"
              fill={colors.wrong}
              style={{ padding: 16, fontSize: 24, background: colors.card }}
            >
              <span style={{ background: colors.card }}>⚠ {t('host.loopbackWarning')}</span>
            </SketchBox>
          ) : null}
        </div>
      </SketchBox>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 28 }}>
        <div>
          <h1 style={{ fontSize: 64, lineHeight: 1.1, margin: 0 }}>{info?.packTitle ?? ''}</h1>
          <Underline width={520} color={accent} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 44 }}>
            <span
              aria-hidden="true"
              style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                border: `2.5px solid ${colors.ink}`,
                background: connected.length > 0 ? colors.correct : colors.shadow,
              }}
            />
            {t('host.players', { count: connected.length })}
            {locked ? (
              <span style={{ fontSize: 28, color: colors.muted }}>· 🔒 {t('host.locked')}</span>
            ) : null}
          </span>
          <div style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
            <SketchButton seed="lock" onClick={() => onLock(!locked)} style={{ fontSize: 26 }}>
              {locked ? `🔓 ${t('host.unlock')}` : `🔒 ${t('host.lock')}`}
            </SketchButton>
            <SketchButton
              seed="begin"
              size="big"
              fill={accent}
              fillStyle="hachure"
              disabled={connected.length === 0}
              onClick={onBegin}
              style={{ fontSize: 36, padding: '16px 40px' }}
            >
              {t('host.begin')} ▶
            </SketchButton>
          </div>
        </div>
        <SketchBox
          seed="crowd"
          fill={colors.paperDeep}
          fillStyle="solid"
          style={{ flex: 1, minHeight: 0, padding: 28, overflow: 'hidden' }}
        >
          {players.length === 0 ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 16,
                marginTop: 120,
                fontSize: 40,
                color: colors.muted,
              }}
            >
              <StickFigure
                avatar={{ color: colors.ghost, accessory: 'none' }}
                size={140}
                ghost
                boil
              />
              {t('host.waitingForPlayers')}
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '12px 16px',
                alignContent: 'flex-start',
              }}
            >
              {players.map((p) => (
                <LobbyFigure
                  key={p.id}
                  player={p}
                  small={players.length > 24}
                  face={faceUrl(code, p)}
                />
              ))}
            </div>
          )}
        </SketchBox>
      </div>
    </div>
  )
}

function LobbyFigure({
  player,
  small,
  face,
}: {
  player: PlayerSnap
  small: boolean
  face: DrawnAvatar | null
}) {
  const { t } = useTranslation()
  const size = small ? 72 : 120
  return (
    <div
      className="lobby-figure"
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: size + 40 }}
    >
      <StickFigure
        avatar={parseAvatar(player.avatar)}
        size={size}
        ghost={!player.connected}
        boil
        face={face}
      />
      <span
        style={{
          fontSize: small ? 22 : 28,
          border: `2px solid ${colors.ink}`,
          borderRadius: 6,
          background: colors.card,
          padding: '0 10px',
          marginTop: 4,
          maxWidth: size + 40,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {player.name}
        {player.level ? (
          <b style={{ marginLeft: 8 }} title={t('cosmetics.level', { level: player.level })}>
            {t('host.levelShort', { level: player.level })}
          </b>
        ) : null}
      </span>
    </div>
  )
}
