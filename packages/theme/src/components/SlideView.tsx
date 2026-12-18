import { type CSSProperties, type ReactNode, useMemo, useRef, useState } from 'react'
import { seedOf, sketch } from '../rough.ts'
import { useTheme } from '../themes/active-theme.ts'
import { colors } from '../tokens.ts'
import { SketchSvg } from './SketchSvg.tsx'
import { useSize } from './use-size.ts'

/** Normalised box: [x, y, w, h] in 0..1, origin top-left (pack-format §2). */
export type BBox = [number, number, number, number]

export interface SlideOverlay {
  key: string
  bbox: BBox
  /**
   * mask: paper box hiding the block; slot: mask with a number/letter; highlight: tinted box;
   * circle: doodled ellipse around the box; marker: paper box with hand-written text (spot-the-
   * mistake re-render); text: the original text shown in place (label reveal).
   */
  kind: 'mask' | 'slot' | 'highlight' | 'circle' | 'marker' | 'text'
  label?: string
  text?: string
  /** Visual state for reveals. */
  state?: 'normal' | 'correct' | 'wrong'
  /** Font height relative to the slide height (block.fontSize from ingest). */
  fontSize?: number
}

/** Union of boxes plus a margin (fraction of the union size), clamped to the slide. */
export function focusBox(boxes: readonly BBox[], margin = 0.15): BBox | null {
  if (boxes.length === 0) return null
  let x0 = 1
  let y0 = 1
  let x1 = 0
  let y1 = 0
  for (const [x, y, w, h] of boxes) {
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x + w)
    y1 = Math.max(y1, y + h)
  }
  const mw = (x1 - x0) * margin
  const mh = (y1 - y0) * margin
  x0 = Math.max(0, x0 - mw)
  y0 = Math.max(0, y0 - mh)
  x1 = Math.min(1, x1 + mw)
  y1 = Math.min(1, y1 + mh)
  return [x0, y0, x1 - x0, y1 - y0]
}

const STATE_COLOR = { normal: colors.ink, correct: colors.correct, wrong: colors.wrong } as const

