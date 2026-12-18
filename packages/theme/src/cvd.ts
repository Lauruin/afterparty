/**
 * Colour-vision-deficiency maths for theme checks (T7.17, D95): simulate how a colour looks to
 * players with protanopia, deuteranopia or tritanopia and measure how far apart two colours
 * stay. Pure; colours are #RRGGBB strings.
 */
import { hexToRgb } from './color.ts'

export type Vision = 'normal' | 'protanopia' | 'deuteranopia' | 'tritanopia'
export const VISIONS: readonly Vision[] = ['normal', 'protanopia', 'deuteranopia', 'tritanopia']

type Mat3 = readonly [number, number, number, number, number, number, number, number, number]

/** Machado, Oliveira & Fernandes (2009), severity 1.0, applied in linear RGB. */
const MACHADO: Record<Exclude<Vision, 'normal'>, Mat3> = {
  protanopia: [
    0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998,
  ],
  deuteranopia: [
    0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881,
  ],
  tritanopia: [
    1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039,
  ],
}

type Vec3 = [number, number, number]

const toLinear = (v: number) => {
  const s = v / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

function linearRgb(hex: string): Vec3 {
  const rgb = hexToRgb(hex)
  if (!rgb) throw new Error(`not a #RRGGBB colour: ${hex}`)
  return [toLinear(rgb[0]), toLinear(rgb[1]), toLinear(rgb[2])]
}

/** Linear RGB as seen with `vision` (clamped to the displayable range). */
export function simulate(hex: string, vision: Vision): Vec3 {
  const c = linearRgb(hex)
  if (vision === 'normal') return c
  const m = MACHADO[vision]
  return [
    clamp01(m[0] * c[0] + m[1] * c[1] + m[2] * c[2]),
    clamp01(m[3] * c[0] + m[4] * c[1] + m[5] * c[2]),
    clamp01(m[6] * c[0] + m[7] * c[1] + m[8] * c[2]),
  ]
}

/** CIE L*a*b* (D65) of a linear RGB colour. */
function lab([r, g, b]: Vec3): Vec3 {
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t) / 116 + 16 / 116)
  const [fx, fy, fz] = [f(x), f(y), f(z)]
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/** Perceptual distance (CIE76 ΔE) between two colours as seen with `vision`. */
export function visionDistance(a: string, b: string, vision: Vision = 'normal'): number {
  const la = lab(simulate(a, vision))
  const lb = lab(simulate(b, vision))
  return Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2])
}

/** Smallest distance between any two of `palette` across all visions (0 for < 2 colours). */
export function minVisionDistance(palette: readonly string[]): number {
  let min = Number.POSITIVE_INFINITY
  for (let i = 0; i < palette.length; i++)
    for (let j = i + 1; j < palette.length; j++)
      for (const v of VISIONS) {
        const a = palette[i]
        const b = palette[j]
        if (a && b) min = Math.min(min, visionDistance(a, b, v))
      }
  return Number.isFinite(min) ? min : 0
}
