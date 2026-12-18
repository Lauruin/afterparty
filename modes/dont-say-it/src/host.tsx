import {
  Countdown,
  colors,
  ExplanationNote,
  type HostProps,
  type PlayerSnap,
  parseAvatar,
  SketchBox,
  StickFigure,
} from '@afterparty/theme'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { DontView } from './logic.ts'

const k = (key: string) => `mode.dont-say-it.${key}`

function player(id: string | null, players: readonly PlayerSnap[]): PlayerSnap | undefined {
  return players.find((p) => p.id === id)
}

export default function DontSayItHost(props: HostProps<DontView>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, players, slideUrl, sound, accent } = props
  const lastPhase = useRef('')
  const lastSolvers = useRef(0)
  const lastBuzzes = useRef(0)
  useEffect(() => {
    if (lastPhase.current === phase) return
    lastPhase.current = phase
    if (phase === 'ready') sound('whoosh')
    if (phase === 'reveal') sound('reveal')
  }, [phase, sound])
  const solvers = view?.solvers.length ?? 0
  const buzzes = view?.buzzes ?? 0
  useEffect(() => {
    if (solvers > lastSolvers.current) sound('correct')
    lastSolvers.current = solvers
  }, [solvers, sound])
  useEffect(() => {
    if (buzzes > lastBuzzes.current) sound('wrong')
    lastBuzzes.current = buzzes
  }, [buzzes, sound])
  if (!view) return null
  const explainer = player(view.explainer, players)
  const name = explainer?.name ?? '?'
  const guessers = Math.max(0, players.filter((p) => p.connected).length - 1)

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        padding: '48px 80px',
        gap: 24,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 32, color: accent }}>
          {t(k('turnOf'), { n: view.index + 1, total: view.total })}
        </span>
        {phase === 'explain' ? (
          <span style={{ fontSize: 32 }}>
            {t(k('solvedCount'), { count: solvers })} / {guessers}
          </span>
        ) : null}
        {phase !== 'reveal' ? (
          <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
        ) : (
          <span />
        )}
      </div>
      {phase !== 'reveal' ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 60,
          }}
        >
          {explainer ? (
            <StickFigure
              avatar={parseAvatar(explainer.avatar)}
              pose={phase === 'explain' ? 'point' : 'think'}
              size={300}
              boil
              face={props.faceUrl?.(explainer) ?? null}
            />
          ) : null}
          <div style={{ maxWidth: 900 }}>
            <h1 style={{ fontSize: 80, margin: 0 }}>{t(k('explainerIs'), { name })}</h1>
            {phase === 'explain' ? (
              <p style={{ fontSize: 40 }}>{t(k('explainHint'), { name })}</p>
            ) : null}
            {view.buzzes > 0 ? (
              <SketchBox
                seed={`buzz${view.buzzes}`}
                fill={colors.wrong}
                fillStyle="solid"
                tilt={-2}
                style={{ padding: '12px 24px', display: 'inline-block', marginTop: 12 }}
              >
                <span style={{ fontSize: 44, color: colors.card }}>
                  {t(k('buzz'))} ×{view.buzzes}
                </span>
              </SketchBox>
            ) : null}
            {view.solvers.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 20 }}>
                {view.solvers.map((id) => (
                  <SketchBox key={id} seed={`s-${id}`} style={{ padding: '6px 16px' }}>
                    <span style={{ fontSize: 30 }}>✓ {player(id, players)?.name ?? '?'}</span>
                  </SketchBox>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      {phase === 'reveal' && view.reveal ? (
        <div style={{ display: 'flex', gap: 32, flex: 1 }}>
          <div style={{ flex: 3, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ fontSize: 36 }}>{t(k('theWord'))}</div>
            <h1 style={{ fontSize: 96, margin: 0, color: accent }}>{view.reveal.word}</h1>
            <div style={{ fontSize: 30, color: colors.muted }}>
              {t(k('forbidden'))}: {view.reveal.taboo.join(' · ')}
            </div>
            <div style={{ fontSize: 34 }}>
              {view.solvers.length > 0
                ? t(k('order'), {
                    names: view.solvers.map((id) => player(id, players)?.name ?? '?').join(', '),
                  })
                : t(k('nobody'))}
            </div>
          </div>
          <div style={{ flex: 2 }}>
            <ExplanationNote
              text={view.reveal.explanation}
              slideUrl={slideUrl(view.reveal.slide)}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
