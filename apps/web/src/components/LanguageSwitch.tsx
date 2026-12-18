import { useTranslation } from 'react-i18next'
import { type Language, SUPPORTED_LANGUAGES, setLanguage } from '../i18n/index.ts'

/**
 * Language choice. `normal`: segmented EN | DE (pages), `stage`: the same, sized for the 1920×1080
 * host stage, `compact`: one 48 px button that cycles through the languages (phone header).
 */
export function LanguageSwitch({
  variant = 'normal',
}: {
  variant?: 'normal' | 'stage' | 'compact'
}) {
  const { t, i18n } = useTranslation()
  const current = (i18n.resolvedLanguage ?? 'en') as Language
  if (variant === 'compact') {
    const idx = SUPPORTED_LANGUAGES.indexOf(current)
    const next = SUPPORTED_LANGUAGES[(idx + 1) % SUPPORTED_LANGUAGES.length] ?? 'en'
    return (
      <button
        type="button"
        className="ap-icon-button"
        aria-label={`${t('common.language')}: ${current.toUpperCase()} → ${next.toUpperCase()}`}
        onClick={() => setLanguage(next)}
      >
        {current.toUpperCase()}
      </button>
    )
  }
  return (
    <nav
      aria-label={t('common.language')}
      className={`ap-segmented${variant === 'stage' ? ' ap-segmented--stage' : ''}`}
    >
      {SUPPORTED_LANGUAGES.map((lng: Language) => (
        <button
          key={lng}
          type="button"
          lang={lng}
          aria-pressed={current === lng}
          onClick={() => setLanguage(lng)}
        >
          {lng.toUpperCase()}
        </button>
      ))}
    </nav>
  )
}
