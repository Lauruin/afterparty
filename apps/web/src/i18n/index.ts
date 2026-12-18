import { modeStrings } from '@afterparty/registry/web'
import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import de from './de.json'
import en from './en.json'

export const SUPPORTED_LANGUAGES = ['en', 'de'] as const
export type Language = (typeof SUPPORTED_LANGUAGES)[number]
export const LANGUAGE_STORAGE_KEY = 'afterparty.language'

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value)
}

/** Stored choice first, then `navigator.language` (e.g. "de-AT" -> "de"), then English. */
export function detectLanguage(): Language {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY)
    if (isLanguage(stored)) return stored
  } catch {
    // storage unavailable (private mode): fall through
  }
  const candidates =
    typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language])
  for (const tag of candidates) {
    const base = tag.toLowerCase().split('-')[0]
    if (isLanguage(base)) return base
  }
  return 'en'
}

export function setLanguage(language: Language): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
  } catch {
    // ignore
  }
  void i18next.changeLanguage(language)
}

i18next.on('languageChanged', (lng) => {
  if (typeof document !== 'undefined') document.documentElement.lang = lng
})

void i18next.use(initReactI18next).init({
  resources: {
    en: { translation: { ...en, mode: modeStrings.en } },
    de: { translation: { ...de, mode: modeStrings.de } },
  },
  lng: detectLanguage(),
  fallbackLng: 'en',
  supportedLngs: SUPPORTED_LANGUAGES,
  interpolation: { escapeValue: false },
})

export default i18next

/** i18n key of a mode string, e.g. `modeKey('pop-quiz', 'title')`. */
export function modeKey(modeId: string, key: string): string {
  return `mode.${modeId}.${key}`
}
