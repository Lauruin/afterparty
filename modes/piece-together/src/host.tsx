import { Countdown, colors, ExplanationNote, type HostProps } from '@afterparty/theme'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { PieceCrop } from './crop.tsx'
import type { PuzzleView } from './logic.ts'

const k = (key: string) => `mode.piece-together.${key}`

export default function PuzzleHost(props: HostProps<PuzzleView>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, slideUrl, sound, accent } = props
  const placedCount = view?.placed.length ?? 0
  const lastCount = useRef(0)
  useEffect(() => {
    if (placedCount > lastCount.current) sound('tick')
    lastCount.current = placedCount
  }, [placedCount, sound])
  const lastPhase = useRef('')
  useEffect(() => {
    if (phase === lastPhase.current) return
    lastPhase.current = phase
    if (phase === 'reveal') sound(view?.complete ? 'victory' : 'reveal')
  }, [phase, sound, view?.complete])
  if (!view) return null
  const placed = new Set(view.placed)
  const src = slideUrl(view.slide)
  const width = Math.min(1500, 780 * view.aspect)
  const height = width / view.aspect
  const cw = width / view.cols
  const ch = height / view.rows
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        padding: '36px 80px',
        gap: 16,
        alignItems: 'center',
      }}
    >
      <div
        style={{ display: 'flex', justifyContent: 'space-between', fontSize: 32, width: '100%' }}
      >
        <span style={{ color: accent }}>
          {t(k('puzzleOf'), { n: view.index + 1, total: view.total })}
        </span>
        <span>{t(k('progress'), { placed: view.placed.length, total: view.pieceCount })}</span>
        <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
      </div>
      <div
        style={{
          position: 'relative',
          width,
          height,
          border: `3px solid ${colors.ink}`,
          background: colors.card,
        }}
      >
        {[...Array(view.pieceCount).keys()].map((cell) => {
          const x = (cell % view.cols) * cw
          const y = Math.floor(cell / view.cols) * ch
          return placed.has(cell) || phase === 'reveal' ? (
            <PieceCrop
              key={cell}
              src={src}
              cols={view.cols}
              rows={view.rows}
              cell={cell}
              style={{
                position: 'absolute',
                left: x,
                top: y,
                width: cw,
                height: ch,
                opacity: placed.has(cell) ? 1 : 0.35,
                transition: 'opacity 0.4s',
              }}
            />
          ) : (
            <div
              key={cell}
              style={{
                position: 'absolute',
                left: x,
                top: y,
                width: cw,
                height: ch,
                border: `2px dashed ${colors.muted}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: Math.min(cw, ch) * 0.4,
                color: colors.muted,
                background: colors.paper,
              }}
            >
              {cell + 1}
            </div>
          )
        })}
      </div>
      {phase === 'reveal' ? (
        <ExplanationNote
          title={view.complete ? t(k('complete')) : t(k('timeUp'))}
          text={view.explanation ?? ''}
          style={{ width: 1400 }}
        />
      ) : null}
    </div>
  )
}
