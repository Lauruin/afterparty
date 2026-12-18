import { AnswerPad, type ControllerProps, colors, PhoneStatus } from '@afterparty/theme'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type BossPrivate, type BossView, markerAt } from './logic.ts'

const k = (key: string) => `mode.boss-battle.${key}`

function QteBar({
  qte,
  serverNow,
  tapped,
  onTap,
}: {
  qte: NonNullable<BossPrivate['qte']>
  serverNow: () => number
  tapped: number | null
  onTap: () => void
}) {
  const { t } = useTranslation()
  const [pos, setPos] = useState(0)
  const frozen = useRef<number | null>(null)
  useEffect(() => {
    let raf = 0
    const loop = () => {
      if (frozen.current === null) setPos(markerAt(serverNow() - qte.startAt, qte.periodMs))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [qte, serverNow])
  const pct = (v: number) => `${v * 100}%`
  return (
    <button
      type="button"
      onPointerDown={() => {
        if (tapped !== null || frozen.current !== null) return
        frozen.current = pos
        onTap()
      }}
      style={{
        width: '100%',
        flex: 1,
        minHeight: 260,
        border: `3px solid ${colors.ink}`,
        background: colors.card,
        position: 'relative',
        touchAction: 'manipulation',
        cursor: 'pointer',
      }}
      aria-label={t(k('tapNow'))}
    >
      <div style={{ position: 'absolute', left: 12, right: 12, top: '42%', height: 56 }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: colors.paperDeep,
            border: `2px solid ${colors.ink}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: pct(qte.yellow[0]),
            width: pct(qte.yellow[1] - qte.yellow[0]),
            background: colors.highlight,
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: pct(qte.green[0]),
            width: pct(qte.green[1] - qte.green[0]),
            background: colors.correct,
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: -14,
            bottom: -14,
            width: 8,
            marginLeft: -4,
            left: pct(frozen.current ?? pos),
            background: colors.ink,
          }}
        />
      </div>
      <div style={{ position: 'absolute', top: 16, left: 0, right: 0, fontSize: 40 }}>
        {t(k('tapNow'))}
      </div>
      <div style={{ position: 'absolute', bottom: 16, left: 0, right: 0, fontSize: 20 }}>
        {t(k('tapHint'))}
      </div>
    </button>
  )
}

export default function BossController(props: ControllerProps<BossView, BossPrivate>) {
  const { t } = useTranslation()
  const { view, priv, phase, send, buzz, serverNow } = props
  if (!view?.question) return null
  const q = view.question
  const p = priv && priv.index === view.index ? priv : null
  const hearts = p?.hearts ?? 3
  const heartRow = (
    <div
      style={{ fontSize: 28, color: colors.wrong }}
      role="img"
      aria-label={`${t(k('hearts'))}: ${hearts}`}
    >
      {'♥'.repeat(Math.max(0, hearts))}
      <span style={{ color: colors.ghost }}>{'♥'.repeat(Math.max(0, 3 - hearts))}</span>
    </div>
  )
  const downed = hearts <= 0 ? <PhoneStatus kind="wait" title={t(k('downed'))} /> : null

  if (phase === 'answer') {
    const labels = q.kind === 'truefalse' ? [t(k('true')), t(k('false'))] : undefined
    const chosen = p?.choice ?? null
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          width: '100%',
          flex: 1,
          alignItems: 'center',
        }}
      >
        {heartRow}
        {downed}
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
  if (phase === 'qte') {
    if (p?.qte) {
      if (p.tapped !== null)
        return <PhoneStatus kind="correct" title={t(k('tapped'), { mult: p.tapped })} />
      return (
        <QteBar
          qte={p.qte}
          serverNow={serverNow}
          tapped={p.tapped}
          onTap={() => {
            buzz(50)
            send('tap', {})
          }}
        />
      )
    }
    return <PhoneStatus kind="wait" title={t(k('waitQte'))} />
  }
  if (phase === 'resolve' && p?.result) {
    const r = p.result
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          width: '100%',
          alignItems: 'center',
        }}
      >
        {heartRow}
        <PhoneStatus
          kind={r.correct ? 'correct' : 'wrong'}
          title={
            r.correct
              ? t(k('correct'), { damage: r.damage })
              : hearts <= 0
                ? t(k('wrongDowned'))
                : t(k('wrong'))
          }
        />
      </div>
    )
  }
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        width: '100%',
        alignItems: 'center',
      }}
    >
      {heartRow}
      {downed}
      <PhoneStatus
        kind="wait"
        title={
          phase === 'outro' ? (view.defeated ? t(k('victory')) : t(k('escaped'))) : t(k('lookUp'))
        }
      />
    </div>
  )
}
