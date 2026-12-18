import {
  AnswerPad,
  type ControllerProps,
  colors,
  PhoneStatus,
  SketchButton,
} from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import type { ForkPrivate, ForkView } from './logic.ts'

const k = (key: string) => `mode.fork-in-the-road.${key}`

export default function ForkController(props: ControllerProps<ForkView, ForkPrivate>) {
  const { t } = useTranslation()
  const { view, priv, phase, send, buzz } = props
  if (!view) return null
  const p = priv && priv.fork === view.fork ? priv : null
  const ghostBanner =
    p && !p.alive ? (
      <PhoneStatus
        kind="wait"
        title={t(k('youAreGhost'))}
        detail={t(k('ghostStreak'), { n: p.ghostStreak })}
      />
    ) : null

  if (phase === 'risk') {
    if (!p || p.riskDecided || !p.alive)
      return ghostBanner ?? <PhoneStatus kind="wait" title={t(k('waitRisk'))} />
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%' }}>
        <PhoneStatus
          kind="wait"
          title={`⚡ ${t(k('shortcutQuestion'))}`}
          detail={t(k('shortcutHint'))}
        />
        <SketchButton
          seed="yes"
          size="big"
          fill={colors.highlight}
          onClick={() => {
            buzz()
            send('risk', { take: true })
          }}
        >
          {t(k('yes'))}
        </SketchButton>
        <SketchButton seed="no" size="big" onClick={() => send('risk', { take: false })}>
          {t(k('no'))}
        </SketchButton>
      </div>
    )
  }
  if (phase === 'approach') {
    return (
      <>
        {ghostBanner}
        <PhoneStatus
          kind="wait"
          title={p?.shortcut ? `⚡ ${t(k('yourShortcut'))}` : t(k('lookUp'))}
        />
      </>
    )
  }
  if (phase === 'choose') {
    const sq = p?.shortcutQuestion ?? null
    const q = sq ?? view.question
    if (!q) return null
    const labels =
      q.kind === 'truefalse' ? [t(k('true')), t(k('false'))] : sq ? sq.options : undefined
    const chosen = p?.choice ?? null
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', flex: 1 }}>
        {ghostBanner}
        {sq ? (
          <div
            style={{
              fontSize: 24,
              padding: 8,
              border: `2px solid ${colors.ink}`,
              background: colors.note,
            }}
          >
            ⚡ {sq.prompt}
          </div>
        ) : null}
        {chosen !== null ? <PhoneStatus kind="locked" title={t(k('locked'))} /> : null}
        <AnswerPad
          count={q.options.length}
          labels={labels}
          chosen={chosen}
          disabled={chosen !== null}
          onChoose={(choice) => {
            buzz()
            send('answer', { choice })
          }}
        />
      </div>
    )
  }
  if ((phase === 'collapse' || phase === 'reveal') && p?.result) {
    const r = p.result
    const title = r.revived
      ? t(k('revived'))
      : r.correct
        ? t(k('correct'))
        : r.fell
          ? t(k('fell'))
          : t(k('stillGhost'))
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
        <PhoneStatus
          kind={r.correct ? 'correct' : 'wrong'}
          title={title}
          detail={r.points > 0 ? t(k('points'), { points: r.points }) : undefined}
        />
        {r.correctText ? (
          <PhoneStatus
            kind="wait"
            title={t(k('shortcutAnswer'), { answer: r.correctText })}
            detail={r.explanation ?? undefined}
          />
        ) : null}
      </div>
    )
  }
  if (phase === 'finish') {
    return (
      <PhoneStatus
        kind={p && p.survivorBonus > 0 ? 'correct' : 'wait'}
        title={
          p && p.survivorBonus > 0
            ? t(k('survivorBonus'), { points: p.survivorBonus })
            : t(k('finished'))
        }
      />
    )
  }
  return ghostBanner ?? <PhoneStatus kind="wait" title={t(k('lookUp'))} />
}
