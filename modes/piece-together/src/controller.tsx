import { type ControllerProps, colors, PhoneStatus, SketchButton } from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PieceCrop } from './crop.tsx'
import type { PuzzlePrivate, PuzzleView } from './logic.ts'

const k = (key: string) => `mode.piece-together.${key}`

export default function PuzzleController(props: ControllerProps<PuzzleView, PuzzlePrivate>) {
  const { t } = useTranslation()
  const { view, priv, phase, send, slideUrl, buzz } = props
  const [selected, setSelected] = useState<number | null>(null)
  const [shake, setShake] = useState(0)
  const bounceAt = priv?.bounce?.at ?? 0
  useEffect(() => {
    if (bounceAt > 0) {
      setShake(bounceAt)
      buzz(120)
      const id = setTimeout(() => setShake(0), 500)
      return () => clearTimeout(id)
    }
  }, [bounceAt, buzz])
  if (!view) return null
  const p = priv && priv.index === view.index ? priv : null
  if (phase !== 'build' || !p) {
    return (
      <PhoneStatus
        kind={view.complete ? 'correct' : 'wait'}
        title={
          phase === 'reveal' ? (view.complete ? t(k('complete')) : t(k('timeUp'))) : t(k('lookUp'))
        }
        detail={p ? t(k('placedByMe'), { count: p.placedByMe }) : undefined}
      />
    )
  }
  const src = slideUrl(view.slide, 'small')
  const open = p.hand.filter((h) => !h.placed && !view.placed.includes(h.crop))
  if (open.length === 0) return <PhoneStatus kind="correct" title={t(k('allPlaced'))} />
  const placed = new Set(view.placed)
  const pieceW = 150
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
      <div style={{ fontSize: 20 }}>{t(k('yourPieces'))}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
        {open.map((h) => (
          <button
            key={h.piece}
            type="button"
            onClick={() => setSelected(selected === h.piece ? null : h.piece)}
            aria-pressed={selected === h.piece}
            style={{
              padding: 4,
              border:
                selected === h.piece
                  ? `4px solid ${colors.defaultAccent}`
                  : `3px solid ${colors.ink}`,
              background: colors.card,
              animation: shake && p.bounce?.piece === h.piece ? 'none' : undefined,
              transform:
                shake && p.bounce?.piece === h.piece ? 'translateX(6px) rotate(3deg)' : undefined,
              transition: 'transform 0.1s',
            }}
          >
            <PieceCrop
              src={src}
              cols={view.cols}
              rows={view.rows}
              cell={h.crop}
              style={{ width: pieceW, height: (pieceW / view.aspect) * (view.cols / view.rows) }}
            />
          </button>
        ))}
      </div>
      <div style={{ fontSize: 20 }}>{t(k('pickCell'))}</div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${view.cols}, 1fr)`, gap: 6 }}>
        {[...Array(view.pieceCount).keys()].map((cell) => (
          <SketchButton
            key={cell}
            seed={`cell${cell}`}
            disabled={selected === null || placed.has(cell)}
            fill={placed.has(cell) ? colors.shadow : undefined}
            onClick={() => {
              if (selected === null) return
              send('place', { piece: selected, cell })
              setSelected(null)
            }}
            style={{ minHeight: 56, fontSize: 22 }}
          >
            {placed.has(cell) ? '✓' : cell + 1}
          </SketchButton>
        ))}
      </div>
    </div>
  )
}
