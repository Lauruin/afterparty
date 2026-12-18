import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import {
  clusterOffsets,
  figureCap,
  layoutNodes,
  pointAlong,
  walkProgress,
} from '../map/map-layout.ts'
import type { PlayerSnap } from '../mode-ui.ts'
import { seedOf, sketch } from '../rough.ts'
import { type DrawnAvatar, StickFigure, usePrefersReducedMotion } from '../stickman/StickFigure.tsx'
import { parseAvatar } from '../stickman/skeleton.ts'
import { readableOn, useTheme } from '../themes/active-theme.ts'
import { categoryStyle, colors } from '../tokens.ts'
import { CategorySymbol } from './CategorySymbol.tsx'
import { Tick } from './Doodles.tsx'
import { SketchSvg } from './SketchSvg.tsx'
import { Chip } from './TopBar.tsx'
import { useSize } from './use-size.ts'

export interface SessionMapNode {
  /** Mode name, shown under the node. */
  label: string
  /** Mode category: colour and symbol come from `CATEGORY_STYLE`. */
  category?: string
}

/** Pause before the figures set off, so the map can be read first. */
const WALK_DELAY_MS = 400
const NODE_R = 46

/** Walk progress 0..1 over `walkMs`; jumps to 1 with reduced motion or when there is no walk. */
function useWalk(active: boolean, walkMs: number, delayMs: number): number {
  const reduced = usePrefersReducedMotion()
  const instant = !active || reduced || walkMs <= 0
  const [p, setP] = useState(0)
  useEffect(() => {
    if (instant) return
    const t0 = performance.now()
    let id = 0
    const frame = (now: number) => {
      const next = walkProgress(now - t0, walkMs, delayMs)
      setP(next)
      if (next < 1) id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [instant, walkMs, delayMs])
  if (!active) return 0
  return instant ? 1 : p
}

function figureSize(count: number): number {
  return count <= 8 ? 104 : count <= 16 ? 84 : 70
}

export interface SessionMapProps {
  /** One node per planned round, in play order. */
  nodes: readonly SessionMapNode[]
  /** Rounds 0..doneCount-1 are finished (ticked). */
  doneCount: number
  /** Node the players stand on (when `to` is not set) or start from. */
  at: number
  /** Walk to this node (map phase); leave unset to just stand at `at` (shop phase). */
  to?: number
  walkMs?: number
  players: readonly PlayerSnap[]
  faceUrl?: (player: PlayerSnap) => DrawnAvatar | null
  /** Accessible text for a finished node. */
  doneLabel: string
}

/**
 * The session map (T6.1, D68): a doodle path with one node per round, finished rounds ticked,
 * and the players' stick figures standing on (or walking to) a node. Never colour only: every
 * node has the category symbol and the mode name. Figures are capped, the rest is "+N".
 * Fills its parent; the host stage lays it out at 1920×1080.
 */
export function SessionMap({
  nodes,
  doneCount,
  at,
  to,
  walkMs = 4000,
  players,
  faceUrl,
  doneLabel,
}: SessionMapProps) {
  const ref = useRef<HTMLDivElement>(null)
  const { width, height } = useSize(ref)
  const walking = to !== undefined && to !== at
  const p = useWalk(walking, walkMs, WALK_DELAY_MS)
  const { shown, extra } = figureCap(players.length)
  const size = figureSize(shown)
  const offsets = useMemo(() => clusterOffsets(shown, size * 0.85), [shown, size])
  const clusterH = Math.ceil(shown / Math.max(1, Math.ceil(Math.sqrt(shown * 1.6)))) * size * 0.7
  // Room above the first row for the figures.
  const topInset = Math.round(clusterH + NODE_R + 30)
  const pts = useMemo(
    () =>
      layoutNodes(nodes.length, width, Math.max(0, height - topInset), 150).map((q) => ({
        x: q.x,
        y: q.y + topInset,
      })),
    [nodes.length, width, height, topInset],
  )
  // Segments up to this node are walked (solid); the rest is still to do (dashed).
  const solidUntil = walking && p >= 1 ? (to ?? at) : at
  const theme = useTheme()
  const route = useMemo(() => {
    const out = []
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      if (!a || !b) continue
      const walked = i < solidUntil
      out.push(
        ...sketch(
          { kind: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y },
          {
            seed: seedOf(`map-path-${i}`),
            stroke: walked ? colors.ink : colors.muted,
            strokeWidth: walked ? 5 : 4,
            strokeLineDash: walked ? [] : [16, 12],
            roughness: 2,
          },
          theme,
        ),
      )
    }
    return out
  }, [pts, solidUntil, theme])

  const from = pts[at]
  const dest = pts[to ?? at]
  const anchor = from && dest ? (walking ? pointAlong(from, dest, p) : from) : null
  const target = to ?? at
  const arrived = !walking || p >= 1

  return (
    <div ref={ref} style={{ position: 'relative', width: '100%', height: '100%' }}>
      {width > 0 ? (
        <>
          <SketchSvg
            paths={route}
            width={width}
            height={height}
            style={{ position: 'absolute', inset: 0 }}
          />
          {nodes.map((n, i) => (
            <MapNode
              // biome-ignore lint/suspicious/noArrayIndexKey: nodes are positional
              key={i}
              index={i}
              node={n}
              at={pts[i]}
              done={i < doneCount}
              current={i === target}
              doneLabel={doneLabel}
            />
          ))}
          {anchor ? (
            <div
              style={{
                position: 'absolute',
                left: anchor.x,
                top: anchor.y - NODE_R - clusterH / 2 - 8,
                width: 0,
                height: 0,
              }}
            >
              {players.slice(0, shown).map((pl, i) => {
                const o = offsets[i]
                return (
                  <div
                    key={pl.id}
                    style={{
                      position: 'absolute',
                      left: (o?.x ?? 0) - size / 2,
                      top: (o?.y ?? 0) - size / 2,
                    }}
                  >
                    <StickFigure
                      avatar={parseAvatar(pl.avatar)}
                      pose={arrived ? (p >= 1 && walking ? 'cheer' : 'idle') : 'walk'}
                      size={size}
                      ghost={!pl.connected}
                      name={pl.name}
                      face={faceUrl?.(pl) ?? null}
                    />
                  </div>
                )
              })}
              {extra > 0 ? (
                <Chip
                  size="stage"
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: clusterH / 2 + 4,
                    transform: 'translateX(-50%)',
                  }}
                >
                  +{extra}
                </Chip>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

function MapNode({
  index,
  node,
  at,
  done,
  current,
  doneLabel,
}: {
  index: number
  node: SessionMapNode
  at: { x: number; y: number } | undefined
  done: boolean
  current: boolean
  doneLabel: string
}) {
  const cs = categoryStyle(node.category)
  const d = NODE_R * 2
  const theme = useTheme()
  const paths = useMemo(
    () => [
      ...sketch(
        { kind: 'ellipse', cx: NODE_R, cy: NODE_R, w: d - 8, h: d - 8 },
        {
          seed: seedOf(`map-node-${index}`),
          fill: cs.color,
          fillStyle: done ? 'solid' : 'hachure',
          hachureGap: 7,
          fillWeight: 2,
          strokeWidth: current ? 6 : 3.5,
        },
        theme,
      ),
    ],
    [index, cs.color, done, current, d, theme],
  )
  if (!at) return null
  const style: CSSProperties = {
    position: 'absolute',
    left: at.x - NODE_R,
    top: at.y - NODE_R,
    width: d,
    height: d,
  }
  return (
    <div role="img" aria-label={done ? `${node.label}, ${doneLabel}` : node.label} style={style}>
      <div
        style={{
          position: 'absolute',
          inset: 6,
          borderRadius: '50%',
          background: colors.card,
        }}
      />
      <SketchSvg paths={paths} width={d} height={d} style={{ position: 'absolute', inset: 0 }} />
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          placeItems: 'center',
          fontSize: 40,
          // Line icons take the text colour: keep them readable on a solid (done) fill.
          color: done ? readableOn(cs.color, theme) : undefined,
        }}
      >
        <CategorySymbol category={node.category} size={40} />
      </span>
      {done ? (
        <span style={{ position: 'absolute', right: -14, top: -14 }}>
          <Tick size={44} />
        </span>
      ) : null}
      <div
        style={{
          position: 'absolute',
          top: d + 4,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 260,
          textAlign: 'center',
          fontSize: 30,
          lineHeight: 1.05,
          fontWeight: current ? 700 : 400,
          color: done ? colors.muted : colors.ink,
        }}
      >
        {/* Backing hugs the words (not the 260 px box), so it reads over paths without bars. */}
        <span
          style={{
            background: `color-mix(in srgb, ${colors.card} 80%, transparent)`,
            padding: '0 6px',
            borderRadius: 4,
            boxDecorationBreak: 'clone',
            WebkitBoxDecorationBreak: 'clone',
          }}
        >
          {node.label}
        </span>
      </div>
    </div>
  )
}
