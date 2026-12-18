import type { SpritePack } from '@afterparty/sprites'
import { useEffect, useState } from 'react'
import { colors } from '../tokens.ts'
import { GHOST_RING, SPRITE_LAYOUT, selectSpriteFrame } from './sprite-logic.ts'

/**
 * A player's character drawn from the active sprite pack: the current frame as a pixelated
 * image with the player colour as a ground ellipse underneath. Timer only runs when the
 * animation has several frames, the pose is not a fixed one and motion is allowed.
 */
export function SpriteFigure({
  pack,
  color,
  pose = 'idle',
  size = 80,
  ghost = false,
  name,
  reduced = false,
}: {
  pack: SpritePack
  color: string
  pose?: string
  size?: number
  ghost?: boolean
  name?: string
  /** prefers-reduced-motion: stays on frame 0. */
  reduced?: boolean
}) {
  const [tick, setTick] = useState(0)
  const sel = selectSpriteFrame(pack, pose, tick, !reduced)
  const run = sel.animated && !reduced
  const { fps } = pack
  useEffect(() => {
    if (!run) return
    const id = setInterval(() => setTick((t) => (t + 1) % 100_000), 1000 / fps)
    return () => clearInterval(id)
  }, [run, fps])

  const L = SPRITE_LAYOUT
  const side = size * L.spriteScale
  return (
    <span
      role="img"
      aria-label={name ?? 'player'}
      style={{
        display: 'inline-block',
        position: 'relative',
        width: size,
        height: size,
        flex: 'none',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 1 1"
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0 }}
      >
        <ellipse
          cx={0.5}
          cy={L.ringCy}
          rx={L.ringRx}
          ry={L.ringRy}
          fill={ghost ? GHOST_RING : color}
          stroke={colors.ink}
          strokeWidth={Math.max(1, size / 48)}
          vectorEffect="non-scaling-stroke"
          opacity={ghost ? 0.4 : 1}
        />
      </svg>
      <img
        src={sel.src}
        alt=""
        aria-hidden="true"
        draggable={false}
        width={side}
        height={side}
        style={{
          position: 'absolute',
          left: (size - side) / 2,
          top: 0,
          width: side,
          height: side,
          objectFit: 'contain',
          imageRendering: 'pixelated',
          opacity: ghost ? 0.4 : 1,
          filter: ghost ? 'grayscale(1)' : undefined,
        }}
      />
    </span>
  )
}
