import type { CSSProperties } from 'react'

/** One puzzle piece: a CSS crop of the slide image. */
export function PieceCrop({
  src,
  cols,
  rows,
  cell,
  style,
}: {
  src: string
  cols: number
  rows: number
  cell: number
  style?: CSSProperties
}) {
  const col = cell % cols
  const row = Math.floor(cell / cols)
  return (
    <div
      style={{
        backgroundImage: `url(${src})`,
        backgroundSize: `${cols * 100}% ${rows * 100}%`,
        backgroundPosition: `${cols > 1 ? (col / (cols - 1)) * 100 : 0}% ${rows > 1 ? (row / (rows - 1)) * 100 : 0}%`,
        ...style,
      }}
    />
  )
}
