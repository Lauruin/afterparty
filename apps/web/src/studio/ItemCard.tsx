import { Chip, colors, SketchBox, SketchButton } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Field } from './Field.tsx'
import {
  changedTexts,
  editableFields,
  itemTitle,
  mergePatch,
  type ReviewRow,
  slideImageUrl,
} from './items-api.ts'

/** One item in the review: slide thumbnail, evidence, explanation, disable/enable and text edit. */
export function ItemCard({
  row,
  slug,
  images,
  conceptNames,
  busy,
  onToggle,
  onSave,
  onReset,
}: {
  row: ReviewRow
  slug: string
  /** Slide index → small image file of the deck. */
  images: ReadonlyMap<number, string>
  conceptNames: ReadonlyMap<string, string>
  busy: boolean
  onToggle: () => void
  onSave: (patch: Record<string, string>) => void
  onReset: () => void
}) {
  const { t } = useTranslation()
  const { item, disabled, patch } = row
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const slide = item.slideRefs[0]
  const image = slide === undefined ? undefined : images.get(slide)
  const fields = editableFields(item)
  const changed = changedTexts(item, draft)
  const edited = Object.keys(patch).length > 0

  function save() {
    onSave(mergePatch(patch, changed))
    setEditing(false)
    setDraft({})
  }

  return (
    <SketchBox
      as="li"
      seed={`item-${item.id}`}
      fill={colors.card}
      fillStyle="solid"
      style={{ padding: 14, listStyle: 'none', opacity: disabled ? 0.75 : 1 }}
    >
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
        {image ? (
          <img
            src={slideImageUrl(slug, image)}
            alt={t('studio.items.slideAlt', { n: slide })}
            width={176}
            height={99}
            loading="lazy"
            style={{ objectFit: 'contain', flex: 'none', border: `2px solid ${colors.shadow}` }}
          />
        ) : null}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <b
            style={{
              fontSize: 22,
              lineHeight: 1.25,
              textDecoration: disabled ? 'line-through' : undefined,
            }}
          >
            {itemTitle(item)}
          </b>
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <Chip>{t('studio.items.slide', { n: item.slideRefs.join(', ') })}</Chip>
            {item.conceptIds.map((c) => (
              <Chip key={c}>{conceptNames.get(c) ?? c}</Chip>
            ))}
            {disabled ? <Chip color={colors.wrong}>{t('studio.items.disabled')}</Chip> : null}
            {edited ? <Chip color={colors.note}>{t('studio.items.edited')}</Chip> : null}
          </span>
          {item.evidence.map((e) =>
            e.quote ? (
              <blockquote
                key={`${e.slide}-${e.quote}`}
                style={{
                  margin: 0,
                  fontSize: 18,
                  borderLeft: `4px solid ${colors.shadow}`,
                  paddingLeft: 10,
                }}
              >
                “{e.quote}”{' '}
                <small className="ap-hint">({t('studio.items.slide', { n: e.slide })})</small>
              </blockquote>
            ) : null,
          )}
          {editing ? null : (
            <p style={{ margin: 0, fontSize: 18 }}>
              <b>{t('studio.items.explanation')}:</b> {item.explanation}
            </p>
          )}
          {editing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {fields.map(({ field, value }) => (
                <Field key={field} label={t(`studio.items.fields.${field}`)}>
                  {(control) => (
                    <textarea
                      {...control}
                      rows={2}
                      value={draft[field] ?? value}
                      onChange={(e) => setDraft((d) => ({ ...d, [field]: e.target.value }))}
                    />
                  )}
                </Field>
              ))}
              <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <SketchButton
                  seed={`save-${item.id}`}
                  fill={colors.correct}
                  disabled={busy || Object.keys(changed).length === 0}
                  onClick={save}
                >
                  {t('studio.items.save')}
                </SketchButton>
                <SketchButton
                  seed={`cancel-${item.id}`}
                  onClick={() => {
                    setEditing(false)
                    setDraft({})
                  }}
                >
                  {t('studio.items.cancel')}
                </SketchButton>
              </span>
            </div>
          ) : (
            <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <SketchButton seed={`toggle-${item.id}`} disabled={busy} onClick={onToggle}>
                {disabled ? t('studio.items.enable') : t('studio.items.disable')}
              </SketchButton>
              <SketchButton
                seed={`edit-${item.id}`}
                disabled={busy}
                onClick={() => setEditing(true)}
              >
                ✎ {t('studio.items.edit')}
              </SketchButton>
              {edited ? (
                <SketchButton seed={`reset-${item.id}`} disabled={busy} onClick={onReset}>
                  ↺ {t('studio.items.reset')}
                </SketchButton>
              ) : null}
            </span>
          )}
        </div>
      </div>
    </SketchBox>
  )
}
