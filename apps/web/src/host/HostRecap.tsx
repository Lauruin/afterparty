import type { RecapView } from '@afterparty/engine'
import { colors, SketchBox } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { slideUrl } from '../net/snapshot.ts'

/** "Quick recap" card on the round-results screen (T6.4): weak concept, explanation, slide. */
export function HostRecap({ recap, packSlug }: { recap: RecapView; packSlug: string }) {
  const { t } = useTranslation()
  return (
    <SketchBox
      seed="recap"
      fill={colors.card}
      fillStyle="solid"
      shadow
      style={{
        padding: '20px 24px',
        width: 520,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div className="ap-eyebrow" style={{ fontSize: 24 }}>
        {t('host.quickRecap')}
      </div>
      <h2 style={{ fontSize: 40, lineHeight: 1.05, margin: 0 }}>{recap.name}</h2>
      <p style={{ fontSize: 26, lineHeight: 1.25, margin: 0 }}>{recap.explanation}</p>
      {recap.slide ? (
        <img
          src={slideUrl(packSlug, recap.slide)}
          alt={t('host.recapSlide', { n: recap.slide })}
          style={{
            display: 'block',
            width: '100%',
            maxHeight: 240,
            objectFit: 'contain',
            border: `2px solid ${colors.ink}`,
            background: colors.card,
          }}
        />
      ) : null}
    </SketchBox>
  )
}
