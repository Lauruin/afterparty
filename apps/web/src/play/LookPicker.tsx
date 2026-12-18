import { type Avatar, colors, SketchBox, StickFigure } from '@afterparty/theme'
import {
  levelForXp,
  levelProgress,
  nextUnlock,
  unlockedAccessories,
  unlockedColors,
} from '@afterparty/theme/progress'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cosmeticLabelKey } from '../profile/labels.ts'
import { ProgressBar } from './ProgressBar.tsx'

const TILE = 56

function tileStyle(selected: boolean): React.CSSProperties {
  return {
    width: TILE,
    height: TILE,
    padding: 0,
    border: `${selected ? 4 : 2}px solid ${colors.ink}`,
    borderRadius: 12,
    background: selected ? colors.note : colors.card,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'visible',
  }
}

/**
 * Lobby wardrobe (T7.8): pick colour and accessory from what the player has unlocked (device
 * profile, or the account when logged in, T7.15). `onReset` (device profile only) adds a reset.
 */
export function LookPicker({
  xp,
  avatar,
  onPick,
  onReset,
}: {
  xp: number
  avatar: Avatar
  onPick: (look: { color: string; accessory: string }) => void
  onReset?: () => void
}) {
  const { t } = useTranslation()
  const [confirming, setConfirming] = useState(false)
  const level = levelForXp(xp)
  const progress = levelProgress(xp)
  const next = nextUnlock(level)
  return (
    <SketchBox
      seed="wardrobe"
      fill={colors.card}
      fillStyle="solid"
      shadow
      style={{ padding: '14px 12px', width: '100%' }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 26 }}>{t('cosmetics.title')}</div>
        <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
          <legend style={{ fontSize: 18, color: colors.muted, padding: 0 }}>
            {t('cosmetics.colors')}
          </legend>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            {unlockedColors(level).map((color) => (
              <button
                key={color}
                type="button"
                aria-label={t(cosmeticLabelKey({ kind: 'color', id: color }))}
                aria-pressed={avatar.color === color}
                onClick={() => onPick({ color, accessory: avatar.accessory })}
                style={tileStyle(avatar.color === color)}
              >
                <span
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    background: color,
                    border: `2px solid ${colors.ink}`,
                  }}
                />
                {avatar.color === color ? <Check /> : null}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
          <legend style={{ fontSize: 18, color: colors.muted, padding: 0 }}>
            {t('cosmetics.accessories')}
          </legend>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            {unlockedAccessories(level).map((accessory) => (
              <button
                key={accessory}
                type="button"
                aria-label={t(cosmeticLabelKey({ kind: 'accessory', id: accessory }))}
                aria-pressed={avatar.accessory === accessory}
                onClick={() => onPick({ color: avatar.color, accessory })}
                style={tileStyle(avatar.accessory === accessory)}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: '100%',
                    height: '100%',
                    overflow: 'hidden',
                    borderRadius: 8,
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'flex-start',
                  }}
                >
                  {/* The head is what changes: show the top of a big figure, cropped to the tile. */}
                  <StickFigure avatar={{ color: avatar.color, accessory }} size={104} />
                </span>
                {avatar.accessory === accessory ? <Check /> : null}
              </button>
            ))}
          </div>
        </fieldset>
        <div style={{ fontSize: 18, lineHeight: 1.2 }}>
          <b>{t('cosmetics.level', { level })}</b>
          <ProgressBar fraction={progress.fraction} />
          <div className="ap-hint">
            {next
              ? t('cosmetics.nextUnlock', {
                  name: t(cosmeticLabelKey(next)),
                  level: next.level,
                })
              : t('cosmetics.allUnlocked')}
          </div>
        </div>
        {!onReset ? null : confirming ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 18, flex: '1 1 100%' }}>{t('cosmetics.resetAsk')}</span>
            <button
              type="button"
              className="ap-icon-button"
              onClick={() => {
                setConfirming(false)
                onReset()
              }}
            >
              {t('cosmetics.resetYes')}
            </button>
            <button type="button" className="ap-icon-button" onClick={() => setConfirming(false)}>
              {t('cosmetics.resetNo')}
            </button>
          </div>
        ) : (
          <button type="button" className="ap-icon-button" onClick={() => setConfirming(true)}>
            {t('cosmetics.reset')}
          </button>
        )}
      </div>
    </SketchBox>
  )
}

function Check() {
  return (
    <span
      aria-hidden="true"
      style={{
        position: 'absolute',
        right: -4,
        top: -6,
        fontSize: 16,
        background: colors.correct,
        border: `2px solid ${colors.ink}`,
        borderRadius: '50%',
        width: 20,
        height: 20,
        lineHeight: '16px',
        textAlign: 'center',
      }}
    >
      ✓
    </span>
  )
}
