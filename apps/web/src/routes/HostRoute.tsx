import { parseBetsView, parseMapView, parseRecapView, parseShopView } from '@afterparty/engine'
import {
  CategorySymbol,
  Chip,
  ControlIcon,
  Countdown,
  categoryStyle,
  colors,
  Leaderboard,
  pickAccent,
  SketchBox,
  SketchButton,
  type SoundName,
  Underline,
  useReadAloud,
} from '@afterparty/theme'
import { isMuted, onMuteChange, playSound, setMuted } from '@afterparty/theme/sound'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { ConnectionLog } from '../components/ConnectionLog.tsx'
import { ModeHost } from '../components/ModeView.tsx'
import { Stage } from '../components/Stage.tsx'
import { TeamList } from '../components/TeamList.tsx'
import { Toasts } from '../components/Toasts.tsx'
import { HostBets } from '../host/HostBets.tsx'
import { HostHeader } from '../host/HostHeader.tsx'
import { HostLobby, type SessionInfo } from '../host/HostLobby.tsx'
import { HostMap } from '../host/HostMap.tsx'
import { HostRecap } from '../host/HostRecap.tsx'
import { HostShop } from '../host/HostShop.tsx'
import { HostTtsControls } from '../host/HostTtsControls.tsx'
import { PaceControl } from '../host/PaceControl.tsx'
import { Podium } from '../host/Podium.tsx'
import { PotBanner } from '../host/PotBanner.tsx'
import { nextPace, paceKeyDirection } from '../host/pace.ts'
import { RemoteQr, remoteUrl } from '../host/RemoteQr.tsx'
import type { SessionReport } from '../host/report-text.ts'
import { SessionReportPanel } from '../host/SessionReportPanel.tsx'
import { modeKey } from '../i18n/index.ts'
import { faceUrl } from '../net/faces.ts'
import { categoryOf } from '../net/map-view.ts'
import { parsePotResults } from '../net/pot-results.ts'
import { parseJson, slideUrl } from '../net/snapshot.ts'
import { hostSecretFor, saveHostSecret } from '../net/storage.ts'
import { type JoinOptions, type LogLine, useGame } from '../net/use-game.ts'
import { getSpeaker } from '../tts/runtime.ts'
import { useTtsSettings } from '../tts/store.ts'
import { introSpeech } from '../tts/text.ts'

interface IntroView {
  roundIndex: number
  modeId: string
  itemCount: number
  reason: { key: string; params: Record<string, string | number> }
  teams?: boolean
}

interface ResultsView {
  roundIndex: number
  modeId: string
  deltas: Record<string, number>
  isLast: boolean
  /** High Stakes (T6.7): stake and payout per player. */
  pot?: unknown
  /** Live adaptation (T6.4): the weak concept to recap. */
  recap?: unknown
}