function OverlayBox({ o, width, height }: { o: SlideOverlay; width: number; height: number }) {
  const [bx, by, bw, bh] = o.bbox
  const pad = o.kind === 'circle' ? 0.012 : 0.004
  const left = (bx - pad) * width
  const top = (by - pad) * height
  const w = (bw + 2 * pad) * width
  const h = (bh + 2 * pad) * height
  const color = STATE_COLOR[o.state ?? 'normal']
  const theme = useTheme()
  const paths = useMemo(() => {
    if (w < 4 || h < 4) return []
    const seed = seedOf(o.key)
    if (o.kind === 'circle')
      return sketch(
        { kind: 'ellipse', cx: w / 2, cy: h / 2, w: w * 1.15, h: h * 1.4 },
        { seed, stroke: color, strokeWidth: 3.5 },
        theme,
      )
    if (o.kind === 'highlight')
      return sketch(
        { kind: 'rect', x: 0, y: 0, w, h },
        { seed, stroke: color, strokeWidth: 3, fill: '#FFE97A', fillStyle: 'solid' },
        theme,
      )
    return sketch(
      { kind: 'rect', x: 0, y: 0, w, h },
      {
        seed,
        stroke: color,
        strokeWidth: o.state && o.state !== 'normal' ? 4 : 2.5,
        fill: colors.paper,
        fillStyle: 'solid',
        roughness: 0.8,
      },
      theme,
    )
  }, [w, h, o.key, o.kind, color, o.state, theme])
  const fontPx = Math.max(12, Math.min(h * 0.8, (o.fontSize ?? 0.03) * height * 1.05))
  const style: CSSProperties = {
    position: 'absolute',
    left,
    top,
    width: w,
    height: h,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  }
  return (
    <div style={style}>
      <SketchSvg
        paths={paths}
        width={w}
        height={h}
        style={{ position: 'absolute', inset: 0, opacity: o.kind === 'highlight' ? 0.55 : 1 }}
      />
      {o.kind === 'slot' && o.label ? (
        <span
          style={{
            position: 'relative',
            fontSize: Math.max(18, Math.min(h * 0.75, 64)),
            lineHeight: 1,
            color: STATE_COLOR[o.state ?? 'normal'],
          }}
        >
          {o.label}
        </span>
      ) : null}
      {(o.kind === 'marker' || o.kind === 'text') && o.text ? (
        <span
          style={{
            position: 'relative',
            fontSize: fontPx,
            lineHeight: 1.05,
            padding: '0 4px',
            textAlign: 'center',
            overflow: 'hidden',
            maxHeight: '100%',
            color: o.kind === 'text' ? STATE_COLOR[o.state ?? 'normal'] : colors.ink,
          }}
        >
          {o.text}
        </span>
      ) : null}
      {o.label && o.kind !== 'slot' ? (
        <span
          style={{
            position: 'absolute',
            left: -Math.max(22, fontPx * 0.9),
            top: -Math.max(10, fontPx * 0.3),
            fontSize: Math.max(18, Math.min(42, fontPx * 1.1)),
            background: colors.ink,
            color: colors.paper,
            borderRadius: '50%',
            width: '1.4em',
            height: '1.4em',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {o.label}
        </span>
      ) : null}
    </div>
  )
}

/**
 * A slide image with overlays positioned by normalised bboxes (T3.1). With `focus`, the view
 * zooms into that part of the slide (e.g. the union of tiny labels).
 */
export function SlideView({
  src,
  aspect,
  overlays = [],
  focus = null,
  style,
  children,
}: {
  src: string
  /** Slide width / height. */
  aspect: number
  overlays?: readonly SlideOverlay[]
  focus?: BBox | null
  style?: CSSProperties
  children?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { width: boxW } = useSize(ref)
  const f = focus ?? ([0, 0, 1, 1] as BBox)
  // Size of the full slide so that the focus box fills the frame width.
  const fullW = boxW > 0 ? boxW / f[2] : 0
  const fullH = fullW / aspect
  const frameH = fullH * f[3]
  return (
    <div
      ref={ref}
      style={{
        position: 'relative',
        width: '100%',
        height: frameH || undefined,
        aspectRatio: frameH ? undefined : `${aspect * (f[2] / f[3])}`,
        overflow: 'hidden',
        background: '#fff',
        border: `2px solid ${colors.ink}`,
        ...style,
      }}
    >
      {fullW > 0 ? (
        <div
          style={{
            position: 'absolute',
            left: -f[0] * fullW,
            top: -f[1] * fullH,
            width: fullW,
            height: fullH,
          }}
        >
          <img
            src={src}
            alt=""
            style={{ display: 'block', width: fullW, height: fullH }}
            draggable={false}
          />
          {overlays.map((o) => (
            <OverlayBox key={o.key} o={o} width={fullW} height={fullH} />
          ))}
          {children}
        </div>
      ) : null}
    </div>
  )
}

/** Phone: a slide thumbnail; tap opens a full-screen view that can be pinch-zoomed and panned. */
export function SlideThumb({
  src,
  aspect,
  overlays,
  focus,
  closeLabel = '×',
}: {
  src: string
  aspect: number
  overlays?: readonly SlideOverlay[]
  focus?: BBox | null
  closeLabel?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          display: 'block',
          width: '100%',
          padding: 0,
          border: 'none',
          background: 'none',
          cursor: 'zoom-in',
        }}
        aria-label="zoom"
      >
        <SlideView src={src} aspect={aspect} overlays={overlays} focus={focus ?? null} />
      </button>
      {open ? (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: 'rgba(30,30,30,0.92)',
            overflow: 'auto',
            touchAction: 'pan-x pan-y pinch-zoom',
          }}
        >
          <div style={{ width: '220vw', padding: 12 }}>
            <SlideView src={src} aspect={aspect} overlays={overlays} />
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            style={{
              position: 'fixed',
              top: 12,
              right: 12,
              width: 56,
              height: 56,
              fontSize: 32,
              borderRadius: '50%',
              border: `3px solid ${colors.ink}`,
              background: colors.paper,
            }}
          >
            {closeLabel}
          </button>
        </div>
      ) : null}
    </>
  )
}

/**
 * Grows a focus box vertically (around its centre) until its on-screen width/height ratio is at
 * most `targetRatio`, so a zoomed strip of labels still uses the available screen height.
 */
export function fitFocus(box: BBox | null, aspect: number, targetRatio: number): BBox | null {
  if (!box) return null
  const [x, y, w, h] = box
  const ratio = (w * aspect) / h
  if (ratio <= targetRatio) return box
  const nh = Math.min(1, (w * aspect) / targetRatio)
  const cy = y + h / 2
  const ny = Math.min(Math.max(0, cy - nh / 2), 1 - nh)
  return [x, ny, w, nh]
}
