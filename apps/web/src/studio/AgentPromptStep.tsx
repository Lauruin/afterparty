import { ANSWER_COLORS, colors, SketchButton } from '@afterparty/theme'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { copyText } from './clipboard.ts'
import { composeAgentPrompt, IMPORT_LIMITS } from './import.ts'
import { bundleUrl, fetchAgentPrompt, type ImportDeck } from './import-api.ts'
import { StudioSection } from './StudioSection.tsx'

/** A real download link that looks like a button (a link must not contain a button). */
const linkButton = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 56,
  padding: '0 24px',
  border: `3px solid ${colors.ink}`,
  borderRadius: 12,
  background: colors.card,
  color: colors.ink,
  fontSize: 22,
  textDecoration: 'none',
} as const

const HOW_TO = ['open', 'paste', 'bundle', 'save', 'back'] as const

/** Import step 2: hand the deck and a self-contained prompt to Claude Code, Codex, opencode... */
export function AgentPromptStep({ deck }: { deck: ImportDeck | null }) {
  const { t } = useTranslation()
  const slug = deck?.slug ?? null
  const [prompt, setPrompt] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Prefetched as soon as a deck is chosen, so the click can write to the clipboard right away.
  useEffect(() => {
    setPrompt(null)
    setLoadError(null)
    if (!slug) return
    let live = true
    fetchAgentPrompt(slug)
      .then((p) => live && setPrompt(p))
      .catch((e: unknown) => live && setLoadError(e instanceof Error ? e.message : String(e)))
    return () => {
      live = false
    }
  }, [slug])
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const full = prompt === null ? '' : composeAgentPrompt(prompt, notes)

  function copy() {
    void copyText(full).then((ok) => {
      setCopyFailed(!ok)
      setCopied(ok)
      if (timer.current) clearTimeout(timer.current)
      if (ok) timer.current = setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <StudioSection num={2} title={t('studio.agent.title')} color={ANSWER_COLORS.triangle}>
      <p style={{ margin: 0 }}>{t('studio.agent.intro')}</p>
      {!deck ? <p className="ap-hint">{t('studio.import.needDeck')}</p> : null}
      <label className="ap-field">
        <span className="ap-field__label">{t('studio.agent.notes')}</span>
        <textarea
          rows={3}
          value={notes}
          maxLength={IMPORT_LIMITS.maxNotesChars}
          disabled={!deck}
          placeholder={t('studio.agent.notesPlaceholder')}
          onChange={(e) => setNotes(e.target.value)}
          style={{ width: '100%', maxWidth: 720 }}
        />
        <small className="ap-hint">
          {t('studio.agent.notesHint', { max: IMPORT_LIMITS.maxNotesChars })}
        </small>
      </label>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <SketchButton
          seed="agent-copy"
          size="big"
          fill={colors.correct}
          fillStyle="solid"
          disabled={prompt === null}
          onClick={copy}
        >
          {copied ? `✓ ${t('studio.agent.copied')}` : `⧉ ${t('studio.agent.copy')}`}
        </SketchButton>
        {slug ? (
          <a href={bundleUrl(slug)} download style={linkButton}>
            ⇩ {t('studio.agent.bundle')}
          </a>
        ) : (
          <SketchButton seed="agent-bundle" size="big" disabled>
            ⇩ {t('studio.agent.bundle')}
          </SketchButton>
        )}
      </div>
      <span role="status" className="ap-hint">
        {copied ? t('studio.agent.copiedHint') : ''}
      </span>
      {copyFailed ? (
        <p role="alert" className="ap-hint ap-hint--error">
          ⚠ {t('studio.agent.copyFailed')}
        </p>
      ) : null}
      {loadError ? (
        <p role="alert" className="ap-hint ap-hint--error">
          ⚠ {t('studio.agent.loadError', { message: loadError })}
        </p>
      ) : null}
      <small className="ap-hint">{t('studio.agent.bundleHint')}</small>
      {prompt !== null ? (
        <details>
          <summary style={{ minHeight: 48, display: 'flex', alignItems: 'center' }}>
            <span aria-hidden="true">▸&nbsp;</span>
            {t('studio.agent.preview')}
          </summary>
          <textarea
            readOnly
            rows={12}
            value={full}
            aria-label={t('studio.agent.preview')}
            onFocus={(e) => e.currentTarget.select()}
            style={{ width: '100%', fontFamily: 'monospace', fontSize: 15 }}
          />
        </details>
      ) : null}
      <div>
        <span className="ap-field__label">{t('studio.agent.howTitle')}</span>
        <ol style={{ margin: '8px 0 0', paddingLeft: 24, display: 'grid', gap: 6 }}>
          {HOW_TO.map((step) => (
            <li key={step}>{t(`studio.agent.how.${step}`)}</li>
          ))}
        </ol>
      </div>
    </StudioSection>
  )
}
