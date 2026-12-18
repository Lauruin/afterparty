import rough from 'roughjs'
import type { Options } from 'roughjs/bin/core'
import { crispPath, isClosed, type Shape } from './crisp.ts'
import { getActiveTheme, resolveColor } from './themes/active-theme.ts'
import type { Theme } from './themes/types.ts'
import { colors, roughDefaults } from './tokens.ts'

export type { Options as RoughOptions, Shape as SketchShape }

/** One SVG/canvas path produced by rough.js (or exact geometry in crisp themes). */
export interface SketchPath {
  d: string
  stroke: string
  strokeWidth: number
  fill?: string
  /** Crisp themes draw a "hachure" fill as a light tint of the colour. */
  fillOpacity?: number
  /** Dash pattern (crisp themes honour `strokeLineDash`). */
  dash?: number[]
}

const generator = rough.generator()

/**
 * A shape as paths in the active theme's render style (T7.17): rough.js lines (fixed `seed` =
 * no flicker; art-direction §3 "line boil") or, for crisp themes, exact geometry with one
 * stroke weight and tinted instead of hachured fills. Colours may be `var(--…)` tokens.
 */
export function sketch(shape: Shape, options: Options = {}, theme?: Theme): SketchPath[] {
  const t = theme ?? getActiveTheme()
  const o: Options = {
    ...roughDefaults,
    stroke: colors.ink,
    strokeWidth: t.stroke.ui,
    ...options,
  }
  if (t.render === 'crisp') return [crispSketch(shape, o, t)]
  let d: ReturnType<typeof generator.line>
  switch (shape.kind) {
    case 'rect':
      d = generator.rectangle(shape.x, shape.y, shape.w, shape.h, o)
      break
    case 'ellipse':
      d = generator.ellipse(shape.cx, shape.cy, shape.w, shape.h, o)
      break
    case 'line':
      d = generator.line(shape.x1, shape.y1, shape.x2, shape.y2, o)
      break
    case 'polygon':
      d = generator.polygon(shape.points, o)
      break
    case 'linear':
      d = generator.linearPath(shape.points, o)
      break
    case 'curve':
      d = generator.curve(shape.points, o)
      break
    case 'path':
      d = generator.path(shape.d, o)
      break
  }
  return generator.toPaths(d)
}

function crispSketch(shape: Shape, o: Options, t: Theme): SketchPath {
  const p: SketchPath = {
    d: crispPath(shape),
    stroke: o.stroke ?? colors.ink,
    strokeWidth: o.strokeWidth ?? t.stroke.ui,
  }
  if (o.strokeLineDash?.length) p.dash = o.strokeLineDash
  if (o.fill && o.fill !== 'none' && isClosed(shape)) {
    p.fill = o.fill
    if ((o.fillStyle ?? 'hachure') !== 'solid') p.fillOpacity = t.tint
  }
  return p
}

/** Draw sketch paths onto a 2D canvas context (Phaser textures, thumbnails). */
export function drawPaths(ctx: CanvasRenderingContext2D, paths: readonly SketchPath[]): void {
  for (const p of paths) {
    const path = new Path2D(p.d)
    if (p.fill && p.fill !== 'none') {
      ctx.fillStyle = resolveColor(p.fill)
      ctx.globalAlpha = p.fillOpacity ?? 1
      ctx.fill(path)
      ctx.globalAlpha = 1
    }
    if (p.stroke && p.stroke !== 'none') {
      ctx.strokeStyle = resolveColor(p.stroke)
      ctx.lineWidth = p.strokeWidth
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.setLineDash(p.dash ?? [])
      ctx.stroke(path)
    }
  }
}

/** Small deterministic seed from a string (stable shapes per element). */
export function seedOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0) % 2147483647 || 1
}
