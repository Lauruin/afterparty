import {
  Countdown,
  colors,
  ExplanationNote,
  type HostProps,
  Leaderboard,
  OptionCard,
  SketchBox,
  Underline,
  useReadAloud,
} from '@afterparty/theme'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { PopQuizView } from './logic.ts'

type View = PopQuizView & { players: number }

const LEVEL_FILL = [colors.selected, colors.highlight, colors.wrong] as const

/** All-in wager (T6.3): the topic, and how many picked 1×/2×/3× (never who). */
function WagerBoard({
  view,
  phaseEndsAt,
  serverNow,
  accent,
}: {
  view: View & { allIn: NonNullable<View['allIn']> }
  phaseEndsAt: number
  serverNow: () => number
  accent: string
}) {
  const { t } = useTranslation()
  const picked = view.allIn.counts.reduce((a, b) => a + b, 0)
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        height: '100%',
        padding: '48px 120px',
        gap: 28,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
        <span style={{ fontSize: 32, color: accent }}>
          {t('mode.pop-quiz.questionOf', { n: view.index + 1, total: view.total })}
        </span>
        <span style={{ fontSize: 32 }}>{t('mode.pop-quiz.picked', { count: picked })}</span>
        <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
      </div>
      <div className="ap-eyebrow" style={{ fontSize: 44 }}>
        {t('mode.pop-quiz.allIn')}
      </div>
      <div style={{ fontSize: 32, color: colors.muted }}>{t('mode.pop-quiz.nextTopic')}</div>
      <h1 style={{ fontSize: 88, lineHeight: 1.05, margin: 0, textAlign: 'center' }}>
        {view.allIn.concept || '?'}
      </h1>
      <Underline width={520} color={accent} />
      <div style={{ display: 'flex', gap: 48, marginTop: 12 }}>
        {view.allIn.counts.map((n, i) => (
          <SketchBox
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed levels 1×..3×
            key={i}
            seed={`wager-host${i}`}
            fill={LEVEL_FILL[i]}
            fillStyle="hachure"
            shadow
            style={{ padding: '20px 40px', minWidth: 260, textAlign: 'center' }}
          >
            <div style={{ background: colors.paper, padding: '4px 12px' }}>
              <div style={{ fontSize: 72, lineHeight: 1 }}>{i + 1}×</div>
              <div style={{ fontSize: 34 }}>{t(`mode.pop-quiz.level${i + 1}`)}</div>
              <div style={{ fontSize: 56 }}>{n}</div>
            </div>
          </SketchBox>
        ))}
      </div>
      <p style={{ fontSize: 34, maxWidth: 1400, textAlign: 'center', margin: 0 }}>
        {t('mode.pop-quiz.allInRules')}
      </p>
    </div>
  )
}

export default function PopQuizHost(props: HostProps<View>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, players, slideUrl, sound } = props
  useReadAloud(props.speak, view?.question?.prompt)
  const lastPhase = useRef('')
  useEffect(() => {
    if (lastPhase.current === phase) return
    lastPhase.current = phase
    if (phase === 'answer') sound('whoosh')
    if (phase === 'reveal') sound(view?.reveal?.allWrong ? 'wrong' : 'reveal')
  }, [phase, sound, view?.reveal?.allWrong])

  if (phase === 'wager' && view?.allIn)
    return (
      <WagerBoard
        view={{ ...view, allIn: view.allIn }}
        phaseEndsAt={phaseEndsAt}
        serverNow={serverNow}
        accent={props.accent}
      />
    )
  if (!view?.question) return null
  const q = view.question
  const optionText = (i: number) =>
    q.kind === 'truefalse'
      ? t(`mode.pop-quiz.${q.options[i] === 'true' ? 'true' : 'false'}`)
      : q.options[i]
  const reveal = view.reveal
  const maxCount = reveal ? Math.max(1, ...reveal.counts) : 0

  if (phase === 'leaderboard') {
    return (
      <div style={{ padding: '60px 360px' }}>
        <Leaderboard
          players={players}
          title={t('mode.pop-quiz.standings')}
          faceUrl={props.faceUrl}
        />
      </div>
    )
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        padding: '48px 80px',
        gap: 28,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 32, color: props.accent }}>
          {t('mode.pop-quiz.questionOf', { n: view.index + 1, total: view.total })}
          {view.allIn ? ` · ${t('mode.pop-quiz.allIn')}` : ''}
        </span>
        {phase === 'answer' ? (
          <span style={{ fontSize: 32 }}>
            {t('mode.pop-quiz.answered', { count: view.answered, total: view.players })}
          </span>
        ) : null}
        <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
      </div>
      <h1
        style={{
          fontSize: phase === 'question' ? 72 : 52,
          lineHeight: 1.15,
          textAlign: 'center',
          margin: phase === 'question' ? 'auto 0' : 0,
        }}
      >
        {q.kind === 'oddOneOut' ? (
          <div style={{ fontSize: 36 }}>{t('mode.pop-quiz.whichOdd')}</div>
        ) : null}
        {q.prompt}
      </h1>
      {view.showOptions ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 24,
          }}
        >
          {q.options.map((_, i) => (
            <OptionCard
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed option slots
              key={i}
              index={i}
              text={optionText(i)}
              state={reveal ? (reveal.correctIndex === i ? 'correct' : 'dimmed') : 'normal'}
              {...(reveal ? { count: reveal.counts[i] ?? 0, maxCount } : {})}
            />
          ))}
        </div>
      ) : null}
      {reveal ? (
        <ExplanationNote
          title={reveal.allWrong ? t('mode.pop-quiz.trickyOne') : undefined}
          text={
            <>
              {reveal.reason ? <div>{reveal.reason}</div> : null}
              <div>{reveal.explanation}</div>
            </>
          }
          slideUrl={q.slide ? slideUrl(q.slide) : null}
        />
      ) : null}
    </div>
  )
}
