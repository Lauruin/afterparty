import { type PointerEvent, useRef } from 'react'
import { fitScale, useBoxSize } from './use-box-size.ts'
import { usePaintBuffer } from './use-paint-buffer.ts'

type Pt = readonly [number, number]

/**
 * The main drawing surface. The canvas holds one canvas pixel per sprite pixel and is scaled up
 * by an integer factor with `image-rendering: pixelated` (crisp, no rough.js). Pointer events
 * with pointer capture cover mouse, touch and pen; the parent turns points into strokes.
 */
export function PixelCanvas({
  data,
  size,
  grid,
  label,
  onBegin,
  onMove,
  onEnd,
}: {
  /** Buffer to show (the frame, optionally composited with the onion skin). */
  data: Uint8ClampedArray | undefined
  size: number
  grid: boolean
  label: string
  onBegin: (x: number, y: number, secondary: boolean) => void
  onMove: (x: number, y: number) => void
  onEnd: () => void
}) {
  const areaRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const active = useRef<number | null>(null)
  const box = useBoxSize(areaRef)
  const scale = fitScale(box, size)
  usePaintBuffer(canvasRef, data, size)

  const toPixel = (clientX: number, clientY: number): Pt => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return [0, 0]
    const clamp = (v: number) => Math.min(size - 1, Math.max(0, Math.floor(v)))
    return [
      clamp(((clientX - rect.left) / rect.width) * size),
      clamp(((clientY - rect.top) / rect.height) * size),
    ]
  }

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (active.current !== null) return
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    active.current = e.pointerId
    const [x, y] = toPixel(e.clientX, e.clientY)
    onBegin(x, y, e.button === 2)
  }
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (active.current !== e.pointerId) return
    // Coalesced events keep fast strokes gap-free; the line tool fills the rest in between.
    const native = e.nativeEvent
    const events = native.getCoalescedEvents?.() ?? []
    for (const ev of events.length > 0 ? events : [native]) {
      const [x, y] = toPixel(ev.clientX, ev.clientY)
      onMove(x, y)
    }
  }
  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    if (active.current !== e.pointerId) return
    active.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId)
    onEnd()
  }

  const px = size * scale
  return (
    <div className="sp-canvas-area" ref={areaRef}>
      <div
        className="sp-checker sp-stage"
        style={{ width: px, height: px }}
        data-scale={scale}
        data-testid="sprite-canvas"
      >
        <canvas
          ref={canvasRef}
          width={size}
          height={size}
          className="sp-pixels sp-draw"
          style={{ width: px, height: px }}
          aria-label={label}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onContextMenu={(e) => e.preventDefault()}
        />
        {grid && scale >= 4 ? (
          <div
            className="sp-grid"
            style={{ backgroundSize: `${scale}px ${scale}px` }}
            aria-hidden="true"
          />
        ) : null}
      </div>
      <span className="sp-zoom">
        {size}×{size} · {scale}×
      </span>
    </div>
  )
}
