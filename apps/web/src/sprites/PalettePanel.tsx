import { DEFAULT_PALETTE } from '@afterparty/sprites'
import { useTranslation } from 'react-i18next'
import { normalizeHex } from './palette.ts'
import { SpriteIcon } from './SpriteIcon.tsx'
import type { ToolSettingsApi } from './use-tool-settings.ts'

/** Colour 1 / colour 2, the fixed palette, a custom colour picker and the recent colours. */
export function PalettePanel({ settings }: { settings: ToolSettingsApi }) {
  const { t } = useTranslation()
  const { color, color2, recent } = settings
  const swatch = (hex: string, extra?: string) => {
    const h = normalizeHex(hex)
    return (
      <button
        key={`${extra ?? ''}${h}`}
        type="button"
        className="sp-swatch"
        style={{ background: h }}
        title={h}
        aria-label={h}
        aria-pressed={h === color}
        onClick={(e) => settings.setColor(h, e.shiftKey)}
        onContextMenu={(e) => {
          e.preventDefault()
          settings.setColor(h, true)
        }}
      />
    )
  }
  return (
    <section className="sp-panel sp-palette" aria-label={t('sprites.palette.title')}>
      <div className="sp-palette__current">
        <span className="sp-palette__pair">
          <span
            className="sp-palette__c2"
            style={{ background: color2 }}
            title={t('sprites.palette.secondary')}
          />
          <span
            className="sp-palette__c1"
            style={{ background: color }}
            title={t('sprites.palette.primary')}
          />
        </span>
        <button
          type="button"
          className="sp-tool"
          title={`${t('sprites.tools.swap')} (X)`}
          aria-label={t('sprites.tools.swap')}
          onClick={settings.swap}
        >
          <SpriteIcon name="swap" />
        </button>
        <label className="sp-palette__custom" title={t('sprites.palette.custom')}>
          <input
            type="color"
            value={color}
            aria-label={t('sprites.palette.custom')}
            onChange={(e) => {
              settings.setColor(e.target.value)
              settings.rememberColor(e.target.value)
            }}
          />
        </label>
      </div>
      <div className="sp-palette__grid">{DEFAULT_PALETTE.map((hex) => swatch(hex))}</div>
      <p className="ap-hint sp-palette__hint">{t('sprites.palette.hint')}</p>
      {recent.length > 0 ? (
        <>
          <p className="ap-eyebrow sp-palette__title">{t('sprites.palette.recent')}</p>
          <div className="sp-palette__recent">{recent.map((hex) => swatch(hex, 'r'))}</div>
        </>
      ) : null}
    </section>
  )
}
