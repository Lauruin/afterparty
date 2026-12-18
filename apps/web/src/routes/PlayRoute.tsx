import {
  coinsForPoints,
  parseBetsView,
  parseMapView,
  parseRecapView,
  parseShopPrivate,
} from '@afterparty/engine'
import {
  ANSWER_COLORS,
  type Avatar,
  Chip,
  colors,
  type DrawnAvatar,
  PhoneStatus,
  parseAvatar,
  rankPlayers,
  SketchBox,
  SketchButton,
  StickFigure,
  Tick,
  Underline,
} from '@afterparty/theme'
import { levelForXp } from '@afterparty/theme/progress'
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { AccountButton } from '../account/AccountButton.tsx'
import { refreshAccount, useAccountState } from '../account/account-store.ts'
import { lastAwardIn } from '../account/view.ts'
import { ConnectionLog } from '../components/ConnectionLog.tsx'
import { ModeController } from '../components/ModeView.tsx'
import { TeamList } from '../components/TeamList.tsx'
import { Toasts } from '../components/Toasts.tsx'
import { modeKey } from '../i18n/index.ts'
import { faceUrl } from '../net/faces.ts'
import { parsePotResults } from '../net/pot-results.ts'
import { parseJson, slideUrl } from '../net/snapshot.ts'
import { loadName, playerToken, saveName } from '../net/storage.ts'
import { type JoinOptions, useGame } from '../net/use-game.ts'
import { FaceEditor } from '../play/FaceEditor.tsx'
import { FeedbackForm } from '../play/FeedbackForm.tsx'
import { LookPicker } from '../play/LookPicker.tsx'
import { PhoneBets } from '../play/PhoneBets.tsx'
import { PhoneCountdown } from '../play/PhoneCountdown.tsx'
import { PhoneHeader } from '../play/PhoneHeader.tsx'
import { PhoneMap } from '../play/PhoneMap.tsx'
import { PhoneShop } from '../play/PhoneShop.tsx'
import { PotChip } from '../play/PotChip.tsx'
import { SessionProgress } from '../play/SessionProgress.tsx'
import {
  awardSession,
  EMPTY_PROFILE,
  isLookUnlocked,
  randomUnlockedLook,
  releaseSession,
  withLook,
} from '../profile/profile.ts'
import { useProfile } from '../profile/use-profile.ts'
import { NAME_MAX_LENGTH } from './JoinRoute.tsx'

const phoneStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: 520,
  flex: 1,
  padding: 16,
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  alignItems: 'center',
}

/** Page frame for every phone screen: header bar on top, centred column below. */
function PhoneFrame({
  code,
  player,
  children,
}: {
  code: string
  player?: { name: string; avatar: Avatar; score: number; face?: DrawnAvatar | null }
  children: React.ReactNode
}) {
  return (
    <div className="ap-page">
      <PhoneHeader code={code} player={player} />
      <main style={phoneStyle}>{children}</main>
    </div>
  )
}

export default function PlayRoute() {
  const code = (useParams().code ?? '').toUpperCase()
  const [name, setName] = useState(loadName)
  const [confirmed, setConfirmed] = useState(() => loadName().trim().length > 0)
  if (!confirmed) {
    return (
      <NameForm
        code={code}
        initial={name}
        onSubmit={(n) => {
          saveName(n)
          setName(n)
          setConfirmed(true)
        }}
      />
    )
  }
  return <PlayerGame code={code} name={name} onRename={() => setConfirmed(false)} />
}

function NameForm({
  code,
  initial,
  onSubmit,
}: {
  code: string
  initial: string
  onSubmit: (name: string) => void
}) {
  const { t } = useTranslation()
  const [value, setValue] = useState(initial)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (value.trim()) onSubmit(value.trim())
  }
  return (
    <PhoneFrame code={code}>
      <h1 style={{ fontSize: 32, margin: '8px 0 0' }}>{t('play.nameTitle')}</h1>
      <Chip>
        {t('host.code')} <b>{code}</b>
      </Chip>
      <form
        onSubmit={submit}
        style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%' }}
      >
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="nickname"
          placeholder={t('join.namePlaceholder')}
          aria-label={t('join.nameLabel')}
          // biome-ignore lint/a11y/noAutofocus: single-field form on a phone
          autoFocus
        />
        <SketchButton
          type="submit"
          seed="join"
          size="big"
          fill={ANSWER_COLORS.triangle}
          disabled={!value.trim()}
          style={{ width: '100%' }}
        >
          {t('join.button')} ▶
        </SketchButton>
      </form>
    </PhoneFrame>
  )
}

