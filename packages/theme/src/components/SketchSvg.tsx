import type { CSSProperties } from 'react'
import type { SketchPath } from '../rough.ts'

/** Renders sketch paths (rough or crisp) as an SVG layer. */
export function SketchSvg({
  paths,
  width,
  height,
  style,
  className,
}: {
  paths: readonly SketchPath[]
  width: number
  height: number
  style?: CSSProperties
  className?: string
}) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ overflow: 'visible', ...style }}
    >
      {paths.map((p, i) => (
        <path
          // biome-ignore lint/suspicious/noArrayIndexKey: static path list
          key={i}
          d={p.d}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          fill={p.fill ?? 'none'}
          fillOpacity={p.fillOpacity}
          strokeDasharray={p.dash?.join(' ')}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  )
}
