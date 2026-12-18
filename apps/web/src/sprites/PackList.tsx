import type { SpritePackSummary } from '@afterparty/sprites'
import { colors, SketchButton } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SpriteIcon } from './SpriteIcon.tsx'
import { ToolButton } from './ToolButton.tsx'

/** Left column: the sprite packs with New / Rename / Duplicate / Delete (inline confirm). */
export function PackList({
  sprites,
  selectedId,
  busy,
  onSelect,
  onNew,
  onRename,
  onDuplicate,
  onDelete,
}: {
  sprites: SpritePackSummary[] | null
  selectedId: string | null
  busy: boolean
  onSelect: (id: string) => void
  onNew: () => void
  onRename: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const [confirming, setConfirming] = useState(false)
  const selected = sprites?.find((s) => s.id === selectedId) ?? null
  return (
    <section className="sp-panel sp-packs" aria-label={t('sprites.packs')}>
      <div className="sp-packs__head">
        <h2 className="sp-panel__title">{t('sprites.packs')}</h2>
        <SketchButton
          fill={colors.yellow}
          fillStyle="solid"
          seed="sp-new"
          onClick={onNew}
          disabled={busy}
        >
          + {t('sprites.new')}
        </SketchButton>
      </div>
      <ul className="sp-packs__list">
        {sprites === null ? <li className="ap-hint">{t('common.loading')}</li> : null}
        {sprites?.length === 0 ? <li className="ap-hint">{t('sprites.noPacks')}</li> : null}
        {sprites?.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              className="sp-pack"
              aria-pressed={s.id === selectedId}
              onClick={() => {
                setConfirming(false)
                onSelect(s.id)
              }}
            >
              <span className="sp-checker sp-pack__thumb">
                {s.thumb ? <img src={s.thumb} alt="" className="sp-pixels" /> : null}
              </span>
              <span className="sp-pack__text">
                <span className="sp-pack__name">{s.name}</span>
                <span className="ap-hint">
                  {t('sprites.meta', { size: s.size, count: s.frameCount })}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {selected && confirming ? (
        <div
          className="sp-confirm"
          role="alertdialog"
          aria-label={t('sprites.deleteAsk', { name: selected.name })}
        >
          <p>{t('sprites.deleteAsk', { name: selected.name })}</p>
          <div className="sp-confirm__buttons">
            <SketchButton
              style={{ padding: '4px 12px', minHeight: 44, fontSize: 19 }}
              fill={colors.wrong}
              fillStyle="solid"
              seed="sp-del"
              disabled={busy}
              onClick={() => {
                setConfirming(false)
                onDelete()
              }}
            >
              {t('sprites.deleteYes')}
            </SketchButton>
            <SketchButton
              style={{ padding: '4px 12px', minHeight: 44, fontSize: 19 }}
              seed="sp-del-no"
              onClick={() => setConfirming(false)}
            >
              {t('sprites.cancel')}
            </SketchButton>
          </div>
        </div>
      ) : (
        <div className="sp-packs__actions" role="toolbar" aria-label={t('sprites.packActions')}>
          <ToolButton label={t('sprites.rename')} disabled={!selected || busy} onClick={onRename}>
            <span className="sp-tool__text">Aa</span>
          </ToolButton>
          <ToolButton
            label={t('sprites.duplicate')}
            disabled={!selected || busy}
            onClick={onDuplicate}
          >
            <SpriteIcon name="copy" />
          </ToolButton>
          <ToolButton
            label={t('sprites.delete')}
            disabled={!selected || busy}
            onClick={() => setConfirming(true)}
          >
            <SpriteIcon name="trash" />
          </ToolButton>
        </div>
      )}
    </section>
  )
}
