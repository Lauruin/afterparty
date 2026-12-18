import { parseThemeId, THEME_IDS, type ThemeId } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

const STORAGE_KEY = 'afterparty.studio.theme'

export interface ThemeChoice {
  value: ThemeId
  setValue: (id: ThemeId) => void
}

function readStored(): ThemeId {
  try {
    return parseThemeId(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return parseThemeId(null)
  }
}

/** The session theme picked in Studio (T7.17); the last choice is kept in localStorage. */
export function useThemeChoice(): ThemeChoice {
  const [value, setStored] = useState(readStored)
  const setValue = (id: ThemeId) => {
    setStored(id)
    try {
      window.localStorage.setItem(STORAGE_KEY, id)
    } catch {
      // Private mode: the choice just is not remembered.
    }
  }
  return { value, setValue }
}

/** Studio "Look" setting: one select; the Studio page previews the chosen theme. */
export function ThemeSelect({ choice }: { choice: ThemeChoice }) {
  const { t } = useTranslation()
  return (
    <label className="ap-field">
      <span className="ap-field__label">{t('studio.look')}</span>
      <select
        value={choice.value}
        onChange={(e) => choice.setValue(parseThemeId(e.target.value))}
        style={{ width: '100%', maxWidth: 640 }}
      >
        {THEME_IDS.map((id) => (
          <option key={id} value={id}>
            {t(`theme.names.${id}`)}: {t(`theme.descriptions.${id}`)}
          </option>
        ))}
      </select>
      <small className="ap-hint">{t('studio.lookHint')}</small>
    </label>
  )
}
