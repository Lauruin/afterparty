import {
  AnswerPad,
  type ControllerProps,
  colors,
  PhoneStatus,
  PowerUpChip,
  rankPlayers,
  SketchButton,
} from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PopQuizPrivate, PopQuizView } from './logic.ts'

const LEVELS = [1, 2, 3] as const

/** All-in (T6.3): the concept and three big 1×/2×/3× buttons; the pick may change until time is up. */
function WagerPad({
  concept,
  picked,
  onPick,
}: {
  concept: string
  picked: number | null
  onPick: (level: 1 | 2 | 3) => void
}) {
  const { t } = useTranslation()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
      <div style={{ textAlign: 'center' }}>
        <div className="ap-eyebrow" style={{ fontSize: 20 }}>
          {t('mode.pop-quiz.allIn')} · {t('mode.pop-quiz.nextTopic')}
        </div>
        <div style={{ fontSize: 30, lineHeight: 1.1 }}>{concept || '?'}</div>
        <div style={{ fontSize: 22, marginTop: 6 }}>{t('mode.pop-quiz.pickConfidence')}</div>
      </div>
      {LEVELS.map((level) => (
        <SketchButton
          key={level}
          seed={`wager${level}`}
          fill={picked === level ? colors.note : undefined}
          fillStyle="solid"
          aria-pressed={picked === level}
          onClick={() => onPick(level)}
          style={{ width: '100%', minHeight: 72 }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%' }}>
            <b style={{ fontSize: 34, minWidth: 56 }}>{level}×</b>
            <span style={{ flex: 1, textAlign: 'left', fontSize: 22 }}>
              {t(`mode.pop-quiz.level${level}`)}
            </span>
            <span style={{ fontSize: 18, color: colors.muted }}>
              {level === 1
                ? t('mode.pop-quiz.noRisk')
                : t('mode.pop-quiz.risk', { points: (level - 1) * 500 })}
            </span>
            {picked === level ? <span aria-hidden="true">✓</span> : null}
          </span>
        </SketchButton>
      ))}
      {picked !== null ? (
        <div className="ap-hint" style={{ fontSize: 18, textAlign: 'center' }}>
          {t('mode.pop-quiz.pickedMine', { n: picked })}
        </div>
      ) : null}
    </div>
  )
}

export default function PopQuizController(props: ControllerProps<PopQuizView, PopQuizPrivate>) {
  const { t } = useTranslation()
  const { view, priv, phase, send, me, players, buzz } = props
  const [pending, setPending] = useState<{ index: number; choice: number } | null>(null)
  const [wager, setWager] = useState<{ index: number; level: number } | null>(null)
  const index = view?.index ?? -1
  useEffect(() => {
    if (pending && pending.index !== index) setPending(null)
  }, [index, pending])

  const mine = priv && priv.index === index ? priv : null
  const chip = mine?.powerUp ? (
    <PowerUpChip
      id={mine.powerUp.id}
      label={t(`powerUp.${mine.powerUp.id}.name`)}
      used={mine.powerUp.used}
      usedLabel={t('powerUp.used')}
    />
  ) : null

  if (phase === 'wager' && view?.allIn) {
    const picked = mine?.confidence ?? (wager?.index === index ? wager.level : null)
    return (
      <>
        {chip}
        <WagerPad
          concept={view.allIn.concept}
          picked={picked}
          onPick={(level) => {
            setWager({ index, level })
            buzz(20)
            send('confidence', { level })
          }}
        />
      </>
    )
  }
  if (!view?.question) return null
  const q = view.question
  const chosen =
    mine && mine.choice !== null ? mine.choice : pending?.index === index ? pending.choice : null

  if (phase === 'question') {
    return (
      <>
        {chip}
        <PhoneStatus kind="wait" title={t('mode.pop-quiz.lookUp')} />
      </>
    )
  }
  if (phase === 'answer') {
    const labels =
      q.kind === 'truefalse'
        ? [t('mode.pop-quiz.true'), t('mode.pop-quiz.false')]
        : view.phoneText
          ? q.options
          : undefined
    const hidden = mine?.removed ?? []
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%', flex: 1 }}>
        {chip}
        {chosen !== null ? <PhoneStatus kind="locked" title={t('mode.pop-quiz.locked')} /> : null}
        <AnswerPad
          count={q.options.length}
          labels={labels}
          chosen={chosen}
          hidden={hidden}
          disabled={chosen !== null}
          onChoose={(choice) => {
            if (chosen !== null) return
            setPending({ index, choice })
            buzz(30)
            send('answer', { choice })
          }}
        />
      </div>
    )
  }
  if (phase === 'reveal' && mine?.result) {
    const r = mine.result
    const fired =
      r.powerUp === 'double'
        ? t('mode.pop-quiz.firedDouble')
        : r.powerUp === 'shield'
          ? t('mode.pop-quiz.firedShield')
          : null
    const pts =
      r.points > 0
        ? t('mode.pop-quiz.points', { points: r.points })
        : r.points < 0
          ? t('mode.pop-quiz.lost', { points: -r.points })
          : null
    const detail =
      pts || fired ? (
        <>
          {pts}
          {fired ? <div>{fired}</div> : null}
        </>
      ) : undefined
    if (chosen === null)
      return <PhoneStatus kind="wrong" title={t('mode.pop-quiz.noAnswer')} detail={detail} />
    return (
      <PhoneStatus
        kind={r.correct ? 'correct' : 'wrong'}
        title={t(r.correct ? 'mode.pop-quiz.correct' : 'mode.pop-quiz.wrong')}
        detail={detail}
      />
    )
  }
  const rank = rankPlayers(players).find((r) => r.player.id === me.id)?.rank
  return (
    <PhoneStatus
      kind="wait"
      title={rank ? t('mode.pop-quiz.yourRank', { rank }) : t('mode.pop-quiz.lookUp')}
    />
  )
}
