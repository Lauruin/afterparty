import { useRef } from 'react'
import { usePaintBuffer } from './use-paint-buffer.ts'

export type TileBackground = 'checker' | 'paper' | 'dark'

/**
 * A sprite buffer shown crisp at an integer scale on a checkerboard, paper or dark tile, with an
 * optional player-colour ellipse on the ground under it.
 */
export function PixelView({
  data,
  size,
  scale,
  background,
  ring,
  pad = 0,
  label,
}: {
  data: Uint8ClampedArray | undefined
  size: number
  scale: number
  background: TileBackground
  /** Colour of the ground ellipse, or none. */
  ring?: string | null
  pad?: number
  label?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  usePaintBuffer(ref, data, size)
  const px = size * scale
  const ringHeight = Math.max(4, Math.round(px * 0.16))
  return (
    <span
      className={`sp-tile sp-tile--${background}`}
      style={{ padding: pad }}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {ring ? (
        <span
          className="sp-ring"
          style={{
            background: ring,
            width: Math.round(px * 0.8),
            height: ringHeight,
            bottom: Math.max(0, pad - Math.round(ringHeight / 2)),
          }}
        />
      ) : null}
      <canvas
        ref={ref}
        width={size}
        height={size}
        className="sp-pixels"
        style={{ width: px, height: px }}
      />
    </span>
  )
}
