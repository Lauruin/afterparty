import { colors, SketchBox } from '@afterparty/theme'
import type { ReactNode } from 'react'

/** One numbered card in Studio (Pack, Session setup, Timing, Options). */
export function StudioSection({
  num,
  title,
  color,
  aside,
  children,
}: {
  num: number
  title: string
  /** Colour of the number badge (ink text on it, so any answer colour works). */
  color: string
  /** Optional element on the right of the title row. */
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <SketchBox
      as="section"
      seed={`studio-${num}`}
      fill={colors.card}
      fillStyle="solid"
      shadow
      style={{ padding: '20px 24px 24px' }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <h2 className="ap-section-title">
            <span className="ap-section-title__num" style={{ background: color }}>
              {num}
            </span>
            {title}
          </h2>
          {aside}
        </div>
        {children}
      </div>
    </SketchBox>
  )
}
