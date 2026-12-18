import { SPRITE_ID_RE, type SpritePackSummary } from '@afterparty/sprites'
import { colors } from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { listSprites } from '../sprites/sprites-api.ts'

const STORAGE_KEY = 'afterparty.studio.spritePack'

export interface SpriteChoice {
  /** Known packs (null while loading or when the list could not be fetched). */
  packs: SpritePackSummary[] | null
  /** The chosen pack id, or '' for the stick figures. Only ever an id that exists. */
  value: string
  setValue: (id: string) => void
}

function readStored(): string {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY) ?? ''
    return SPRITE_ID_RE.test(v) ? v : ''
  } catch {
    return ''
  }
}

/** The sprite pack picker state: pack list from the server, last choice kept in localStorage. */
export function useSpriteChoice(): SpriteChoice {
  const [packs, setPacks] = useState<SpritePackSummary[] | null>(null)
  const [stored, setStored] = useState(readStored)
  useEffect(() => {
    let cancelled = false
    listSprites().then(
      (list) => {
        if (!cancelled) setPacks(list)
      },
      () => {
        if (!cancelled) setPacks([])
      },
    )
    return () => {
      cancelled = true
    }
  }, [])
  const value = packs?.some((p) => p.id === stored) ? stored : ''
  const setValue = (id: string) => {
    setStored(id)
    try {
      window.localStorage.setItem(STORAGE_KEY, id)
    } catch {
      // Private mode: the choice just is not remembered.
    }
  }
  return { packs, value, setValue }
}

/** Studio "Characters" setting: stick figures (default) or one of the drawn sprite packs. */
export function SpritePackSelect({ choice }: { choice: SpriteChoice }) {
  const { t } = useTranslation()
  const { packs, value, setValue } = choice
  return (
    <fieldset
      style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}
    >
      <legend className="ap-field__label" style={{ padding: 0 }}>
        {t('studio.characters')}
      </legend>
      <label className="ap-check">
        <input
          type="radio"
          name="sprite-pack"
          checked={value === ''}
          onChange={() => setValue('')}
        />
        {t('studio.charactersStick')}
      </label>
      {(packs ?? []).map((p) => (
        <label key={p.id} className="ap-check">
          <input
            type="radio"
            name="sprite-pack"
            checked={value === p.id}
            onChange={() => setValue(p.id)}
          />
          {p.thumb ? (
            <img
              src={p.thumb}
              alt=""
              width={32}
              height={32}
              style={{ imageRendering: 'pixelated', objectFit: 'contain' }}
            />
          ) : null}
          {p.name}
        </label>
      ))}
      <small className="ap-hint">
        {packs !== null && packs.length === 0 ? `${t('studio.charactersNone')} ` : ''}
        <Link to="/studio/sprites" style={{ color: colors.ink }}>
          {t('studio.charactersDraw')}
        </Link>
      </small>
    </fieldset>
  )
}
