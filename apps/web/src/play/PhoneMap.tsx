import type { MapView } from '@afterparty/engine'
import type { Avatar, DrawnAvatar } from '@afterparty/theme'
import {
  CategorySymbol,
  Chip,
  categoryStyle,
  colors,
  SketchBox,
  StickFigure,
} from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { modeKey } from '../i18n/index.ts'
import { categoryOf } from '../net/map-view.ts'

/** Progress marks: finished ●, next ◆, later ○ (shape differs, never colour only). */
export function progressMarks(total: number, nextIndex: number): ('done' | 'next' | 'todo')[] {
  return Array.from({ length: Math.max(0, total) }, (_, i) =>
    i < nextIndex ? 'done' : i === nextIndex ? 'next' : 'todo',
  )
}

const MARK: Record<'done' | 'next' | 'todo', string> = { done: '●', next: '◆', todo: '○' }

/** Phone view of the map phase (T6.1): "Next: <mode>" plus small progress. */
export function PhoneMap({
  view,
  roundCount,
  avatar,
  face = null,
}: {
  view: MapView
  roundCount: number
  avatar: Avatar
  /** The player's drawn avatar (T5.6), replacing the stick figure's face or body. */
  face?: DrawnAvatar | null
}) {
  const { t } = useTranslation()
  const cat = categoryOf(view.modeId)
  const cs = categoryStyle(cat)
  const marks = progressMarks(roundCount, view.toIndex)
  return (
    <SketchBox
      seed="phone-map"
      fill={colors.card}
      fillStyle="solid"
      shadow
      style={{ padding: '20px 16px', width: '100%', textAlign: 'center' }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <StickFigure avatar={avatar} pose="walk" size={96} face={face} />
        <div className="ap-eyebrow" style={{ fontSize: 22 }}>
          {t('play.map.next')}
        </div>
        <div style={{ fontSize: 34, lineHeight: 1.05 }}>
          <CategorySymbol category={cat} size={20} /> {t(modeKey(view.modeId, 'title'))}
        </div>
        {cat ? (
          <Chip color={cs.color} style={{ fontSize: 20 }}>
            {t(`host.category.${cat}`)}
          </Chip>
        ) : null}
        <div
          aria-hidden="true"
          style={{
            fontSize: 22,
            letterSpacing: 4,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
          }}
        >
          {marks.map((m, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: positional marks
            <span key={i} style={{ fontWeight: m === 'next' ? 700 : 400 }}>
              {MARK[m]}
            </span>
          ))}
        </div>
        <div className="ap-hint" style={{ fontSize: 20 }}>
          {t('host.roundOf', { n: view.toIndex + 1, total: roundCount })}
        </div>
      </div>
    </SketchBox>
  )
}
