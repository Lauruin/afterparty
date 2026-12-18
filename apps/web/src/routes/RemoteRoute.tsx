import { isStepPhase } from '@afterparty/engine'
import { ControlIcon, colors, PhoneStatus, SketchBox, SketchButton } from '@afterparty/theme'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { ConnectionLog } from '../components/ConnectionLog.tsx'
import { LanguageSwitch } from '../components/LanguageSwitch.tsx'
import { PaceControl } from '../host/PaceControl.tsx'
import { modeKey } from '../i18n/index.ts'
import { hostSecretFor, saveHostSecret } from '../net/storage.ts'
import { type JoinOptions, useGame } from '../net/use-game.ts'

interface ModerationEntry {
  id: string
  text: string
  playerId: string
  hidden: boolean
}

/** The host secret comes from the QR on the host's pause screen (`#secret=…`) or localStorage. */
function useRemoteSecret(code: string): string | null {
  return useMemo(() => {
    const m = /secret=([A-Za-z0-9_-]+)/.exec(window.location.hash)
    if (m?.[1]) {
      saveHostSecret(code, m[1])
      history.replaceState(null, '', window.location.pathname)
      return m[1]
    }
    return hostSecretFor(code)
  }, [code])
}

const row: React.CSSProperties = { display: 'flex', gap: 8, alignItems: 'center', width: '100%' }

/**
 * Presenter remote (T4.1) on the presenter's phone: pause/resume, next, skip round, the live
 * pace (T7.16), the moderation queue for player-written entries, the taboo buzz, kicking players.
 */
