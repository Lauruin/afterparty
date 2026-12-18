import { useEffect, useId, useMemo, useState } from 'react'
import { SketchSvg } from '../components/SketchSvg.tsx'
import type { DrawnKind } from '../sketch/strokes.ts'
import { useActiveSpritePack } from '../sprites/active-pack.ts'
import { SpriteFigure } from '../sprites/SpriteFigure.tsx'
import { useTheme } from '../themes/active-theme.ts'
import { colors } from '../tokens.ts'
import { bodyMotion, motionTransform } from './body-motion.ts'
import { figurePaths } from './draw.ts'
import { type Avatar, POSES, type PoseName, solvePose } from './skeleton.ts'

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () =>
      typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

/** Frame counter at `fps` (stays 0 when `animate` is false). */
function useFrame(fps: number, animate: boolean): number {
  const [frame, setFrame] = useState(0)
  useEffect(() => {
    if (!animate) return
    const id = setInterval(() => setFrame((f) => (f + 1) % 1000), 1000 / fps)
    return () => clearInterval(id)
  }, [fps, animate])
  return frame
}

/** A player's drawn avatar (D63, D67): the SVG URL and whether it is a face or the whole body. */
export interface DrawnAvatar {
  url: string
  kind: DrawnKind
}

const BODY_FPS = 15

/** SVG stick figure. `walk` alternates walk1/walk2; `boil` redraws at 8 fps. */
export function StickFigure({
  avatar,
  pose = 'idle',
  size = 80,
  ghost = false,
  boil = false,
  name,
  face = null,
}: {
  avatar: Avatar
  pose?: PoseName | 'walk'
  size?: number
  ghost?: boolean
  boil?: boolean
  name?: string
  /**
   * Drawn avatar: a `face` replaces head and accessory (drawn in a bigger circle), a `body`
   * replaces the whole figure and bobs/tilts/jumps per pose instead of changing limbs.
   */
  face?: DrawnAvatar | null
}) {
  const isBody = face?.kind === 'body'
  const reduced = usePrefersReducedMotion()
  const sprite = useActiveSpritePack()
  const useSprite = sprite !== null && !face
  // Crisp themes draw even strokes: no line boil (T7.17).
  const theme = useTheme()
  const boils = boil && theme.motion.boil
  const animate = boils || pose === 'walk' || isBody
  const frame = useFrame(isBody ? BODY_FPS : 8, animate && !reduced && !useSprite)
  const poseName: PoseName = pose === 'walk' ? (frame % 4 < 2 ? 'walk1' : 'walk2') : pose
  const paths = useMemo(
    () =>
      figurePaths(POSES[poseName], avatar, {
        ghost,
        noAccessory: face?.kind === 'face',
        ...(boils ? { seed: 1 + (frame % 3) } : {}),
        theme,
      }),
    [poseName, avatar, ghost, boils, frame, face, theme],
  )
  const head = useMemo(() => solvePose(POSES[poseName]), [poseName])
  const clipId = useId()
  const r = head.headR * 1.5
  if (sprite && useSprite) {
    return (
      <SpriteFigure
        pack={sprite}
        color={avatar.color}
        pose={pose}
        size={size}
        ghost={ghost}
        reduced={reduced}
        {...(name !== undefined ? { name } : {})}
      />
    )
  }
  return (
    <span
      role="img"
      aria-label={name ?? 'player'}
      style={{ display: 'inline-block', width: size, height: size, flex: 'none' }}
    >
      <svg
        width={size}
        height={size}
        viewBox="-10 -10 120 120"
        aria-hidden="true"
        style={{ overflow: 'visible' }}
      >
        {isBody ? (
          <image
            href={face.url}
            x={-10}
            y={-10}
            width={120}
            height={120}
            transform={motionTransform(bodyMotion(pose, frame / BODY_FPS, reduced))}
            opacity={ghost ? 0.4 : 1}
          />
        ) : (
          <SketchSvg paths={paths} width={100} height={100} />
        )}
        {face?.kind === 'face' ? (
          <g>
            <clipPath id={clipId}>
              <circle cx={head.head[0]} cy={head.head[1] - r * 0.25} r={r} />
            </clipPath>
            <circle
              cx={head.head[0]}
              cy={head.head[1] - r * 0.25}
              r={r}
              fill="#FFFFFF"
              stroke={ghost ? colors.ghost : avatar.color}
              strokeWidth={2.5}
            />
            <image
              href={face.url}
              x={head.head[0] - r}
              y={head.head[1] - r * 1.25}
              width={r * 2}
              height={r * 2}
              clipPath={`url(#${clipId})`}
              opacity={ghost ? 0.4 : 1}
            />
          </g>
        ) : null}
      </svg>
    </span>
  )
}
