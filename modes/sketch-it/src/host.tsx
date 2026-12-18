import {
  addChunk,
  Countdown,
  colors,
  type Drawing,
  DrawingView,
  ExplanationNote,
  type HostProps,
  type PlayerSnap,
  parseAvatar,
  SketchBox,
  StickFigure,
  type StrokeChunk,
  undoStroke,
} from '@afterparty/theme'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SketchView } from './logic.ts'

const k = (key: string) => `mode.sketch-it.${key}`

function player(id: string | null, players: readonly PlayerSnap[]) {
  return players.find((p) => p.id === id)
}

/** The drawing, built from `sketch:*` host messages (strokes never go through the synced state). */
function useLiveDrawing(onHostMessage: HostProps['onHostMessage'], index: number): Drawing {
  const [drawing, setDrawing] = useState<Drawing>([])
  const indexRef = useRef(index)
  indexRef.current = index
  useEffect(
    () =>
      onHostMessage((type, data) => {
        const d = data as { index?: number; chunk?: StrokeChunk; drawing?: Drawing }
        if (d.index !== undefined && d.index !== indexRef.current && type !== 'sketch:clear') return
        if (type === 'sketch:chunk' && d.chunk) {
          const chunk = d.chunk
          setDrawing((cur) => {
            const copy = cur.map((s) => ({ ...s, p: [...s.p] }))
            addChunk(copy, chunk)
            return copy
          })
        } else if (type === 'sketch:undo') {
          setDrawing((cur) => {
            const copy = cur.map((s) => ({ ...s, p: [...s.p] }))
            undoStroke(copy)
            return copy
          })
        } else if (type === 'sketch:clear') setDrawing([])
        else if (type === 'sketch:full' && d.drawing) setDrawing(d.drawing)
      }),
    [onHostMessage],
  )
  return drawing
}

export default function SketchItHost(props: HostProps<SketchView>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, players, slideUrl, sound, accent, onHostMessage } =
    props
  const drawing = useLiveDrawing(onHostMessage, view?.index ?? 0)
  const lastPhase = useRef('')
  const lastSolvers = useRef(0)
  useEffect(() => {
    if (lastPhase.current === phase) return
    lastPhase.current = phase
    if (phase === 'draw') sound('whoosh')
    if (phase === 'reveal') sound('reveal')
  }, [phase, sound])
  const solvers = view?.solvers.length ?? 0
  useEffect(() => {
    if (solvers > lastSolvers.current) sound('correct')
    lastSolvers.current = solvers
  }, [solvers, sound])
  if (!view) return null
  const drawer = player(view.drawer, players)
  const name = drawer?.name ?? '?'

  return (
    <div
      style={{
        display: 'flex',
        height: '100%',
        padding: '40px 64px',
        gap: 40,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ flex: '0 0 900px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <SketchBox seed="canvas" shadow style={{ padding: 8, background: colors.card }}>
          <DrawingView drawing={drawing} title={t(k('drawingBy'), { name })} />
        </SketchBox>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 32, color: accent }}>
            {t(k('turnOf'), { n: view.index + 1, total: view.total })}
          </span>
          {phase !== 'reveal' ? (
            <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
          ) : null}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {drawer ? (
            <StickFigure
              avatar={parseAvatar(drawer.avatar)}
              pose="write"
              size={120}
              boil
              face={props.faceUrl?.(drawer) ?? null}
            />
          ) : null}
          <div style={{ fontSize: 44 }}>
            {phase === 'pick'
              ? t(k('choosing'), { name })
              : phase === 'reveal'
                ? t(k('drewIt'), { name })
                : t(k('drawingBy'), { name })}
          </div>
        </div>
        {phase === 'draw' && view.hint ? (
          <div style={{ fontSize: 64, letterSpacing: 4 }}>{view.hint}</div>
        ) : null}
        {phase === 'draw' ? <div style={{ fontSize: 30 }}>{t(k('guessOnPhone'))}</div> : null}
        {view.solvers.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {view.solvers.map((id) => (
              <SketchBox key={id} seed={`sv-${id}`} style={{ padding: '6px 14px' }}>
                <span style={{ fontSize: 28 }}>✓ {player(id, players)?.name ?? '?'}</span>
              </SketchBox>
            ))}
          </div>
        ) : null}
        {phase === 'reveal' && view.reveal ? (
          <>
            <div style={{ fontSize: 34 }}>{t(k('itWas'))}</div>
            <h1 style={{ fontSize: 88, margin: 0, color: accent }}>{view.reveal.word}</h1>
            <ExplanationNote
              text={view.reveal.explanation}
              slideUrl={slideUrl(view.reveal.slide)}
            />
          </>
        ) : null}
      </div>
    </div>
  )
}
