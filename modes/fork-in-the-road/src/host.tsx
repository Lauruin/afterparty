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
import type { ForkView } from './logic.ts'
import { branchYs, type ForkBus, ForkScene, TRACK } from './scene.ts'

export default function ForkHost(props: HostProps<ForkView>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, players, slideUrl, sound, accent } = props
  useReadAloud(props.speak, view?.question?.prompt)
  const bus: ForkBus = useMemo(() => createBus(), [])
  const q = view?.question ?? null
  const slide = q?.slide ? slideUrl(q.slide) : null

  useEffect(() => {
    if (view) bus.emit('update', { phase, view, players, slideUrl: slide })
  }, [bus, phase, view, players, slide])

  const lastPhase = useRef('')
  useEffect(() => {
    if (phase === lastPhase.current) return
    lastPhase.current = phase
    if (phase === 'approach' || phase === 'risk') sound('whoosh')
    if (phase === 'collapse') sound((view?.outcome?.fell ?? 0) > 0 ? 'fall' : 'correct')
    if (phase === 'finish') sound('victory')
  }, [phase, sound, view?.outcome?.fell])

  const optionText = (i: number) =>
    q?.kind === 'truefalse'
      ? t(`mode.fork-in-the-road.${q.options[i] === 'true' ? 'true' : 'false'}`)
      : (q?.options[i] ?? '')
  const ys = branchYs(q?.options.length ?? 4)
  const outcome = view?.outcome ?? null

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <PhaserStage scene={() => new ForkScene(bus)} />
      {view ? (
        <>
          <div
            style={{
              position: 'absolute',
              top: 36,
              left: 80,
              right: 80,
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 32,
            }}
          >
            <span style={{ color: accent }}>
              {t('mode.fork-in-the-road.forkOf', { n: view.fork + 1, total: view.forks })}
            </span>
            {phase === 'choose' ? (
              <span>
                {t('mode.fork-in-the-road.answered', {
                  count: view.answered,
                  total: view.runners.length,
                })}
              </span>
            ) : null}
            <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
          </div>
          {phase === 'risk' ? (
            <SketchBox
              seed="risk"
              shadow
              tilt={-1}
              fill={colors.note}
              fillStyle="solid"
              style={{
                position: 'absolute',
                top: 120,
                left: 360,
                right: 360,
                padding: 32,
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 64 }}>⚡ {t('mode.fork-in-the-road.shortcutQuestion')}</div>
              <div style={{ fontSize: 36 }}>{t('mode.fork-in-the-road.shortcutHint')}</div>
            </SketchBox>
          ) : q && phase !== 'finish' ? (
            <h1
              style={{
                position: 'absolute',
                top: 100,
                left: 80,
                right: 80,
                fontSize: 52,
                lineHeight: 1.15,
                textAlign: 'center',
                background: `color-mix(in srgb, ${colors.paper} 85%, transparent)`,
                padding: '8px 16px',
              }}
            >
              {q.prompt}
            </h1>
          ) : null}
          {view.shortcutCrew > 0 && (phase === 'approach' || phase === 'choose') ? (
            <div
              style={{
                position: 'absolute',
                top: 290,
                left: 80,
                fontSize: 36,
                background: colors.note,
                padding: '4px 16px',
                border: `2px solid ${colors.ink}`,
              }}
            >
              ⚡ {t('mode.fork-in-the-road.shortcutCrew', { count: view.shortcutCrew })}
            </div>
          ) : null}
          {q && view.showOptions
            ? q.options.map((_, i) => {
                const y = ys[i] ?? 0
                const state = outcome
                  ? outcome.correctIndex === i
                    ? 'correct'
                    : 'wrong'
                  : 'normal'
                return (
                  <SketchBox
                    // biome-ignore lint/suspicious/noArrayIndexKey: fixed option slots
                    key={i}
                    seed={`fb${i}`}
                    shadow={state !== 'wrong'}
                    fill={state === 'correct' ? colors.correct : undefined}
                    style={{
                      position: 'absolute',
                      left: TRACK.endX + 20,
                      right: 60,
                      top: y - 60,
                      height: 120,
                      padding: '0 20px',
                      display: 'flex',
                      alignItems: 'center',
                      opacity: state === 'wrong' ? 0.35 : 1,
                      background: `color-mix(in srgb, ${colors.paper} 92%, transparent)`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16, height: 120 }}>
                      <AnswerShape index={i} size={56} />
                      <span
                        style={{
                          fontSize: 36,
                          lineHeight: 1.1,
                          background: state === 'correct' ? labelBacking : undefined,
                        }}
                      >
                        {optionText(i)}
                      </span>
                    </div>
                  </SketchBox>
                )
              })
            : null}
          {outcome && (phase === 'collapse' || phase === 'reveal') ? (
            <div
              style={{
                position: 'absolute',
                left: 80,
                top: 780,
                width: 900,
                fontSize: 40,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <span>
                {outcome.everyoneGhost
                  ? t('mode.fork-in-the-road.everyoneGhost')
                  : outcome.fell > 0
                    ? t('mode.fork-in-the-road.fellCount', { count: outcome.fell })
                    : t('mode.fork-in-the-road.nobodyFell')}
              </span>
              {outcome.revived > 0 ? (
                <span>👻 {t('mode.fork-in-the-road.revived', { count: outcome.revived })}</span>
              ) : null}
              {outcome.shortcutTotal > 0 ? (
                <span>
                  ⚡{' '}
                  {t('mode.fork-in-the-road.shortcutResult', {
                    correct: outcome.shortcutCorrect,
                    total: outcome.shortcutTotal,
                  })}
                </span>
              ) : null}
            </div>
          ) : null}
          {outcome && phase === 'reveal' ? (
            <ExplanationNote
              text={outcome.explanation}
              slideUrl={slide}
              style={{ position: 'absolute', left: 120, right: 120, bottom: 40 }}
            />
          ) : null}
          {phase === 'finish' ? (
            <SketchBox
              seed="finish"
              shadow
              tilt={1}
              style={{
                position: 'absolute',
                top: 200,
                left: 460,
                right: 460,
                padding: 40,
                textAlign: 'center',
                background: colors.paper,
              }}
            >
              <div style={{ fontSize: 72 }}>🏁</div>
              <div style={{ fontSize: 52 }}>
                {view.survivors > 0
                  ? t('mode.fork-in-the-road.survivors', { count: view.survivors })
                  : t('mode.fork-in-the-road.noSurvivors')}
              </div>
            </SketchBox>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
