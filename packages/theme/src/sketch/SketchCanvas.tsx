import { type ReactNode, useEffect, useRef, useState } from 'react'
import { SketchButton } from '../components/SketchButton.tsx'
import { colors } from '../tokens.ts'
import { DrawingView, sketchInk } from './DrawingView.tsx'
import { canvasPoint, farEnough, ownsStroke, startsStroke } from './input.ts'
import {
  addChunk,
  CANVAS_UNITS,
  type Drawing,
  MAX_CHUNK_POINTS,
  MAX_DRAWING_POINTS,
  pointCount,
  SKETCH_COLORS,
  SKETCH_WIDTHS,
  type StrokeChunk,
  undoStroke,
} from './strokes.ts'

/** Chunks are flushed at most this often while drawing (≤ 20 messages/s, game-modes.md). */
const FLUSH_MS = 60

function cloneDrawing(d: Drawing): Drawing {
  return d.map((s) => ({ ...s, p: [...s.p] }))
}

export interface SketchCanvasLabels {
  undo: string
  clear: string
  color: (i: number) => string
  width: (i: number) => string
}

/**
 * Freehand drawing input (sketch-it phone, drawn avatars): pointer strokes on a square canvas,
 * 3 colours, 3 widths, undo, clear. Works with touch, pen and mouse/trackpad on any screen size.
 * Calls `onChunk` with small stroke chunks while drawing. The local drawing is shown
 * immediately; the caller decides where chunks go.
 *
 * `guide` is a faint overlay (e.g. a face circle) that is not part of the drawing;
 * `maxPoints` stops accepting points once the drawing is that big.
 */
export function SketchCanvas({
  onChunk,
  onUndo,
  onClear,
  labels,
  disabled = false,
  initial = [],
  guide = null,
  maxPoints = MAX_DRAWING_POINTS,
}: {
  onChunk: (c: StrokeChunk) => void
  onUndo: () => void
  onClear: () => void
  labels: SketchCanvasLabels
  disabled?: boolean
  initial?: Drawing
  guide?: ReactNode
  maxPoints?: number
}) {
  const [drawing, setDrawing] = useState<Drawing>(() => cloneDrawing(initial))
  // Mirror of `drawing`, updated synchronously so fast pointer events see every earlier point.
  const current = useRef<Drawing>(drawing)
  const [color, setColor] = useState(0)
  const [width, setWidth] = useState(1)
  const ref = useRef<HTMLDivElement>(null)
  const active = useRef<{
    id: number
    /** The pointer drawing this stroke; events of other pointers are ignored. */
    pointerId: number
    pending: number[]
    last: [number, number] | null
    timer: ReturnType<typeof setTimeout> | null
  } | null>(null)
  const nextId = useRef(initial.reduce((m, s) => Math.max(m, s.id + 1), 1))

  const update = (change: (d: Drawing) => void) => {
    const copy = cloneDrawing(current.current)
    change(copy)
    current.current = copy
    setDrawing(copy)
  }
  const flush = () => {
    const a = active.current
    if (!a || a.pending.length === 0) return
    const chunk: StrokeChunk = { id: a.id, c: color, w: width, p: a.pending }
    a.pending = []
    onChunk(chunk)
  }
  const endStroke = (e: { pointerId: number }) => {
    if (!ownsStroke(active.current, e.pointerId)) return
    flush()
    if (active.current?.timer) clearTimeout(active.current.timer)
    active.current = null
  }
  useEffect(
    () => () => {
      if (active.current?.timer) clearTimeout(active.current.timer)
    },
    [],
  )

  const addPoint = (pt: [number, number]) => {
    const a = active.current
    if (!a || !farEnough(a.last, pt) || pointCount(current.current) >= maxPoints) return
    let accepted = false
    update((d) => {
      accepted = addChunk(d, { id: a.id, c: color, w: width, p: pt })
    })
    if (!accepted) return
    a.last = pt
    a.pending.push(pt[0], pt[1])
    if (a.pending.length >= MAX_CHUNK_POINTS * 2) flush()
    else if (!a.timer)
      a.timer = setTimeout(() => {
        if (active.current) active.current.timer = null
        flush()
      }, FLUSH_MS)
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        width: '100%',
        // On a wide, short window (laptop) keep canvas and buttons on one screen; phones keep full width.
        maxWidth: 'max(340px, min(100%, calc(100dvh - 400px)))',
        marginInline: 'auto',
      }}
    >
      <div
        ref={ref}
        style={{
          position: 'relative',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          cursor: disabled ? 'default' : 'crosshair',
          border: `3px solid ${colors.ink}`,
          borderRadius: 8,
          overflow: 'hidden',
          opacity: disabled ? 0.5 : 1,
        }}
        onPointerDown={(e) => {
          if (disabled || active.current || !startsStroke(e)) return
          const r = ref.current?.getBoundingClientRect()
          const pt = r ? canvasPoint(r, e.clientX, e.clientY) : null
          if (!pt) return
          e.preventDefault()
          // Capture on the canvas itself (not the clicked path, which may be re-rendered), so the
          // stroke continues and ends properly when the mouse leaves the canvas or the window.
          e.currentTarget.setPointerCapture?.(e.pointerId)
          active.current = {
            id: nextId.current++,
            pointerId: e.pointerId,
            pending: [],
            last: null,
            timer: null,
          }
          addPoint(pt)
        }}
        onPointerMove={(e) => {
          if (!ownsStroke(active.current, e.pointerId)) return
          const r = ref.current?.getBoundingClientRect()
          const pt = r ? canvasPoint(r, e.clientX, e.clientY) : null
          if (pt) addPoint(pt)
        }}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
        onLostPointerCapture={endStroke}
      >
        <DrawingView drawing={drawing} />
        {guide ? (
          <svg
            viewBox={`0 0 ${CANVAS_UNITS} ${CANVAS_UNITS}`}
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              opacity: 0.3,
            }}
          >
            {guide}
          </svg>
        ) : null}
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        {SKETCH_COLORS.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-label={labels.color(i)}
            aria-pressed={color === i}
            onClick={() => setColor(i)}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              background: sketchInk(i),
              border: color === i ? `4px solid ${colors.highlight}` : `2px solid ${colors.line}`,
              cursor: 'pointer',
            }}
          />
        ))}
        {SKETCH_WIDTHS.map((w, i) => (
          <button
            key={w}
            type="button"
            aria-label={labels.width(i)}
            aria-pressed={width === i}
            onClick={() => setWidth(i)}
            style={{
              width: 48,
              height: 48,
              borderRadius: 8,
              background: width === i ? colors.note : colors.card,
              border: `2px solid ${colors.ink}`,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              style={{
                width: 6 + i * 8,
                height: 6 + i * 8,
                borderRadius: '50%',
                background: sketchInk(color),
              }}
            />
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <SketchButton
          seed="sk-undo"
          disabled={disabled || drawing.length === 0}
          onClick={() => {
            update(undoStroke)
            onUndo()
          }}
          style={{ flex: 1 }}
        >
          ↶ {labels.undo}
        </SketchButton>
        <SketchButton
          seed="sk-clear"
          disabled={disabled || drawing.length === 0}
          onClick={() => {
            update((d) => d.splice(0))
            onClear()
          }}
          style={{ flex: 1 }}
        >
          🗑 {labels.clear}
        </SketchButton>
      </div>
    </div>
  )
}
