import { type Avatar, Chip, colors, SketchBox, StickFigure } from '@afterparty/theme'
import { levelProgress, newUnlocks } from '@afterparty/theme/progress'
import { useTranslation } from 'react-i18next'
import { cosmeticLabelKey } from '../profile/labels.ts'
import type { LastSession } from '../profile/profile.ts'
import { ProgressBar } from './ProgressBar.tsx'

/** Final phone screen (T7.8): XP gained, progress to the next level, newly unlocked items. */
export function SessionProgress({ last, avatar }: { last: LastSession; avatar: Avatar }) {
  const { t } = useTranslation()
  const xpAfter = last.xpBefore + last.gained
  const before = levelProgress(last.xpBefore)
  const after = levelProgress(xpAfter)
  const unlocks = newUnlocks(last.xpBefore, xpAfter)
  return (
    <SketchBox
      seed="xp"
      fill={colors.card}
      fillStyle="solid"
      shadow
      style={{ padding: '14px 14px', width: '100%' }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Chip color={colors.highlight} style={{ fontSize: 22 }}>
            {t('cosmetics.xpGained', { xp: last.gained })}
          </Chip>
          <b>{t('cosmetics.level', { level: after.level })}</b>
          {after.level > before.level ? (
            <Chip color={colors.correct}>{t('cosmetics.levelUp')}</Chip>
          ) : null}
        </div>
        <ProgressBar fraction={after.fraction} />
        <div className="ap-hint" style={{ fontSize: 18 }}>
          {after.span > 0
            ? t('cosmetics.xpToNext', { into: after.into, span: after.span })
            : t('cosmetics.allUnlocked')}
        </div>
        {unlocks.length > 0 ? (
          <div>
            <b>{t('cosmetics.unlocked')}</b>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              {unlocks.map((u) => (
                <div
                  key={`${u.kind}-${u.id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    minHeight: 48,
                    padding: '0 10px 0 4px',
                    border: `2px solid ${colors.ink}`,
                    borderRadius: 12,
                    background: colors.note,
                  }}
                >
                  {u.kind === 'accessory' ? (
                    <StickFigure avatar={{ color: avatar.color, accessory: u.id }} size={40} />
                  ) : (
                    <span
                      style={{
                        width: 24,
                        height: 24,
                        margin: '0 6px',
                        borderRadius: '50%',
                        background: u.id,
                        border: `2px solid ${colors.ink}`,
                      }}
                    />
                  )}
                  <span style={{ fontSize: 18 }}>{t(cosmeticLabelKey(u))}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </SketchBox>
  )
}
