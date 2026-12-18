import { type ControllerProps, colors, PhoneStatus, SketchButton } from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { OrderPrivate, OrderView } from './logic.ts'

const k = (key: string) => `mode.put-in-order.${key}`

export default function OrderController(props: ControllerProps<OrderView, OrderPrivate>) {
  const { t } = useTranslation()
  const { view, priv, phase, send, buzz } = props
  const [order, setOrder] = useState<number[]>([])
  const index = view?.index ?? -1
  // A new sequence (or a reconnect) starts from what the server knows.
  const serverOrder = priv && priv.index === index ? priv.order : null
  const [seenIndex, setSeenIndex] = useState(-1)
  useEffect(() => {
    if (seenIndex === index) return
    setSeenIndex(index)
    setOrder(serverOrder ?? [])
  }, [index, seenIndex, serverOrder])
  if (!view) return null
  const p = priv && priv.index === index ? priv : null

  const update = (next: number[], submit = false) => {
    setOrder(next)
    send('order', { order: next, submit })
  }

  if (phase === 'read') return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
  if (phase === 'order') {
    if (p?.submitted) return <PhoneStatus kind="locked" title={t(k('submittedMe'))} />
    const complete = order.length === view.cards.length
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
        <div style={{ fontSize: 20 }}>{t(k('tapInOrder'))}</div>
        {view.cards.map((text, i) => {
          const pos = order.indexOf(i)
          return (
            <SketchButton
              // biome-ignore lint/suspicious/noArrayIndexKey: cards are fixed for the item
              key={i}
              seed={`oc${i}`}
              fill={pos >= 0 ? colors.selected : undefined}
              disabled={pos >= 0}
              onClick={() => {
                buzz(15)
                update([...order, i])
              }}
              style={{ textAlign: 'left', fontSize: 19, width: '100%' }}
            >
              <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <b style={{ minWidth: 28, fontSize: 24 }}>{pos >= 0 ? pos + 1 : '·'}</b>
                {text}
              </span>
            </SketchButton>
          )
        })}
        <div style={{ display: 'flex', gap: 8 }}>
          <SketchButton
            seed="undo"
            disabled={order.length === 0}
            onClick={() => update(order.slice(0, -1))}
            style={{ flex: 1 }}
          >
            {t(k('undo'))}
          </SketchButton>
          <SketchButton
            seed="reset"
            disabled={order.length === 0}
            onClick={() => update([])}
            style={{ flex: 1 }}
          >
            {t(k('reset'))}
          </SketchButton>
        </div>
        <SketchButton
          seed="submit"
          size="big"
          fill={colors.correct}
          disabled={!complete}
          onClick={() => update(order, true)}
        >
          {t(k('submit'))}
        </SketchButton>
      </div>
    )
  }
  if (phase === 'reveal' && p?.result) {
    const r = p.result
    return (
      <PhoneStatus
        kind={r.perfect ? 'correct' : r.fraction > 0 ? 'locked' : 'wrong'}
        title={
          r.perfect ? t(k('perfect')) : t(k('almost'), { percent: Math.round(r.fraction * 100) })
        }
        detail={t(k('points'), { points: r.points })}
      />
    )
  }
  return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
}