/** The host secret comes from Studio (localStorage) or from `#secret=…` in the URL. */
function useHostSecret(code: string): string | null {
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

export default function HostRoute() {
  const { t } = useTranslation()
  const code = (useParams().code ?? '').toUpperCase()
  const secret = useHostSecret(code)
  const options = useMemo<JoinOptions | null>(
    () => (secret ? { role: 'host', hostSecret: secret } : null),
    [secret],
  )
  const game = useGame(code, options)
  const [info, setInfo] = useState<SessionInfo | null>(null)
  const [report, setReport] = useState<SessionReport | null>(null)
  const [showReport, setShowReport] = useState(false)
  const [showRemote, setShowRemote] = useState(false)
  const [muted, setMutedState] = useState(isMuted)
  useEffect(() => onMuteChange(setMutedState), [])
  useEffect(
    () =>
      game.onHostMessage((type, data) => {
        if (type === 'session') setInfo(data as SessionInfo)
        if (type === 'report') setReport(data as SessionReport)
      }),
    [game.onHostMessage],
  )
  const accent = useMemo(() => pickAccent(info?.deckPalette ?? []), [info])
  const snap = game.snapshot
  // After (re)connecting, ask for host-only data of the running round (e.g. a drawing, D62).
  const hostConnected = game.status === 'connected'
  useEffect(() => {
    if (hostConnected) game.send('host:moderation')
  }, [hostConnected, game.send])
  // After a reload on the final screen, ask the server for the report again.
  const isFinal = snap?.phase === 'final' || snap?.phase === 'ended'
  useEffect(() => {
    if (isFinal) game.send('host:report')
    else {
      setReport(null)
      setShowReport(false)
    }
  }, [isFinal, game.send])
  const sound = useCallback((name: SoundName) => playSound(name), [])

  // Read aloud (T7.11): a new text replaces the old one; the text always stays on screen.
  const speaker = getSpeaker()
  const speak = useCallback(
    (text: string) => void speaker.speak(text, { interrupt: true }),
    [speaker],
  )
  const ttsEnabled = useTtsSettings().enabled
  const introView = snap?.phase === 'round-intro' ? parseJson<IntroView>(snap.modeView) : null
  useReadAloud(
    speak,
    introView
      ? introSpeech(t(modeKey(introView.modeId, 'title')), t(modeKey(introView.modeId, 'rules')))
      : '',
  )
  // Layout effects run before the child's passive effects, so a question that appears together
  // with a phase change is spoken after this stop, not cut off by it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the deps are the triggers
  useLayoutEffect(() => {
    speaker.stop()
  }, [speaker, snap?.phase, snap?.paused, muted, ttsEnabled])
  // Leaving the host screen (Studio, another session) silences it: the speaker is a page singleton.
  useEffect(() => () => speaker.stop(), [speaker])
  const sendNext = useCallback(() => {
    speaker.stop()
    game.send('host:next')
  }, [speaker, game.send])

  // Join sound in the lobby.
  const lastCount = useRef(0)
  useEffect(() => {
    const n = snap?.players.length ?? 0
    if (snap?.phase === 'lobby' && n > lastCount.current) sound('join')
    lastCount.current = n
  }, [snap?.players.length, snap?.phase, sound])

  // Keyboard: N next, P pause/resume, M mute, + / - more or less time (T7.16).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'n' || e.key === 'N') sendNext()
      if (e.key === 'p' || e.key === 'P') game.send(snap?.paused ? 'host:resume' : 'host:pause')
      if (e.key === 'm' || e.key === 'M') setMuted(!isMuted())
      // R: presenter remote QR, only on the pause screen (it carries the host secret, T4.1).
      if (e.key === 'r' || e.key === 'R') setShowRemote((v) => !v)
      const dir = paceKeyDirection(e.key)
      const pace = dir ? nextPace(snap?.pace ?? 1, dir) : null
      if (pace !== null) game.send('host:pace', { pace })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [game.send, sendNext, snap?.paused, snap?.pace])

  if (!secret) return <CenterMessage text={t('host.noSecret')} />
  if (game.status === 'error' || game.status === 'kicked')
    return <CenterMessage text={game.error ?? t('host.noSecret')} logs={game.logs} />
  if (!snap)
    return (
      <CenterMessage
        text={game.status === 'reconnecting' ? t('play.reconnecting') : t('host.connecting')}
        logs={game.logs}
      />
    )

  const mySlideUrl = (slide: number, size?: 'large' | 'small') =>
    slideUrl(snap.packSlug, slide, size)
  let body: React.ReactNode = null
  switch (snap.phase) {
    case 'lobby':
      body = (
        <HostLobby
          code={code}
          info={info}
          players={snap.players}
          locked={snap.locked}
          accent={accent}
          onBegin={() => game.send('host:begin')}
          onLock={(locked) => game.send('host:lock', { locked })}
        />
      )
      break
    case 'planning':
      body = <CenterText text={t('host.planning')} />
      break
    case 'round-intro': {
      const v = parseJson<IntroView>(snap.modeView)
      const cat = v ? categoryOf(v.modeId) : undefined
      const cs = categoryStyle(cat)
      body = v ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 32,
            padding: '0 120px 40px',
          }}
        >
          <div style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
            {cat ? (
              <Chip size="stage" color={cs.color}>
                <CategorySymbol category={cat} size={30} /> {t(`host.category.${cat}`)}
              </Chip>
            ) : null}
            <Chip size="stage">
              {t('host.roundOf', { n: snap.roundIndex + 1, total: snap.roundCount })}
            </Chip>
          </div>
          <SketchBox
            seed="intro"
            fill={colors.card}
            fillStyle="solid"
            shadow
            tilt={-1}
            style={{ padding: '48px 80px 56px', textAlign: 'center', maxWidth: 1500 }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <SketchBox
                seed={`intro-band-${cat ?? 'x'}`}
                fill={cs.color}
                fillStyle="hachure"
                style={{ width: 220, height: 26, marginBottom: 28 }}
              />
              <h1 style={{ fontSize: 110, lineHeight: 1 }}>{t(modeKey(v.modeId, 'title'))}</h1>
              <Underline width={520} color={cs.color} />
              <p style={{ fontSize: 44, maxWidth: 1300, margin: '28px 0 0' }}>
                {t(modeKey(v.modeId, 'rules'))}
              </p>
            </div>
          </SketchBox>
          {v.teams ? <TeamList players={snap.players} /> : null}
          <p
            style={{
              fontSize: 32,
              color: colors.muted,
              maxWidth: 1400,
              textAlign: 'center',
              margin: 0,
            }}
          >
            {t(v.reason.key, v.reason.params)}
          </p>
          <Countdown endsAt={snap.phaseEndsAt} serverNow={game.serverNow} size="small" />
        </div>
      ) : null
      break
    }
    case 'round':
      body = (
        <ModeHost
          faceUrl={(pl) => faceUrl(code, pl)}
          modeId={snap.modeId}
          phase={snap.modePhase}
          phaseEndsAt={snap.phaseEndsAt}
          serverNow={game.serverNow}
          view={parseJson(snap.modeView)}
          players={snap.players}
          slideUrl={mySlideUrl}
          accent={accent}
          paused={snap.paused}
          onHostMessage={game.onHostMessage}
          sound={sound}
          speak={speak}
        />
      )
      break
    case 'round-results': {
      const v = parseJson<ResultsView>(snap.modeView)
      const cat = v ? categoryOf(v.modeId) : undefined
      const cs = categoryStyle(cat)
      const recap = parseRecapView(v?.recap)
      body = (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 28,
            padding: recap ? '32px 64px 40px' : '40px 360px 48px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <div className="ap-eyebrow" style={{ fontSize: 28 }}>
              {t('host.roundResults')}
            </div>
            <h1 style={{ fontSize: 72, lineHeight: 1, margin: 0 }}>
              {v ? t(modeKey(v.modeId, 'title')) : ''}
            </h1>
            <Underline width={420} color={cs.color} />
          </div>
          <PotBanner pot={parsePotResults(v?.pot)} players={snap.players} />
          <div
            style={{
              width: '100%',
              display: 'flex',
              gap: 32,
              justifyContent: 'center',
              alignItems: 'flex-start',
            }}
          >
            <div style={{ flex: 1, minWidth: 0, maxWidth: 720 }}>
              <Leaderboard
                players={snap.players}
                deltas={v?.deltas}
                faceUrl={(pl) => faceUrl(code, pl)}
              />
            </div>
            {recap ? <HostRecap recap={recap} packSlug={snap.packSlug} /> : null}
          </div>
        </div>
      )
      break
    }
    case 'map':
      body = (
        <HostMap
          planView={snap.planView}
          players={snap.players}
          code={code}
          roundIndex={snap.roundIndex}
          view={parseMapView(parseJson(snap.modeView))}
        />
      )
      break
    case 'bets': {
      const bv = parseBetsView(parseJson(snap.modeView))
      body = bv ? (
        <HostBets
          view={bv}
          players={snap.players}
          code={code}
          phaseEndsAt={snap.phaseEndsAt}
          serverNow={game.serverNow}
        />
      ) : null
      break
    }
    case 'shop':
      body = (
        <HostShop
          planView={snap.planView}
          players={snap.players}
          code={code}
          roundIndex={snap.roundIndex}
          view={parseShopView(parseJson(snap.modeView))}
          phaseEndsAt={snap.phaseEndsAt}
          serverNow={game.serverNow}
        />
      )
      break
    case 'final':
    case 'ended':
      body = (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 28,
            paddingBottom: 40,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <h1 style={{ fontSize: 80, lineHeight: 1, margin: 0 }}>🎉 {t('host.finalResults')}</h1>
            <Underline width={560} color={accent} />
          </div>
          <Podium players={snap.players} code={code} />
          <div style={{ display: 'flex', gap: 24 }}>
            <SketchButton
              seed="again"
              size="big"
              fill={accent}
              onClick={() => game.send('host:playAgain')}
            >
              {t('host.playAgain')}
            </SketchButton>
            <SketchButton
              seed="report"
              size="big"
              disabled={!report}
              onClick={() => setShowReport(true)}
            >
              📋 {t('report.open')}
              {report && report.feedback.length > 0 ? ` (${report.feedback.length})` : ''}
            </SketchButton>
          </div>
          {showReport && report ? (
            <SessionReportPanel
              report={report}
              logs={game.logs}
              onClose={() => setShowReport(false)}
            />
          ) : null}
        </div>
      )
      break
    default:
      body = null
  }

  const inGame = snap.phase !== 'lobby' && snap.phase !== 'final' && snap.phase !== 'ended'
  // Mode views own the full stage during a round; every other screen gets the header bar.
  const withHeader = snap.phase !== 'round'
  // Live speed control (T7.16): anywhere before the final screen (lobby = starting pace).
  const canPace = snap.phase !== 'final' && snap.phase !== 'ended'
  const setPace = (pace: number) => game.send('host:pace', { pace })
  const roundChip =
    snap.roundCount > 0 && inGame ? (
      <span style={{ fontSize: 28, color: colors.muted }}>
        {t('host.roundOf', { n: snap.roundIndex + 1, total: snap.roundCount })}
      </span>
    ) : null
  return (
    <>
      <Stage>
        {withHeader ? (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column' }}>
            <HostHeader
              code={code}
              packTitle={snap.phase === 'lobby' ? undefined : info?.packTitle}
              accent={accent}
              muted={muted}
              onToggleMute={() => setMuted(!muted)}
              extra={snap.phase === 'round-intro' ? null : roundChip}
              pace={
                canPace ? <PaceControl variant="stage" pace={snap.pace} onChange={setPace} /> : null
              }
            />
            {body}
          </div>
        ) : (
          body
        )}
        {snap.paused ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: `color-mix(in srgb, ${colors.paper} 85%, transparent)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div style={{ display: 'flex', gap: 48, alignItems: 'center' }}>
              <SketchBox seed="paused" shadow style={{ padding: '40px 80px', fontSize: 90 }}>
                <ControlIcon name="pause" /> {t('host.paused')}
              </SketchBox>
              {showRemote && secret && info?.joinUrl ? (
                <RemoteQr url={remoteUrl(info.joinUrl, code, secret)} />
              ) : null}
            </div>
          </div>
        ) : null}
        {game.status === 'reconnecting' ? (
          <div
            style={{
              position: 'absolute',
              top: withHeader ? 112 : 16,
              left: 16,
              fontSize: 28,
              zIndex: 10,
              background: colors.wrong,
              color: colors.card,
              padding: '4px 12px',
            }}
          >
            {t('play.reconnecting')}
          </div>
        ) : null}
      </Stage>
      <div
        className="host-controls"
        style={{ position: 'fixed', right: 8, bottom: 8, display: 'flex', gap: 6, zIndex: 20 }}
      >
        {inGame ? (
          <>
            <SketchButton
              seed="c1"
              onClick={() => game.send(snap.paused ? 'host:resume' : 'host:pause')}
            >
              <ControlIcon name={snap.paused ? 'play' : 'pause'} />{' '}
              {snap.paused ? t('host.resume') : t('host.pause')}
            </SketchButton>
            <SketchButton seed="c2" onClick={sendNext}>
              <ControlIcon name="next" /> {t('host.next')}
            </SketchButton>
            <SketchButton
              seed="c3"
              onClick={() => {
                speaker.stop()
                game.send('host:skipRound')
              }}
            >
              {t('host.skipRound')}
            </SketchButton>
          </>
        ) : null}
        {withHeader ? null : (
          <>
            <PaceControl variant="bar" pace={snap.pace} onChange={setPace} />
            <SketchButton seed="c4" onClick={() => setMuted(!muted)} aria-pressed={muted}>
              <ControlIcon name={muted ? 'soundOff' : 'soundOn'} />{' '}
              {muted ? t('host.soundOff') : t('host.soundOn')}
            </SketchButton>
            <HostTtsControls variant="bar" />
          </>
        )}
      </div>
      <Toasts toasts={game.toasts} />
    </>
  )
}

function CenterMessage({ text, logs }: { text: string; logs?: LogLine[] }) {
  return (
    <main style={{ padding: 40, fontSize: 28, maxWidth: 800, margin: '80px auto' }}>
      <p>{text}</p>
      {logs ? <ConnectionLog lines={logs} /> : null}
    </main>
  )
}

function CenterText({ text }: { text: string }) {
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 60,
        paddingBottom: 96,
      }}
    >
      {text}
    </div>
  )
}