export default function RemoteRoute() {
  const { t } = useTranslation()
  const code = (useParams().code ?? '').toUpperCase()
  const secret = useRemoteSecret(code)
  const options = useMemo<JoinOptions | null>(
    () => (secret ? { role: 'remote', hostSecret: secret } : null),
    [secret],
  )
  const game = useGame(code, options)
  const [queue, setQueue] = useState<{ modeId: string; entries: ModerationEntry[] }>({
    modeId: '',
    entries: [],
  })
  const [confirmKick, setConfirmKick] = useState<string | null>(null)
  useEffect(
    () =>
      game.onHostMessage((type, data) => {
        if (type === 'moderation') setQueue(data as typeof queue)
      }),
    [game.onHostMessage],
  )
  const connected = game.status === 'connected'
  useEffect(() => {
    if (connected) game.send('host:moderation')
  }, [connected, game.send])

  const page: React.CSSProperties = {
    maxWidth: 520,
    margin: '0 auto',
    padding: 16,
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    fontSize: 22,
  }
  if (!secret)
    return (
      <main style={page}>
        <PhoneStatus kind="wrong" title={t('remote.noSecret')} />
      </main>
    )
  const snap = game.snapshot
  if (game.status === 'error' || !snap)
    return (
      <main style={page}>
        <PhoneStatus
          kind={game.status === 'error' ? 'wrong' : 'wait'}
          title={
            game.status === 'error' ? (game.error ?? t('remote.noSecret')) : t('host.connecting')
          }
        />
        <ConnectionLog lines={game.logs} />
      </main>
    )

  const inRound = snap.phase === 'round'
  const canStep = isStepPhase(snap.phase)
  const canBuzz = snap.modeId === 'dont-say-it' && snap.modePhase === 'explain'
  const nameOf = (id: string) => snap.players.find((p) => p.id === id)?.name ?? '?'
  return (
    <main style={page}>
      {/* Right padding keeps the title clear of the fixed language corner (App.tsx). */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <h1 style={{ fontSize: 30, margin: 0, flex: 1 }}>
          {t('remote.title')} · {code}
        </h1>
        <LanguageSwitch />
      </div>
      <div style={{ color: colors.ink }}>
        {inRound && snap.modeId
          ? `${t(modeKey(snap.modeId, 'title'))} · ${snap.modePhase}`
          : t(`remote.phase.${snap.phase}`, { defaultValue: snap.phase })}
        {snap.roundCount > 0 ? ` · ${snap.roundIndex + 1}/${snap.roundCount}` : ''}
      </div>

      <div style={row}>
        <SketchButton
          seed="r-pause"
          fill={snap.paused ? colors.correct : colors.highlight}
          onClick={() => game.send(snap.paused ? 'host:resume' : 'host:pause')}
          style={{ flex: 1 }}
        >
          <ControlIcon name={snap.paused ? 'play' : 'pause'} />{' '}
          {snap.paused ? t('remote.resume') : t('remote.pause')}
        </SketchButton>
        <SketchButton
          seed="r-next"
          disabled={!canStep}
          onClick={() => game.send('host:next')}
          style={{ flex: 1 }}
        >
          <ControlIcon name="next" /> {t('remote.next')}
        </SketchButton>
      </div>
      <SketchButton seed="r-skip" disabled={!canStep} onClick={() => game.send('host:skipRound')}>
        {t('remote.skipRound')}
      </SketchButton>
      {snap.phase !== 'final' && snap.phase !== 'ended' ? (
        <SketchBox seed="r-pace" style={{ padding: 14 }}>
          <h2 style={{ fontSize: 24, margin: '0 0 8px' }}>{t('remote.pace.title')}</h2>
          <PaceControl
            variant="remote"
            pace={snap.pace}
            onChange={(pace) => game.send('host:pace', { pace })}
          />
          <div style={{ color: 'var(--muted)', fontSize: 18, marginTop: 8 }}>
            {t('remote.pace.hint')}
          </div>
        </SketchBox>
      ) : null}
      {canBuzz ? (
        <SketchButton
          seed="r-buzz"
          size="big"
          fill={colors.wrong}
          onClick={() => game.send('host:buzz')}
        >
          🚨 {t('remote.buzz')}
        </SketchButton>
      ) : null}

      <SketchBox seed="r-mod" style={{ padding: 14 }}>
        <h2 style={{ fontSize: 24, margin: '0 0 8px' }}>
          {t('remote.moderation', { count: queue.entries.length })}
        </h2>
        {queue.entries.length === 0 ? (
          <div style={{ color: colors.muted, fontSize: 20 }}>{t('remote.noEntries')}</div>
        ) : null}
        {queue.entries.map((e) => (
          <div key={e.id} style={{ ...row, padding: '6px 0', borderBottom: '1px dashed #b9b4aa' }}>
            <div style={{ flex: 1, textDecoration: e.hidden ? 'line-through' : undefined }}>
              <div style={{ fontSize: 20 }}>{e.text}</div>
              <small style={{ color: colors.muted }}>{nameOf(e.playerId)}</small>
            </div>
            <SketchButton
              seed={`hide-${e.id}`}
              disabled={e.hidden}
              onClick={() => game.send('host:hide', { entryId: e.id })}
            >
              {e.hidden ? t('remote.hidden') : t('remote.hide')}
            </SketchButton>
          </div>
        ))}
      </SketchBox>

      <SketchBox seed="r-players" style={{ padding: 14 }}>
        <h2 style={{ fontSize: 24, margin: '0 0 8px' }}>
          {t('remote.players', { count: snap.players.length })}
        </h2>
        {snap.players.map((p) => (
          <div key={p.id} style={{ ...row, padding: '4px 0' }}>
            <span style={{ flex: 1, color: p.connected ? undefined : colors.ghost }}>
              {p.name} · {p.score}
            </span>
            {(p.drawn ?? 0) > 0 ? (
              <SketchButton
                seed={`face-${p.id}`}
                onClick={() => game.send('host:removeFace', { playerId: p.id })}
              >
                {t('remote.removeFace')}
              </SketchButton>
            ) : null}
            {confirmKick === p.id ? (
              <>
                <SketchButton
                  seed={`kick-yes-${p.id}`}
                  fill={colors.wrong}
                  onClick={() => {
                    game.send('host:kick', { playerId: p.id })
                    setConfirmKick(null)
                  }}
                >
                  {t('remote.kickConfirm')}
                </SketchButton>
                <SketchButton seed={`kick-no-${p.id}`} onClick={() => setConfirmKick(null)}>
                  {t('remote.cancel')}
                </SketchButton>
              </>
            ) : (
              <SketchButton seed={`kick-${p.id}`} onClick={() => setConfirmKick(p.id)}>
                {t('remote.kick')}
              </SketchButton>
            )}
          </div>
        ))}
      </SketchBox>
    </main>
  )
}
