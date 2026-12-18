import {
  AnswerShape,
  Countdown,
  colors,
  createBus,
  ExplanationNote,
  type HostProps,
  labelBacking,
  SketchBox,
  useReadAloud,
} from '@afterparty/theme'
import { PhaserStage } from '@afterparty/theme/phaser'
import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { BossView } from './logic.ts'
import { type BossBus, BossScene } from './scene.ts'

const k = (key: string) => `mode.boss-battle.${key}`

export default function BossHost(props: HostProps<BossView>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, players, slideUrl, sound, accent } = props
  useReadAloud(props.speak, view?.question?.prompt)
  const bus: BossBus = useMemo(() => createBus(), [])
  const bossUrl = view?.bossSlide ? slideUrl(view.bossSlide) : null

  useEffect(() => {
    if (view) bus.emit('update', { phase, view, players, bossUrl })
  }, [bus, phase, view, players, bossUrl])

  const lastPhase = useRef('')
  useEffect(() => {
    if (phase === lastPhase.current) return
    lastPhase.current = phase
    if (phase === 'attack') sound('whoosh')
    if (phase === 'qte') sound('tick')
    if (phase === 'resolve') sound((view?.outcome?.totalDamage ?? 0) > 0 ? 'hit' : 'wrong')
    if (phase === 'outro') sound(view?.defeated ? 'victory' : 'fall')
  }, [phase, sound, view?.outcome?.totalDamage, view?.defeated])

  const q = view?.question ?? null
  const out = view?.outcome ?? null
  const optionText = (i: number) =>
    q?.kind === 'truefalse'
      ? t(k(q.options[i] === 'true' ? 'true' : 'false'))
      : (q?.options[i] ?? '')

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <PhaserStage scene={() => new BossScene(bus)} />
      {view ? (
        <>
          <div
            style={{
              position: 'absolute',
              top: 30,
              left: 80,
              right: 80,
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 32,
            }}
          >
            <span style={{ color: accent }}>
              {t(k('itemOf'), { n: view.index + 1, total: view.total })}
            </span>
            {phase === 'answer' ? (
              <span>{t(k('answered'), { count: view.answered, total: view.players })}</span>
            ) : null}
            <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
          </div>
          {q && phase !== 'outro' ? (
            <h1
              style={{
                position: 'absolute',
                top: 80,
                left: 80,
                right: 80,
                fontSize: phase === 'attack' ? 60 : 48,
                lineHeight: 1.15,
                textAlign: 'center',
              }}
            >
              {phase === 'attack' ? (
                <div style={{ fontSize: 32, color: colors.muted }}>{t(k('casts'))}</div>
              ) : null}
              {q.prompt}
            </h1>
          ) : null}
          {q && view.showOptions ? (
            <div
              style={{
                position: 'absolute',
                left: 1000,
                right: 60,
                top: 300,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              {q.options.map((_, i) => {
                const state = out ? (out.correctIndex === i ? 'correct' : 'dimmed') : 'normal'
                return (
                  <SketchBox
                    // biome-ignore lint/suspicious/noArrayIndexKey: fixed option slots
                    key={i}
                    seed={`bo${i}`}
                    shadow={state !== 'dimmed'}
                    fill={state === 'correct' ? colors.correct : undefined}
                    style={{
                      padding: '10px 18px',
                      opacity: state === 'dimmed' ? 0.4 : 1,
                      background: `color-mix(in srgb, ${colors.paper} 92%, transparent)`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 64 }}>
                      <AnswerShape index={i} size={52} />
                      <span
                        style={{
                          fontSize: 34,
                          lineHeight: 1.1,
                          background: state === 'correct' ? labelBacking : undefined,
                        }}
                      >
                        {optionText(i)}
                      </span>
                    </div>
                  </SketchBox>
                )
              })}
            </div>
          ) : null}
          {phase === 'qte' ? (
            <div
              style={{
                position: 'absolute',
                left: 1000,
                right: 60,
                top: 760,
                fontSize: 40,
                textAlign: 'center',
                background: colors.note,
                border: `3px solid ${colors.ink}`,
                padding: 12,
              }}
            >
              ⚡ {t(k('qte'))}
            </div>
          ) : null}
          {out && phase === 'resolve' ? (
            <>
              <div
                style={{
                  position: 'absolute',
                  left: 180,
                  top: 790,
                  fontSize: 40,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <span>💥 {t(k('damage'), { damage: out.totalDamage })}</span>
                <span style={{ fontSize: 30 }}>
                  {t(k('hits'), { count: out.correctCount })} ·{' '}
                  {t(k('heartsLost'), { count: out.heartsLost })}
                </span>
                {out.revivedAll ? <span style={{ fontSize: 30 }}>{t(k('revivedAll'))}</span> : null}
              </div>
              <ExplanationNote
                text={out.explanation}
                style={{ position: 'absolute', left: 1000, right: 60, top: 790 }}
              />
            </>
          ) : null}
          {phase === 'outro' ? (
            <SketchBox
              seed="outro"
              shadow
              tilt={-1}
              style={{
                position: 'absolute',
                top: 160,
                left: 900,
                right: 120,
                padding: 40,
                textAlign: 'center',
                background: colors.paper,
              }}
            >
              <div style={{ fontSize: 60 }}>{view.defeated ? '🏆' : '💨'}</div>
              <div style={{ fontSize: 52 }}>
                {view.defeated ? t(k('victory')) : t(k('escaped'))}
              </div>
            </SketchBox>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
