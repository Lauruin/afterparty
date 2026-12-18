import { ANSWER_COLORS, Chip, SketchButton } from '@afterparty/theme'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { load, save } from '../net/storage.ts'
import { GEN_STORAGE_KEY, parseGenSettings, serializeGenSettings } from './generation.ts'
import { formatBytes, localAiApi, type OllamaView } from './local-ai.ts'
import { StudioSection } from './StudioSection.tsx'

/** "Ollama" (T7.10, D53): vision models of a running Ollama, one click to use one in New pack. */
export function LocalAiOllamaCard({ num }: { num: number }) {
  const { t } = useTranslation()
  const [view, setView] = useState<OllamaView | null>(null)
  const [checking, setChecking] = useState(false)
  const [chosen, setChosen] = useState(() => {
    const s = parseGenSettings(load(GEN_STORAGE_KEY))
    return s.choice === 'ollama' ? s.ollamaModel : ''
  })

  const check = useCallback(async () => {
    setChecking(true)
    try {
      setView(await localAiApi.ollama())
    } catch {
      setView(null)
    } finally {
      setChecking(false)
    }
  }, [])
  useEffect(() => {
    void check()
  }, [check])

  /** Preselects Ollama + this model in the New pack form (same localStorage entry it reads). */
  const use = (url: string, model: string) => {
    const s = parseGenSettings(load(GEN_STORAGE_KEY))
    save(
      GEN_STORAGE_KEY,
      serializeGenSettings({ ...s, choice: 'ollama', ollamaUrl: url, ollamaModel: model }),
    )
    setChosen(model)
  }

  return (
    <StudioSection
      num={num}
      title={t('studio.localAi.ollama.title')}
      color={ANSWER_COLORS.circle}
      aside={
        <SketchButton seed="ollama-check" disabled={checking} onClick={() => void check()}>
          ↻ {t('studio.localAi.ollama.check')}
        </SketchButton>
      }
    >
      <p style={{ margin: 0 }}>{t('studio.localAi.ollama.intro')}</p>
      {checking && !view ? <p className="ap-hint">{t('studio.localAi.ollama.checking')}</p> : null}
      {view && !view.reachable ? (
        <p className="ap-hint">{t('studio.localAi.ollama.unreachable', { url: view.url })}</p>
      ) : null}
      {view?.reachable && view.models.length === 0 ? (
        <p className="ap-hint">{t('studio.localAi.ollama.none')}</p>
      ) : null}
      {view?.reachable && view.models.length > 0 ? (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
          {view.models.map((m) => (
            <li
              key={m.name}
              style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}
            >
              <b style={{ flex: 1, minWidth: 200 }}>{m.name}</b>
              {m.sizeBytes > 0 ? <Chip>{formatBytes(m.sizeBytes)}</Chip> : null}
              <SketchButton
                seed={`ollama-${m.name}`}
                aria-pressed={chosen === m.name}
                onClick={() => use(view.url, m.name)}
              >
                {chosen === m.name
                  ? `✓ ${t('studio.localAi.ollama.used')}`
                  : t('studio.localAi.ollama.use')}
              </SketchButton>
            </li>
          ))}
        </ul>
      ) : null}
    </StudioSection>
  )
}
