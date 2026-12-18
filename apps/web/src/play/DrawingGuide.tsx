import { colors, type DrawnKind } from '@afterparty/theme'

// Theme ink (a CSS variable, so set as style), so the guide also shows on dark paper (Neon);
// the canvas fades it.
const line = {
  fill: 'none',
  style: { stroke: colors.ink },
  strokeWidth: 10,
  strokeDasharray: '28 22',
  strokeLinecap: 'round',
} as const

/**
 * Faint guide under the avatar canvas (1000×1000 units), not part of the drawing: a circle for
 * the face (it is shown in a circle), a body silhouette for the whole character.
 */
export function DrawingGuide({ kind }: { kind: DrawnKind }) {
  if (kind === 'face') return <circle cx={500} cy={500} r={400} {...line} />
  return (
    <g {...line}>
      <circle cx={500} cy={190} r={130} />
      <path d="M500 320 L500 650" />
      <path d="M270 450 L500 390 L730 450" />
      <path d="M500 650 L330 940 M500 650 L670 940" />
    </g>
  )
}
