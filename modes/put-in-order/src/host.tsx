import {
  Countdown,
  colors,
  ExplanationNote,
  type HostProps,
  labelBacking,
  SketchBox,
  useReadAloud,
} from '@afterparty/theme'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { OrderView } from './logic.ts'

const k = (key: string) => `mode.put-in-order.${key}`

export default function OrderHost(props: HostProps<OrderView>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, slideUrl, sound, accent, players } = props
  useReadAloud(props.speak, view?.prompt)
  const last = useRef('')
  useEffect(() => {
    if (last.current === phase) return
    last.current = phase
    if (phase === 'reveal') sound('reveal')
    if (phase === 'order') sound('whoosh')
  }, [phase, sound])
  if (!view) return null
  const reveal = view.reveal
  const cards = view.cards.map((text, i) => ({ text, i, rank: reveal?.rank[i] ?? i }))
  const shown = reveal ? [...cards].sort((a, b) => a.rank - b.rank) : cards
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        padding: '40px 80px',
        gap: 20,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 32 }}>
        <span style={{ color: accent }}>
          {t(k('taskOf'), { n: view.index + 1, total: view.total })}
        </span>
        {phase === 'order' ? (
          <span>
            {t(k('submitted'), {
              count: view.submitted,
              total: players.filter((p) => p.connected).length,
            })}
          </span>
        ) : null}
        <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
      </div>
      {reveal ? null : <h1 style={{ fontSize: 52, textAlign: 'center' }}>{view.prompt}</h1>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: reveal ? 8 : 14 }}>
        {shown.map((c, pos) => (
          <SketchBox
            key={c.i}
            seed={`card${c.i}`}
            shadow
            fill={reveal ? colors.correct : undefined}
            tilt={reveal ? 0 : ((c.i % 3) - 1) * 0.6}
            style={{
              padding: reveal ? '6px 24px' : '12px 24px',
              background: colors.card,
              marginLeft: reveal ? 0 : (c.i % 2) * 60,
              transition: 'margin 0.6s',
            }}
          >
            <div style={{ display: 'flex', gap: 20, alignItems: 'center', fontSize: 38 }}>
              {reveal ? (
                <span
                  style={{
                    background: labelBacking,
                    padding: '0 12px',
                    border: `2px solid ${colors.ink}`,
                    borderRadius: '50%',
                  }}
                >
                  {pos + 1}
                </span>
              ) : null}
              <span
                style={{
                  background: reveal ? labelBacking : undefined,
                  padding: reveal ? '0 8px' : undefined,
                }}
              >
                {c.text}
              </span>
            </div>
          </SketchBox>
        ))}
      </div>
      {reveal ? (
        <ExplanationNote
          title={t(k('perfectCount'), { count: reveal.perfect, total: reveal.players })}
          text={reveal.explanation}
          slideUrl={view.slide ? slideUrl(view.slide) : null}
        />
      ) : null}
    </div>
  )
}
