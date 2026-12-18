import { type RoughOptions, type SketchPath, type SketchShape, seedOf, sketch } from '../rough.ts'
import { getActiveTheme } from '../themes/active-theme.ts'
import type { Theme } from '../themes/types.ts'
import { colors } from '../tokens.ts'
import { type Avatar, type Point, type Pose, solvePose } from './skeleton.ts'

export interface FigureOptions {
  /** Draw in grey (disconnected players, ghosts). */
  ghost?: boolean
  /** Rough seed; change it at 8 fps for line boil, keep it fixed for static figures. */
  seed?: number
  strokeWidth?: number
  /** Leave out the accessory (a drawn face replaces head decoration, T5.5). */
  noAccessory?: boolean
  /** Render style and stroke weight; default: the active theme. */
  theme?: Theme
}

/** `sketch` bound to one theme. */
function sketcher(theme: Theme) {
  return (shape: SketchShape, o: RoughOptions) => sketch(shape, o, theme)
}

function accessoryPaths(
  acc: string,
  head: Point,
  r: number,
  color: string,
  seed: number,
  theme: Theme,
): SketchPath[] {
  const sk = sketcher(theme)
  const [x, y] = head
  const ink = { seed, stroke: colors.ink, strokeWidth: 2 }
  const filled = { ...ink, fill: color, fillStyle: 'solid' as const }
  switch (acc) {
    case 'cap':
      return [
        ...sk(
          { kind: 'path', d: `M${x - r} ${y - 2} Q${x} ${y - r * 1.9} ${x + r} ${y - 2} Z` },
          filled,
        ),
        ...sk({ kind: 'line', x1: x + r * 0.6, y1: y - 2, x2: x + r * 1.8, y2: y - 1 }, ink),
      ]
    case 'beanie':
      return [
        ...sk(
          { kind: 'path', d: `M${x - r} ${y - 3} Q${x} ${y - r * 2.1} ${x + r} ${y - 3} Z` },
          filled,
        ),
        ...sk({ kind: 'ellipse', cx: x, cy: y - r * 1.55, w: 5, h: 5 }, filled),
      ]
    case 'glasses':
      return [
        ...sk({ kind: 'ellipse', cx: x - r * 0.4, cy: y - 1, w: r * 0.7, h: r * 0.6 }, ink),
        ...sk({ kind: 'ellipse', cx: x + r * 0.4, cy: y - 1, w: r * 0.7, h: r * 0.6 }, ink),
      ]
    case 'bow':
      return sk(
        {
          kind: 'polygon',
          points: [
            [x + r * 0.3, y - r * 0.9],
            [x + r * 1.3, y - r * 1.5],
            [x + r * 1.3, y - r * 0.3],
          ],
        },
        filled,
      )
    case 'headphones':
      return [
        ...sk({ kind: 'path', d: `M${x - r} ${y} Q${x} ${y - r * 2.2} ${x + r} ${y}` }, ink),
        ...sk({ kind: 'rect', x: x - r - 3, y: y - 3, w: 5, h: 8 }, filled),
        ...sk({ kind: 'rect', x: x + r - 2, y: y - 3, w: 5, h: 8 }, filled),
      ]
    case 'crown':
      return sk(
        {
          kind: 'polygon',
          points: [
            [x - r * 0.8, y - r * 0.8],
            [x - r * 0.8, y - r * 1.8],
            [x - r * 0.3, y - r * 1.3],
            [x, y - r * 2],
            [x + r * 0.3, y - r * 1.3],
            [x + r * 0.8, y - r * 1.8],
            [x + r * 0.8, y - r * 0.8],
          ],
        },
        filled,
      )
    case 'party-hat':
      return sk(
        {
          kind: 'polygon',
          points: [
            [x - r * 0.7, y - r * 0.75],
            [x + r * 0.2, y - r * 2.6],
            [x + r * 0.8, y - r * 0.6],
          ],
        },
        { ...filled, fillStyle: 'hachure' as const },
      )
    case 'scarf':
      return sk(
        {
          kind: 'linear',
          points: [
            [x - r * 0.8, y + r * 1.15],
            [x + r * 0.8, y + r * 1.15],
            [x + r * 0.6, y + r * 2.2],
          ],
        },
        { seed, stroke: color, strokeWidth: 4 },
      )
    case 'mustache':
      return sk(
        { kind: 'path', d: `M${x - r * 0.6} ${y + 3} Q${x} ${y} ${x + r * 0.6} ${y + 3}` },
        { ...ink, strokeWidth: 3 },
      )
    case 'flower':
      return [
        ...sk({ kind: 'ellipse', cx: x - r * 0.9, cy: y - r * 0.9, w: 7, h: 7 }, filled),
        ...sk({ kind: 'ellipse', cx: x - r * 0.9, cy: y - r * 0.9, w: 2.5, h: 2.5 }, ink),
      ]
    case 'antenna':
      return [
        ...sk({ kind: 'line', x1: x, y1: y - r, x2: x + 3, y2: y - r * 2.2 }, ink),
        ...sk({ kind: 'ellipse', cx: x + 3, cy: y - r * 2.3, w: 5, h: 5 }, filled),
      ]
    case 'bandana':
      return [
        ...sk({ kind: 'rect', x: x - r, y: y - r * 0.75, w: r * 2, h: r * 0.45 }, filled),
        ...sk({ kind: 'line', x1: x - r, y1: y - r * 0.5, x2: x - r * 1.7, y2: y - r * 0.1 }, ink),
      ]
    case 'cat-ears':
      return [
        ...sk(
          {
            kind: 'polygon',
            points: [
              [x - r * 0.95, y - r * 0.35],
              [x - r * 0.85, y - r * 1.65],
              [x - r * 0.15, y - r * 0.95],
            ],
          },
          filled,
        ),
        ...sk(
          {
            kind: 'polygon',
            points: [
              [x + r * 0.95, y - r * 0.35],
              [x + r * 0.85, y - r * 1.65],
              [x + r * 0.15, y - r * 0.95],
            ],
          },
          filled,
        ),
      ]
    case 'eyepatch':
      return [
        ...sk(
          { kind: 'line', x1: x - r, y1: y - r * 0.55, x2: x + r, y2: y - r * 0.1 },
          { ...ink, strokeWidth: 1.5 },
        ),
        ...sk({ kind: 'ellipse', cx: x + r * 0.4, cy: y - 1, w: r * 0.8, h: r * 0.7 }, filled),
      ]
    case 'monocle':
      return [
        ...sk({ kind: 'ellipse', cx: x + r * 0.4, cy: y - 1, w: r * 0.85, h: r * 0.85 }, ink),
        ...sk(
          {
            kind: 'path',
            d: `M${x + r * 0.4} ${y + r * 0.45} Q${x + r * 0.9} ${y + r * 1.4} ${x + r * 0.7} ${y + r * 2.3}`,
          },
          { ...ink, strokeWidth: 1.5 },
        ),
      ]
    case 'top-hat':
      return [
        ...sk({ kind: 'rect', x: x - r * 1.3, y: y - r * 1.05, w: r * 2.6, h: 4 }, filled),
        ...sk({ kind: 'rect', x: x - r * 0.8, y: y - r * 2.4, w: r * 1.6, h: r * 1.4 }, filled),
      ]
    case 'halo':
      return sk(
        { kind: 'ellipse', cx: x, cy: y - r * 1.55, w: r * 1.9, h: r * 0.6 },
        { seed, stroke: color, strokeWidth: 3 },
      )
    case 'star':
      return sk(
        {
          kind: 'polygon',
          points: [
            [x, y - r * 2.4],
            [x + r * 0.3, y - r * 1.75],
            [x + r, y - r * 1.7],
            [x + r * 0.45, y - r * 1.25],
            [x + r * 0.65, y - r * 0.6],
            [x, y - r * 1],
            [x - r * 0.65, y - r * 0.6],
            [x - r * 0.45, y - r * 1.25],
            [x - r, y - r * 1.7],
            [x - r * 0.3, y - r * 1.75],
          ],
        },
        filled,
      )
    default:
      return []
  }
}