function PlayerGame({
  code,
  name,
  onRename,
}: {
  code: string
  name: string
  onRename: () => void
}) {
  const { t } = useTranslation()
  // Optional account (T7.15, D91): logging in or out in the lobby rejoins with the new token.
  const { token: accountToken, account } = useAccountState()
  const loggedIn = accountToken !== null && account !== null
  const options = useMemo<JoinOptions>(
    () => ({
      role: 'player',
      name,
      playerToken: playerToken(code),
      ...(accountToken ? { accountToken } : {}),
    }),
    [code, name, accountToken],
  )
  const game = useGame(code, options)
  const snap = game.snapshot
  const me = snap?.players.find((p) => p.id === game.playerId)
  const [drawingFace, setDrawingFace] = useState(false)
  const [wardrobe, setWardrobe] = useState(false)
  const [profile, updateProfile] = useProfile()
  const phase = snap?.phase
  const appliedLook = useRef(false)
  const myAvatar = me?.avatar
  const sendLook = game.send
  // XP and unlocks: the account's when logged in (the server awards it), else this phone's.
  const xp = account?.xp ?? profile.xp

  // Cross-session cosmetics (T7.8, D82): one award per finished session, wear the saved look.
  // Logged in: the server awarded the account on entering 'final'; fetch the result once.
  useEffect(() => {
    if (loggedIn && phase === 'final') void refreshAccount()
  }, [loggedIn, phase])
  useEffect(() => {
    if (loggedIn) return
    if (phase === 'final' || phase === 'ended') {
      const ranked = rankPlayers(snap?.players ?? [])
      const mine = ranked.find((r) => r.player.id === game.playerId)
      if (!snap || !mine) return
      updateProfile((p) =>
        awardSession(p, code, {
          rounds: snap.roundCount,
          score: mine.player.score,
          rank: mine.rank,
          players: ranked.length,
        }),
      )
    } else if (phase === 'lobby') {
      updateProfile((p) => releaseSession(p, code))
    }
  }, [phase, snap, game.playerId, code, updateProfile, loggedIn])
  useEffect(() => {
    if (phase !== 'lobby' || !myAvatar || appliedLook.current) return
    appliedLook.current = true
    // An account's look is put on by the server when joining.
    const look = profile.look
    if (!loggedIn && look && isLookUnlocked(profile.xp, look)) sendLook('avatar:set', look)
  }, [phase, myAvatar, profile, sendLook, loggedIn])
  /** A new look; the device profile remembers it for guests, the server for accounts. */
  const pickLook = (look: { color: string; accessory: string }) => {
    game.send('avatar:set', look)
    if (!loggedIn) updateProfile((p) => withLook(p, look))
  }
  const buzz = useCallback((ms = 30) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(ms)
  }, [])

  if (game.status === 'kicked')
    return (
      <PhoneFrame code={code}>
        <PhoneStatus kind="wrong" title={t('play.kicked')} />
      </PhoneFrame>
    )
  if (game.status === 'error') {
    const msg = game.error ?? ''
    const text = /locked/i.test(msg)
      ? t('play.errorLocked')
      : /not found|invalid room|expired/i.test(msg)
        ? t('play.errorNotFound')
        : /name/i.test(msg)
          ? t('play.errorName')
          : t('play.errorOther', { message: msg })
    return (
      <PhoneFrame code={code}>
        <PhoneStatus kind="wrong" title={t('play.errorTitle')} detail={text} />
        <ConnectionLog lines={game.logs} />
        {/name/i.test(msg) ? (
          <SketchButton seed="rename" onClick={onRename}>
            {t('play.nameTitle')}
          </SketchButton>
        ) : null}
        <Link
          to="/"
          className="ap-icon-button"
          style={{ fontSize: 20, color: colors.ink, textDecoration: 'none' }}
        >
          ← {t('common.back')}
        </Link>
      </PhoneFrame>
    )
  }
  if (!snap || !me) {
    return (
      <PhoneFrame code={code}>
        <PhoneStatus
          kind="wait"
          title={game.status === 'reconnecting' ? t('play.reconnecting') : t('play.joining')}
        />
        <ConnectionLog lines={game.logs} />
      </PhoneFrame>
    )
  }

  const avatar = parseAvatar(me.avatar)
  const face = faceUrl(code, me)
  const ranked = rankPlayers(snap.players)
  const myRank = ranked.find((r) => r.player.id === me.id)?.rank ?? ranked.length
  const lastSession = loggedIn
    ? lastAwardIn(account, code)
    : profile.last?.key === code
      ? profile.last
      : null
  let body: React.ReactNode
  switch (snap.phase) {
    case 'lobby':
      body = (
        <>
          {drawingFace ? null : (
            <SketchBox
              seed="you"
              fill={colors.card}
              fillStyle="solid"
              shadow
              style={{ padding: '20px 16px', width: '100%', textAlign: 'center' }}
            >
              <div
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 30 }}>
                  <Tick size={34} /> {t('play.youreIn')}
                </div>
                <StickFigure
                  avatar={avatar}
                  pose="cheer"
                  size={150}
                  boil
                  name={me.name}
                  face={face}
                />
                <div style={{ fontSize: 28 }}>{me.name}</div>
              </div>
            </SketchBox>
          )}
          {drawingFace ? (
            <FaceEditor
              send={game.send}
              hasFace={(me.drawn ?? 0) > 0}
              initialKind={me.drawnKind === 'body' ? 'body' : 'face'}
              onDone={() => setDrawingFace(false)}
            />
          ) : (
            <div style={{ display: 'flex', gap: 8, width: '100%', flexWrap: 'wrap' }}>
              <SketchButton
                seed="reroll"
                onClick={() => {
                  // Rolled here, not on the server: only the phone knows the unlocks (D82).
                  const others = snap.players.filter((p) => p.id !== me.id)
                  pickLook(
                    randomUnlockedLook(
                      xp,
                      Math.random,
                      others.map((p) => parseAvatar(p.avatar)),
                      avatar,
                    ),
                  )
                }}
                style={{ flex: 1 }}
              >
                🎲 {t('play.reroll')}
              </SketchButton>
              <SketchButton
                seed="draw-face"
                fill={colors.highlight}
                onClick={() => setDrawingFace(true)}
                style={{ flex: 1 }}
              >
                ✏️ {t('face.open')}
              </SketchButton>
              <SketchButton
                seed="wardrobe-open"
                aria-expanded={wardrobe}
                onClick={() => setWardrobe((w) => !w)}
                style={{ flex: '1 1 100%' }}
              >
                🎨 {t('cosmetics.open')} · {t('cosmetics.level', { level: levelForXp(xp) })}
              </SketchButton>
              <AccountButton style={{ flex: '1 1 100%' }} />
            </div>
          )}
          {wardrobe && !drawingFace ? (
            <LookPicker
              xp={xp}
              avatar={avatar}
              onPick={pickLook}
              onReset={loggedIn ? undefined : () => updateProfile(() => EMPTY_PROFILE)}
            />
          ) : null}
          <p className="ap-hint" style={{ fontSize: 20, textAlign: 'center' }}>
            {t('play.waitForHost')}
          </p>
        </>
      )
      break
    case 'planning':
      body = <PhoneStatus kind="wait" title={t('play.planning')} />
      break
    case 'round-intro': {
      const v = parseJson<{ modeId: string }>(snap.modeView)
      body = (
        <SketchBox
          seed="intro"
          fill={colors.card}
          fillStyle="solid"
          shadow
          style={{ padding: '20px 18px', width: '100%', textAlign: 'center' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <Chip color={ANSWER_COLORS.circle}>
              {t('play.roundOf', { n: snap.roundIndex + 1, total: snap.roundCount })}
            </Chip>
            <div style={{ fontSize: 32, lineHeight: 1.1 }}>
              {v ? t(modeKey(v.modeId, 'title')) : t('play.getReady')}
            </div>
            <Underline width={160} color={ANSWER_COLORS.circle} />
            {v ? (
              <div style={{ fontSize: 21, lineHeight: 1.3 }}>{t(modeKey(v.modeId, 'rules'))}</div>
            ) : null}
            {me.team ? (
              <>
                <div style={{ fontSize: 22 }}>{t('teams.yours')}</div>
                <TeamList players={snap.players.filter((p) => p.team === me.team)} size="phone" />
              </>
            ) : null}
            <div className="ap-hint" style={{ fontSize: 18 }}>
              {t('play.lookUp')}
            </div>
          </div>
        </SketchBox>
      )
      break
    }
    case 'round':
      body = (
        <ModeController
          faceUrl={(pl) => faceUrl(code, pl)}
          modeId={snap.modeId}
          phase={snap.modePhase}
          phaseEndsAt={snap.phaseEndsAt}
          serverNow={game.serverNow}
          view={parseJson(snap.modeView)}
          players={snap.players}
          slideUrl={(slide, size) => slideUrl(snap.packSlug, slide, size ?? 'small')}
          accent={colors.defaultAccent}
          paused={snap.paused}
          me={me}
          priv={game.priv && game.priv.modeId === snap.modeId ? game.priv.data : null}
          send={(type, data) => game.send('mode', { type, data: data ?? {} })}
          buzz={buzz}
        />
      )
      break
    case 'round-results': {
      const v = parseJson<{ deltas: Record<string, number>; pot?: unknown; recap?: unknown }>(
        snap.modeView,
      )
      const recap = parseRecapView(v?.recap)
      const pts = v?.deltas[me.id] ?? 0
      body = (
        <SketchBox
          seed="results"
          fill={colors.card}
          fillStyle="solid"
          shadow
          style={{ padding: '20px 18px', width: '100%', textAlign: 'center' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <StickFigure
              avatar={avatar}
              pose={pts > 0 ? 'cheer' : 'idle'}
              size={110}
              boil
              face={face}
            />
            <div style={{ fontSize: 30 }}>
              {t('play.rank', { rank: myRank, total: ranked.length })}
            </div>
            <Chip
              color={pts > 0 ? colors.correct : colors.shadow}
              style={{ fontSize: 22, padding: '4px 14px' }}
            >
              {t('play.roundPoints', { points: pts })}
            </Chip>
            {coinsForPoints(pts) > 0 ? (
              <Chip color={colors.highlight} style={{ fontSize: 20 }}>
                {t('shop.roundCoins', { count: coinsForPoints(pts) })}
              </Chip>
            ) : null}
            <PotChip pot={parsePotResults(v?.pot)} playerId={me.id} />
          </div>
          {recap ? (
            <div style={{ marginTop: 14, fontSize: 20, lineHeight: 1.25 }}>
              <b>{t('play.quickRecap', { name: recap.name })}</b>
              <div>{recap.explanation}</div>
            </div>
          ) : null}
        </SketchBox>
      )
      break
    }
    case 'bets': {
      const bv = parseBetsView(parseJson(snap.modeView))
      body = bv ? (
        <PhoneBets
          view={bv}
          playerId={me.id}
          onChoose={(choice) => game.send('bets:act', { choice })}
        />
      ) : (
        <PhoneStatus kind="wait" title={t('play.lookUp')} />
      )
      break
    }
    case 'shop': {
      const shop = parseShopPrivate(game.priv?.data)
      body = shop ? (
        <PhoneShop
          key={shop.roundIndex}
          shop={shop}
          onChoose={(powerUp) => game.send('shop:buy', { powerUp })}
        />
      ) : (
        <PhoneStatus kind="wait" title={t('play.lookUp')} />
      )
      break
    }
    case 'map': {
      const mv = parseMapView(parseJson(snap.modeView))
      body = mv ? (
        <PhoneMap view={mv} roundCount={snap.roundCount} avatar={avatar} face={face} />
      ) : (
        <PhoneStatus kind="wait" title={t('play.lookUp')} />
      )
      break
    }
    default:
      body = (
        <>
          <SketchBox
            seed="final"
            fill={myRank <= 3 ? colors.note : colors.card}
            fillStyle="solid"
            shadow
            style={{ padding: '20px 18px', width: '100%', textAlign: 'center' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              <StickFigure
                avatar={avatar}
                pose={myRank <= 3 ? 'cheer' : 'idle'}
                size={130}
                boil
                face={face}
              />
              <div style={{ fontSize: 32 }}>
                {myRank <= 3 ? '🎉 ' : ''}
                {t('play.finalRank', { rank: myRank })}
              </div>
              <Chip style={{ fontSize: 20 }}>
                <span aria-hidden="true">★</span> {me.score}
              </Chip>
              <div className="ap-hint" style={{ fontSize: 20 }}>
                {t('play.thanks')}
              </div>
            </div>
          </SketchBox>
          {lastSession ? <SessionProgress last={lastSession} avatar={avatar} /> : null}
          {snap.phase === 'final' || snap.phase === 'ended' ? (
            <FeedbackForm onSend={(data) => game.send('feedback', data)} />
          ) : null}
        </>
      )
  }

  return (
    <PhoneFrame code={code} player={{ name: me.name, avatar, score: me.score, face }}>
      {snap.paused ? <PhoneStatus kind="wait" title={`⏸ ${t('play.paused')}`} /> : null}
      {game.status === 'reconnecting' ? (
        <PhoneStatus kind="wait" title={t('play.reconnecting')} />
      ) : null}
      <div
        style={{
          width: '100%',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <PhoneCountdown phase={snap.phase} endsAt={snap.phaseEndsAt} serverNow={game.serverNow} />
        {body}
      </div>
      <Toasts toasts={game.toasts} />
    </PhoneFrame>
  )
}
