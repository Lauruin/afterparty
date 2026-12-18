import { MAX_NAME_CHARS, SPRITE_SIZES, type SpriteSize } from '@afterparty/sprites'
import { colors, SketchBox, SketchButton } from '@afterparty/theme'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Modal for a pack name; with `askSize` it is the "new pack" dialog (size cannot change later). */
export function NameDialog({
  mode,
  initialName,
  busy,
  onSubmit,
  onCancel,
}: {
  mode: 'new' | 'rename'
  initialName: string
  busy: boolean
  onSubmit: (name: string, size: SpriteSize) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(initialName)
  const [size, setSize] = useState<SpriteSize>(32)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])
  const trimmed = name.trim()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (trimmed && !busy) onSubmit(trimmed, size)
  }
  return (
    <div className="sp-modal" role="presentation">
      <SketchBox
        seed="sp-dialog"
        fill={colors.card}
        fillStyle="solid"
        shadow
        style={{ padding: 24, width: 'min(460px, 92vw)' }}
      >
        <form onSubmit={submit} className="sp-dialog" aria-label={t(`sprites.dialog.${mode}Title`)}>
          <h2 style={{ fontSize: 28, margin: 0 }}>{t(`sprites.dialog.${mode}Title`)}</h2>
          <label className="ap-field">
            <span className="ap-field__label">{t('sprites.dialog.name')}</span>
            <input
              ref={input}
              type="text"
              value={name}
              maxLength={MAX_NAME_CHARS}
              placeholder={t('sprites.dialog.namePlaceholder')}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {mode === 'new' ? (
            <fieldset className="sp-dialog__sizes">
              <legend className="ap-field__label">{t('sprites.dialog.size')}</legend>
              <div className="ap-segmented">
                {SPRITE_SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={size === s}
                    onClick={() => setSize(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <p className="ap-hint">{t('sprites.dialog.sizeNote')}</p>
            </fieldset>
          ) : null}
          <div className="sp-dialog__buttons">
            <SketchButton type="button" seed="sp-cancel" onClick={onCancel}>
              {t('sprites.cancel')}
            </SketchButton>
            <SketchButton
              type="submit"
              seed="sp-ok"
              fill={colors.yellow}
              fillStyle="solid"
              disabled={!trimmed || busy}
            >
              {t(`sprites.dialog.${mode}Confirm`)}
            </SketchButton>
          </div>
        </form>
      </SketchBox>
    </div>
  )
}