/** Rough paths for a stick figure in a 100×100 box. */
export function figurePaths(pose: Pose, avatar: Avatar, opts: FigureOptions = {}): SketchPath[] {
  const f = solvePose(pose)
  const seed = opts.seed ?? seedOf(avatar.color + avatar.accessory)
  const color = opts.ghost ? colors.ghost : avatar.color
  const theme = opts.theme ?? getActiveTheme()
  const sk = sketcher(theme)
  const sw = opts.strokeWidth ?? theme.stroke.figure
  const body = { seed, stroke: color, strokeWidth: sw, roughness: 0.9 }
  const paths: SketchPath[] = [
    ...sk({ kind: 'line', x1: f.pelvis[0], y1: f.pelvis[1], x2: f.neck[0], y2: f.neck[1] }, body),
    ...sk({ kind: 'linear', points: [f.neck, f.elbowL, f.handL] }, body),
    ...sk({ kind: 'linear', points: [f.neck, f.elbowR, f.handR] }, body),
    ...sk({ kind: 'linear', points: [f.pelvis, f.kneeL, f.footL] }, body),
    ...sk({ kind: 'linear', points: [f.pelvis, f.kneeR, f.footR] }, body),
    ...sk(
      { kind: 'ellipse', cx: f.head[0], cy: f.head[1], w: f.headR * 2, h: f.headR * 2 },
      { ...body, fill: colors.paper, fillStyle: 'solid' },
    ),
  ]
  if (!opts.ghost && !opts.noAccessory)
    paths.push(...accessoryPaths(avatar.accessory, f.head, f.headR, color, seed + 7, theme))
  return paths
}
